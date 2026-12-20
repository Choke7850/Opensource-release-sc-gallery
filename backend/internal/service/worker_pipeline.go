/*
 * ==============================================================================
 * SC Gallery Open-Source / Source-Available Edition
 * Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) - ToolsCenter
 * License: PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)
 * Repository: https://github.com/Choke7850/Opensource-release-sc-gallery
 * Commercial Licensing & Inquiries:
 *   Email: choke16614@gmail.com | toolscenter.co@gmail.com
 *   Web: https://www.toolscenter.co | https://www.toolscenter.site
 *   Fastwork: https://fastwork.com/user/tool
 *   Instagram: https://www.instagram.com/choke7850 | https://www.instagram.com/toolscenter.site
 *   GitHub: https://github.com/Choke7850
 * ==============================================================================
 */
package service

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/Choke7850/sc-gallery-oss/internal/config"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/imaging"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
	"github.com/Choke7850/sc-gallery-oss/internal/storage"
)

type WorkerPipeline struct {
	cfg      *config.Config
	photos   *repository.PhotoRepo
	jobs     *repository.JobRepo
	fs       *storage.TieredFS
	vips     imaging.ImageProcessor
	archiver *HDDArchiver
	loc      *time.Location
	log      *slog.Logger
}

func NewWorkerPipeline(
	cfg *config.Config,
	photos *repository.PhotoRepo,
	jobs *repository.JobRepo,
	fs *storage.TieredFS,
	vips imaging.ImageProcessor,
	log *slog.Logger,
) *WorkerPipeline {
	loc, err := time.LoadLocation(cfg.AppTimezone)
	if err != nil {
		loc = time.FixedZone("ICT", 7*3600)
	}
	return &WorkerPipeline{
		cfg:    cfg,
		photos: photos,
		jobs:   jobs,
		fs:     fs,
		vips:   vips,
		loc:    loc,
		log:    log,
	}
}

func (p *WorkerPipeline) SetArchiver(a *HDDArchiver) {
	p.archiver = a
}

// ProcessJob executes the 5-stage worker pipeline for a single claimed image_job:
// 1. Validate magic bytes
// 2. SHA-256 deduplication check
// 3. Extract PDPA-safe EXIF (no GPS / no Serial)
// 4. Generate stripped WebP Thumb + Preview via libvips, BlurHash, and EXDEV-safe move to HDD
// 5. Commit photo=ready + job=done and remove staging temp file
func (p *WorkerPipeline) ProcessJob(ctx context.Context, job *domain.ImageJob) error {
	stagingAbs, err := p.fs.ResolveStaging(job.StagingPath)
	if err != nil {
		return p.failPermanent(ctx, job, "invalid staging path: "+err.Error())
	}

	// Stage 1: Verify file exists and magic bytes are a genuine supported image
	f, err := os.Open(stagingAbs)
	if err != nil {
		return p.failRetryable(ctx, job, "open staging file: "+err.Error())
	}
	det, _, magicErr := storage.DetectReader(f)
	_ = f.Close()
	if magicErr != nil {
		p.fs.RemoveStaging(job.StagingPath)
		return p.failPermanent(ctx, job, "magic bytes validation failed: "+magicErr.Error())
	}

	// Stage 2: Per-Album SHA-256 Deduplication + Single-Copy Cross-Album Media Reuse
	fileHash, _, err := storage.ComputeFileSHA256(stagingAbs)
	if err != nil {
		return p.failRetryable(ctx, job, "compute sha256: "+err.Error())
	}
	albumID, err := p.photos.GetAlbumIDByPhotoID(ctx, job.PhotoID)
	if err != nil {
		return p.failRetryable(ctx, job, "load photo album: "+err.Error())
	}
	dupInAlbum, err := p.photos.ExistsByFileHashInAlbum(ctx, albumID, fileHash, job.PhotoID)
	if err != nil {
		return p.failRetryable(ctx, job, "check duplicate hash in album: "+err.Error())
	}
	if dupInAlbum {
		if err := p.photos.MarkDuplicateDeleted(ctx, job.PhotoID, job.ID, job.LockedBy, job.Attempts); err != nil {
			if errors.Is(err, domain.ErrJobLeaseLost) {
				p.log.Warn("aborted duplicate cleanup because job lease was lost", "photo_id", job.PhotoID, "job_id", job.ID)
				return nil
			}
			return err
		}
		p.fs.RemoveStaging(job.StagingPath)
		p.log.Info("skipped duplicate photo upload in same album", "photo_id", job.PhotoID, "album_id", albumID, "job_id", job.ID)
		return nil
	}

	// If an identical photo already exists in ANOTHER album, reuse its single canonical media files
	// on SSD/HDD with zero duplicate storage and instant completion.
	if canonical, cErr := p.photos.FindCanonicalByFileHash(ctx, fileHash, job.PhotoID); cErr == nil && canonical != nil {
		if err := p.photos.MarkReadyWithJobDone(ctx, repository.ProcessedPhotoUpdate{
			PhotoID:      job.PhotoID,
			JobID:        job.ID,
			LockedBy:     job.LockedBy,
			Attempts:     job.Attempts,
			FileHash:     canonical.FileHash,
			MimeType:     canonical.MimeType,
			OriginalPath: canonical.OriginalPath,
			PreviewPath:  canonical.PreviewPath,
			ThumbPath:    canonical.ThumbPath,
			BlurHash:     canonical.BlurHash,
			Width:        canonical.Width,
			Height:       canonical.Height,
			CameraModel:  canonical.CameraModel,
			LensModel:    canonical.LensModel,
			TakenAt:      canonical.TakenAt,
		}); err != nil {
			if errors.Is(err, domain.ErrJobLeaseLost) {
				p.log.Warn("aborted canonical link commit because job lease was lost", "photo_id", job.PhotoID, "job_id", job.ID)
				return nil
			}
			var pgErr *pgconn.PgError
			if errors.As(err, &pgErr) && pgErr.Code == "23505" {
				if dErr := p.photos.MarkDuplicateDeleted(ctx, job.PhotoID, job.ID, job.LockedBy, job.Attempts); dErr == nil {
					p.fs.RemoveStaging(job.StagingPath)
				}
				return nil
			}
			return p.failRetryable(ctx, job, "commit canonical reused photo: "+err.Error())
		}
		p.fs.RemoveStaging(job.StagingPath)
		p.log.Info("linked cross-album photo to canonical media copy", "photo_id", job.PhotoID, "album_id", albumID, "job_id", job.ID)
		return nil
	}

	// Stage 3: PDPA-Safe EXIF extraction
	safeEXIF := imaging.ExtractSafeEXIF(stagingAbs, job.CreatedAt, p.loc)

	// Stage 4: libvips WebP generation (Thumb 480px + Preview 1920px, strip metadata) + BlurHash
	thumbRel := storage.ShardedRelPath(job.PhotoID, "webp")
	previewRel := storage.ShardedRelPath(job.PhotoID, "webp")
	origRel := storage.ShardedRelPath(job.PhotoID, det.Ext)

	thumbAbs, err := p.fs.ResolveThumb(thumbRel)
	if err != nil {
		return p.failPermanent(ctx, job, "resolve thumb path: "+err.Error())
	}
	previewAbs, err := p.fs.ResolvePreview(previewRel)
	if err != nil {
		return p.failPermanent(ctx, job, "resolve preview path: "+err.Error())
	}
	origAbs, err := p.fs.ResolveOriginal(origRel)
	if err != nil {
		return p.failPermanent(ctx, job, "resolve original path: "+err.Error())
	}

	// Prefer Samsung PM883 SSD write-back cache for parallel zero-stall ingestion,
	// falling back to direct Exos HDD write only if SSD free space drops below 10 GiB.
	const minSSDCacheFreeBytes uint64 = 10 * 1024 * 1024 * 1024
	useSSDCache := false
	var targetOrigAbs string
	if cacheAbs, cErr := p.fs.ResolveOriginalCache(origRel); cErr == nil {
		ssdStat := storage.StatDiskUsage(p.fs.ThumbDir())
		if ssdStat.TotalBytes == 0 || ssdStat.FreeBytes >= minSSDCacheFreeBytes {
			targetOrigAbs = cacheAbs
			useSSDCache = true
		}
	}
	if !useSSDCache {
		targetOrigAbs = origAbs
	}

	vipsRes, err := p.vips.ProcessImage(ctx, stagingAbs, thumbAbs, previewAbs)
	if err != nil {
		return p.failRetryable(ctx, job, "libvips processing failed: "+err.Error())
	}

	// Copy validated original from SSD staging -> PM883 originals_cache (or HDD fallback), preserving staging until DB commit succeeds
	if err := copyFileAtomic(stagingAbs, targetOrigAbs); err != nil {
		_ = os.Remove(thumbAbs)
		_ = os.Remove(previewAbs)
		return p.failRetryable(ctx, job, "store original file: "+err.Error())
	}

	// Stage 5: Atomically mark photo ready and job done (with lease ownership fencing!)
	if err := p.photos.MarkReadyWithJobDone(ctx, repository.ProcessedPhotoUpdate{
		PhotoID:      job.PhotoID,
		JobID:        job.ID,
		LockedBy:     job.LockedBy,
		Attempts:     job.Attempts,
		FileHash:     fileHash,
		MimeType:     det.MIME,
		OriginalPath: origRel,
		PreviewPath:  previewRel,
		ThumbPath:    thumbRel,
		BlurHash:     vipsRes.BlurHash,
		Width:        vipsRes.Width,
		Height:       vipsRes.Height,
		CameraModel:  safeEXIF.CameraModel,
		LensModel:    safeEXIF.LensModel,
		TakenAt:      safeEXIF.TakenAt,
	}); err != nil {
		_ = os.Remove(thumbAbs)
		_ = os.Remove(previewAbs)
		_ = os.Remove(targetOrigAbs)
		if errors.Is(err, domain.ErrJobLeaseLost) {
			p.log.Warn("aborted ready commit because job lease was lost (preserving staging for new owner)", "photo_id", job.PhotoID, "job_id", job.ID)
			return nil
		}
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			p.log.Info("skipped concurrent duplicate photo on commit", "photo_id", job.PhotoID, "job_id", job.ID)
			if dErr := p.photos.MarkDuplicateDeleted(ctx, job.PhotoID, job.ID, job.LockedBy, job.Attempts); dErr == nil {
				_ = os.Remove(stagingAbs)
			}
			return nil
		}
		return p.failRetryable(ctx, job, "commit ready photo: "+err.Error())
	}

	// Remove SSD staging temp file ONLY after DB commit succeeded
	_ = os.Remove(stagingAbs)
	if useSSDCache && p.archiver != nil {
		p.archiver.Notify()
	}

	p.log.Info("processed photo successfully",
		"photo_id", job.PhotoID,
		"job_id", job.ID,
		"width", vipsRes.Width,
		"height", vipsRes.Height,
		"camera", safeEXIF.CameraModel,
	)
	return nil
}

func (p *WorkerPipeline) failPermanent(ctx context.Context, job *domain.ImageJob, msg string) error {
	p.log.Warn("image job failed permanently", "job_id", job.ID, "photo_id", job.PhotoID, "reason", msg)
	err := p.jobs.MarkRetryOrFailed(ctx, job.ID, job.LockedBy, job.Attempts, msg, true)
	if errors.Is(err, domain.ErrJobLeaseLost) {
		return nil
	}
	return err
}

func (p *WorkerPipeline) failRetryable(ctx context.Context, job *domain.ImageJob, msg string) error {
	p.log.Warn("image job failed (retryable)", "job_id", job.ID, "photo_id", job.PhotoID, "attempt", job.Attempts, "reason", msg)
	err := p.jobs.MarkRetryOrFailed(ctx, job.ID, job.LockedBy, job.Attempts, msg, false)
	if errors.Is(err, domain.ErrJobLeaseLost) {
		return nil
	}
	return err
}

func copyFileAtomic(src, dst string) error {
	if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
		return err
	}
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()

	tmp := dst + ".part"
	out, err := os.OpenFile(tmp, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		_ = out.Close()
		_ = os.Remove(tmp)
		return err
	}
	if err := out.Sync(); err != nil {
		_ = out.Close()
		_ = os.Remove(tmp)
		return err
	}
	if err := out.Close(); err != nil {
		_ = os.Remove(tmp)
		return err
	}
	if err := os.Rename(tmp, dst); err != nil {
		_ = os.Remove(tmp)
		return err
	}
	return nil
}
