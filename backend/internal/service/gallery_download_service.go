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
	"archive/zip"
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/Choke7850/sc-gallery-oss/internal/config"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
	"github.com/Choke7850/sc-gallery-oss/internal/security"
	"github.com/Choke7850/sc-gallery-oss/internal/storage"
)

var nonAlnumFilename = regexp.MustCompile(`[^A-Za-z0-9_-]+`)

type GalleryDownloadService struct {
	cfg      *config.Config
	photos   *repository.PhotoRepo
	fs       *storage.TieredFS
	tele     *TelemetryService
	vision   *VisionService
	cacheDB  *pgxpool.Pool
	zipSem   chan struct{}
}

func NewGalleryDownloadService(cfg *config.Config, photos *repository.PhotoRepo, fs *storage.TieredFS, tele *TelemetryService) *GalleryDownloadService {
	return &GalleryDownloadService{
		cfg:    cfg,
		photos: photos,
		fs:     fs,
		tele:   tele,
		zipSem: make(chan struct{}, cfg.BulkZIPMaxConcurrent),
	}
}

func (s *GalleryDownloadService) SetVisionService(v *VisionService) {
	s.vision = v
}

func (s *GalleryDownloadService) SetHotCachePool(pool *pgxpool.Pool) {
	s.cacheDB = pool
}

func (s *GalleryDownloadService) recordHotCacheAccess(origRel string, fileSize int64, inCache bool, heatWeight float64) {
	if s.cacheDB == nil || strings.TrimSpace(origRel) == "" {
		return
	}
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		_, _ = s.cacheDB.Exec(ctx, `
			INSERT INTO media_hot_cache (
				original_path, file_size, access_count, heat_score,
				last_accessed_at, cached_on_ssd, archived_on_hdd, updated_at
			) VALUES ($1, $2, 1, $3, NOW(), $4, TRUE, NOW())
			ON CONFLICT (original_path) DO UPDATE SET
				access_count     = media_hot_cache.access_count + 1,
				heat_score       = media_hot_cache.heat_score + $3,
				last_accessed_at = NOW(),
				cached_on_ssd    = media_hot_cache.cached_on_ssd OR $4,
				updated_at       = NOW()
		`, origRel, fileSize, heatWeight, inCache)
	}()
}

func (s *GalleryDownloadService) ToPhotoCard(rec domain.PhotoRecord, includeAdminFields bool) domain.PhotoCard {
	imgBase := s.cfg.ImgBaseURL()
	card := domain.PhotoCard{
		ID:        rec.ID,
		ShortCode: rec.ShortCode,
		Event: domain.RefBrief{
			ID:    rec.EventID,
			Slug:  rec.EventSlug,
			Title: rec.EventTitle,
		},
		Album: domain.RefBrief{
			ID:    rec.AlbumID,
			Slug:  rec.AlbumSlug,
			Title: rec.AlbumTitle,
		},
		Photographer: domain.PhotographerBrief{
			ID:              rec.PhotographerID,
			DisplayName:     rec.PhotographerName,
			Nickname:        rec.PhotographerNick,
			Department:      rec.PhotographerDept,
			InstagramHandle: rec.PhotographerIG,
		},
		DownloadURL:   fmt.Sprintf("/api/v1/photos/%s/download", rec.ID.String()),
		BlurHash:      rec.BlurHash,
		Width:         rec.Width,
		Height:        rec.Height,
		Orientation:   rec.Orientation,
		FileSize:      rec.FileSize,
		CameraModel:   rec.CameraModel,
		LensModel:     rec.LensModel,
		TakenAt:       rec.TakenAt,
		DownloadCount:        rec.DownloadCount,
		LikeCount:            rec.LikeCount,
		FavoriteCount:        rec.FavoriteCount,
		UploadedAt:           rec.UploadedAt,
		IsExternalSubmission: rec.IsExternalSubmission,
	}
	if rec.IsExternalSubmission {
		if strings.TrimSpace(rec.ExternalCreditName) != "" {
			card.Photographer = domain.PhotographerBrief{
				ID:              uuid.Nil,
				DisplayName:     rec.ExternalCreditName,
				Department:      "ผู้ส่งภาพภายนอก",
				InstagramHandle: rec.ExternalCreditInstagram,
			}
		} else {
			card.Photographer = domain.PhotographerBrief{
				ID:          uuid.Nil,
				DisplayName: "ผู้ส่งภาพภายนอก (ไม่ประสงค์ออกนาม)",
				Department:  "ภาพจากบุคคลภายนอก",
			}
		}
	}
	if rec.ThumbPath != "" {
		card.ThumbURL = imgBase + "/thumb/" + rec.ThumbPath
	}
	if rec.PreviewPath != "" {
		card.PreviewURL = imgBase + "/preview/" + rec.PreviewPath
	}
	if includeAdminFields {
		card.ProcessingStatus = rec.ProcessingStatus
		card.Visibility = rec.Visibility
		upBy := rec.UploadedBy
		card.UploadedBy = &upBy
	}
	return card
}

func (s *GalleryDownloadService) ListPhotos(ctx context.Context, f domain.PhotoFilter) ([]domain.PhotoCard, string, bool, error) {
	if f.Query != "" && !f.IncludeHidden && s.vision != nil {
		f.SemanticPhotoIDs = s.vision.SemanticSearchPhotoIDs(ctx, f.Query, 150)
	}
	records, hasMore, err := s.photos.ListByFilter(ctx, f)
	if err != nil {
		return nil, "", false, err
	}
	cards := make([]domain.PhotoCard, 0, len(records))
	for _, r := range records {
		cards = append(cards, s.ToPhotoCard(r, f.IncludeHidden))
	}

	var nextCursor string
	if hasMore && len(records) > 0 {
		last := records[len(records)-1]
		c := domain.Cursor{Sort: f.Sort, ID: last.ID}
		switch f.Sort {
		case domain.SortMostDownloaded:
			cnt := last.DownloadCount
			c.Count = &cnt
		case domain.SortMostLiked:
			cnt := last.LikeCount
			c.Count = &cnt
		case domain.SortTrending:
			cnt := (last.LikeCount * 3) + (last.FavoriteCount * 4) + (last.DownloadCount * 2)
			c.Count = &cnt
		case domain.SortForYou:
			prevOff := int64(0)
			if f.Cursor != nil && f.Cursor.Count != nil {
				prevOff = *f.Cursor.Count
			}
			nextOff := prevOff + int64(len(records))
			c.Count = &nextOff
		case domain.SortRecentlyUploaded:
			t := last.UploadedAt
			c.Time = &t
		default:
			t := last.TakenAt
			c.Time = &t
		}
		if encoded, err := domain.EncodeCursor(c); err == nil {
			nextCursor = encoded
		}
	}
	return cards, nextCursor, hasMore, nil
}

func (s *GalleryDownloadService) ListTrendingPhotos(ctx context.Context, eventSlug string, limit int) ([]domain.PhotoCard, error) {
	records, err := s.photos.ListTrending(ctx, eventSlug, limit)
	if err != nil {
		return nil, err
	}
	cards := make([]domain.PhotoCard, 0, len(records))
	for _, r := range records {
		cards = append(cards, s.ToPhotoCard(r, false))
	}
	return cards, nil
}

func (s *GalleryDownloadService) ListRandomPhotos(ctx context.Context, eventSlug string, excludeIDs []uuid.UUID, limit int) ([]domain.PhotoCard, error) {
	records, err := s.photos.ListRandom(ctx, eventSlug, excludeIDs, limit)
	if err != nil {
		return nil, err
	}
	cards := make([]domain.PhotoCard, 0, len(records))
	for _, r := range records {
		cards = append(cards, s.ToPhotoCard(r, false))
	}
	return cards, nil
}

func (s *GalleryDownloadService) GetPublicPhotoDetail(ctx context.Context, idOrCode string) (*domain.PhotoCard, error) {
	rec, err := s.photos.FindByIDOrShortCode(ctx, idOrCode)
	if err != nil {
		return nil, err
	}
	if rec == nil || rec.Visibility == domain.VisibilityDeleted || !rec.EventIsPublished || !rec.AlbumIsPublished {
		return nil, domain.ErrNotFound
	}
	if rec.Visibility == domain.VisibilityHidden {
		return nil, domain.NewError(http.StatusGone, "PHOTO_REMOVED", "รูปภาพนี้ถูกนำออกจากระบบแล้ว", map[string]any{
			"event_slug":  rec.EventSlug,
			"event_title": rec.EventTitle,
			"album_slug":  rec.AlbumSlug,
			"album_title": rec.AlbumTitle,
		})
	}
	if rec.ProcessingStatus != domain.PhotoReady {
		return nil, domain.ErrNotFound
	}
	card := s.ToPhotoCard(*rec, false)
	return &card, nil
}

type SingleDownloadPlan struct {
	PhotoID           uuid.UUID
	ShortCode         string
	AccelRedirectPath string
	DownloadFilename  string
	ContentType       string
}

func (s *GalleryDownloadService) PrepareSingleDownload(ctx context.Context, idOrCode string) (*SingleDownloadPlan, error) {
	rec, err := s.photos.FindByIDOrShortCode(ctx, idOrCode)
	if err != nil {
		return nil, err
	}
	if rec == nil || rec.ProcessingStatus != domain.PhotoReady || rec.Visibility != domain.VisibilityPublic || !rec.EventIsPublished || !rec.AlbumIsPublished {
		return nil, domain.ErrNotFound
	}
	if err := security.ValidateShardedRelPath(rec.OriginalPath); err != nil {
		return nil, domain.ErrNotFound
	}

	_ = s.photos.IncrementDownloadCount(ctx, []uuid.UUID{rec.ID})
	if s.tele != nil {
		s.tele.RecordSingleDownload(rec.FileSize)
	}

	accelPrefix := "/_internal_originals/"
	inCacheHit := false
	if _, inCache, rErr := s.fs.ResolveOriginalReadable(rec.OriginalPath); rErr == nil && inCache {
		accelPrefix = "/_internal_originals_cache/"
		inCacheHit = true
	}
	s.recordHotCacheAccess(rec.OriginalPath, rec.FileSize, inCacheHit, 2.5)

	return &SingleDownloadPlan{
		PhotoID:           rec.ID,
		ShortCode:         rec.ShortCode,
		AccelRedirectPath: accelPrefix + rec.OriginalPath,
		DownloadFilename:  buildCleanDownloadName(rec.EventSlug, rec.ShortCode, rec.OriginalPath),
		ContentType:       rec.MimeType,
	}, nil
}

// ErrZIPStreamAborted is returned when a bulk ZIP response fails after HTTP 200 headers were already sent.
// Callers MUST NOT write a JSON error body into the response stream when this sentinel is returned.
var ErrZIPStreamAborted = errors.New("bulk zip stream aborted mid-transfer")

type resolvedZIPItem struct {
	rec     domain.PhotoRecord
	absPath string
	inCache bool
	size    int64
}

func (s *GalleryDownloadService) resolveReadableOriginalForZIP(relPath string) (string, bool, int64, error) {
	absPath, inCache, err := s.fs.ResolveOriginalReadable(relPath)
	if err == nil {
		if fi, statErr := os.Stat(absPath); statErr == nil && !fi.IsDir() {
			return absPath, inCache, fi.Size(), nil
		}
	}
	if hddPath, hErr := s.fs.ResolveOriginal(relPath); hErr == nil {
		if fi, statErr := os.Stat(hddPath); statErr == nil && !fi.IsDir() {
			return hddPath, false, fi.Size(), nil
		}
	}
	if err != nil {
		return "", false, 0, err
	}
	return "", false, 0, os.ErrNotExist
}

func buildMissingFilesManifest(missingCodes []string) string {
	var b strings.Builder
	b.WriteString("SC Photo Gallery — รายงานไฟล์ที่ไม่สามารถรวมเข้าชุด ZIP ได้\r\n")
	b.WriteString("=========================================================\r\n")
	b.WriteString(fmt.Sprintf("จำนวนรูปที่ไม่พร้อมดาวน์โหลดในขณะนี้: %d รูป\r\n\r\n", len(missingCodes)))
	for _, code := range missingCodes {
		b.WriteString("- ")
		b.WriteString(code)
		b.WriteString("\r\n")
	}
	b.WriteString("\r\nกรุณาลองดาวน์โหลดรูปดังกล่าวใหม่อีกครั้ง หรือแจ้งผู้ดูแลระบบหากปัญหายังคงอยู่\r\n")
	return b.String()
}

// StreamBulkZIP streams up to BulkZIPMaxPhotos originals directly from SSD/HDD using ZIP Store Mode (Level 0)
// protected by a concurrency semaphore to prevent HDD I/O contention.
// It pre-validates file availability before writing HTTP 200, writes a manifest entry if any files are skipped,
// refuses to close a truncated archive on mid-stream write errors, and increments download counts ONLY for photos
// that actually completed streaming.
func (s *GalleryDownloadService) StreamBulkZIP(ctx context.Context, w http.ResponseWriter, ids []uuid.UUID, onValidated func([]uuid.UUID)) error {
	if len(ids) < 1 {
		return domain.NewError(http.StatusBadRequest, "ZIP_EMPTY", "กรุณาเลือกรูปอย่างน้อย 1 รูป", nil)
	}
	if len(ids) > s.cfg.BulkZIPMaxPhotos {
		return domain.NewError(http.StatusBadRequest, "ZIP_LIMIT_EXCEEDED",
			fmt.Sprintf("ดาวน์โหลดรวมได้สูงสุด %d รูปต่อครั้ง", s.cfg.BulkZIPMaxPhotos),
			map[string]any{"max_photos": s.cfg.BulkZIPMaxPhotos})
	}

	// Deduplicate requested IDs preserving order
	seen := make(map[uuid.UUID]struct{}, len(ids))
	uniq := make([]uuid.UUID, 0, len(ids))
	for _, id := range ids {
		if _, ok := seen[id]; !ok {
			seen[id] = struct{}{}
			uniq = append(uniq, id)
		}
	}

	// Acquire HDD ZIP concurrency semaphore (wait up to 15s)
	waitTimer := time.NewTimer(15 * time.Second)
	select {
	case s.zipSem <- struct{}{}:
		waitTimer.Stop()
		defer func() { <-s.zipSem }()
	case <-waitTimer.C:
		return domain.ErrBusy
	case <-ctx.Done():
		waitTimer.Stop()
		return ctx.Err()
	}

	records, err := s.photos.FindPublicByIDs(ctx, uniq)
	if err != nil {
		return err
	}
	if len(records) < 1 {
		return domain.ErrNotFound
	}

	// Pre-flight check: verify readability of every requested original BEFORE sending HTTP 200 headers.
	readyItems := make([]resolvedZIPItem, 0, len(records))
	missingCodes := make([]string, 0)
	for _, r := range records {
		absPath, inCache, sz, rErr := s.resolveReadableOriginalForZIP(r.OriginalPath)
		if rErr != nil {
			code := strings.ToUpper(strings.TrimSpace(r.ShortCode))
			if code == "" {
				code = r.ID.String()
			}
			missingCodes = append(missingCodes, code)
			continue
		}
		readyItems = append(readyItems, resolvedZIPItem{
			rec:     r,
			absPath: absPath,
			inCache: inCache,
			size:    sz,
		})
	}
	if len(readyItems) == 0 {
		return domain.NewError(
			http.StatusServiceUnavailable,
			"ZIP_FILES_UNAVAILABLE",
			"ไม่พบไฟล์รูปภาพต้นฉบับที่พร้อมดาวน์โหลดในขณะนี้ กรุณาลองใหม่อีกครั้ง",
			map[string]any{"missing_count": len(missingCodes)},
		)
	}

	succeededIDs := make([]uuid.UUID, 0, len(readyItems))
	var streamedBytes int64

	var finishZIP func(int, int64)
	if s.tele != nil {
		finishZIP = s.tele.BeginZIPStream()
		defer func() {
			finishZIP(len(succeededIDs), streamedBytes)
		}()
	}

	zipName := fmt.Sprintf("SC-GALLERY-%s-%dphotos-%s.zip", time.Now().Format("20060102-1504"), len(readyItems), randomDownloadSuffix(5))
	w.Header().Set("Content-Type", "application/zip")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, zipName))
	w.Header().Set("Cache-Control", "no-store, private")
	w.Header().Set("X-Accel-Buffering", "no")
	w.Header().Set("X-ZIP-Total-Requested", strconv.Itoa(len(records)))
	w.Header().Set("X-ZIP-Included-Count", strconv.Itoa(len(readyItems)))
	if len(missingCodes) > 0 {
		w.Header().Set("X-ZIP-Skipped-Count", strconv.Itoa(len(missingCodes)))
		w.Header().Set("X-ZIP-Partial", "1")
	}
	w.WriteHeader(http.StatusOK)

	rc := http.NewResponseController(w)
	zw := zip.NewWriter(w)
	buf := make([]byte, 256*1024)
	usedNames := make(map[string]int, len(readyItems))
	aborted := false

	for _, item := range readyItems {
		if ctx.Err() != nil {
			aborted = true
			break
		}
		rec := item.rec
		// Per-file write deadline prevents Slowloris clients from holding zipSem indefinitely
		_ = rc.SetWriteDeadline(time.Now().Add(45 * time.Second))
		f, err := os.Open(item.absPath)
		if err != nil && item.inCache && os.IsNotExist(err) {
			// Archiver moved the file from SSD cache to Exos HDD right before open; transparently open HDD copy
			if hddPath, hErr := s.fs.ResolveOriginal(rec.OriginalPath); hErr == nil {
				f, err = os.Open(hddPath)
			}
		}
		if err != nil {
			code := strings.ToUpper(strings.TrimSpace(rec.ShortCode))
			if code == "" {
				code = rec.ID.String()
			}
			missingCodes = append(missingCodes, code)
			continue
		}
		fi, err := f.Stat()
		if err != nil {
			_ = f.Close()
			code := strings.ToUpper(strings.TrimSpace(rec.ShortCode))
			if code == "" {
				code = rec.ID.String()
			}
			missingCodes = append(missingCodes, code)
			continue
		}

		entryName := buildCleanDownloadName(rec.EventSlug, rec.ShortCode, rec.OriginalPath)
		if n := usedNames[entryName]; n > 0 {
			ext := filepath.Ext(entryName)
			base := strings.TrimSuffix(entryName, ext)
			entryName = fmt.Sprintf("%s_%d%s", base, n+1, ext)
		}
		usedNames[entryName]++

		hdr := &zip.FileHeader{
			Name:     entryName,
			Method:   zip.Store, // Level 0 — zero recompression CPU overhead for already-compressed camera photos
			Modified: rec.TakenAt,
		}
		hdr.UncompressedSize64 = uint64(fi.Size())

		ew, err := zw.CreateHeader(hdr)
		if err != nil {
			_ = f.Close()
			aborted = true
			break
		}
		written, copyErr := io.CopyBuffer(ew, f, buf)
		_ = f.Close()
		if copyErr != nil || written != fi.Size() {
			// Mid-entry write/read failure: do NOT close ZIP footer cleanly so client detects truncation
			aborted = true
			break
		}

		succeededIDs = append(succeededIDs, rec.ID)
		streamedBytes += written
		s.recordHotCacheAccess(rec.OriginalPath, written, item.inCache, 2.0)
	}

	if !aborted {
		// If any requested photo could not be included, embed a human-readable report inside the ZIP
		if len(missingCodes) > 0 {
			_ = rc.SetWriteDeadline(time.Now().Add(15 * time.Second))
			reportText := buildMissingFilesManifest(missingCodes)
			if rw, err := zw.CreateHeader(&zip.FileHeader{
				Name:     "_MISSING_FILES_REPORT.txt",
				Method:   zip.Store,
				Modified: time.Now(),
			}); err == nil {
				_, _ = io.WriteString(rw, reportText)
			}
		}
		if err := zw.Close(); err != nil {
			aborted = true
		}
	}

	// Count downloads & run engagement hooks ONLY for photos that actually completed streaming
	if len(succeededIDs) > 0 {
		postCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		_ = s.photos.IncrementDownloadCount(postCtx, succeededIDs)
		if onValidated != nil {
			onValidated(succeededIDs)
		}
	}

	if aborted {
		return ErrZIPStreamAborted
	}
	return nil
}

func buildCleanDownloadName(eventSlug, shortCode, originalPath string) string {
	cleanEvent := strings.ToUpper(nonAlnumFilename.ReplaceAllString(eventSlug, "-"))
	cleanEvent = strings.Trim(cleanEvent, "-")
	if cleanEvent == "" {
		cleanEvent = "EVENT"
	}
	ext := strings.ToLower(filepath.Ext(originalPath))
	if ext == "" {
		ext = ".jpg"
	}
	return fmt.Sprintf("SC-%s-%s-%s%s", cleanEvent, strings.ToUpper(shortCode), randomDownloadSuffix(5), ext)
}

func randomDownloadSuffix(n int) string {
	const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%05d", time.Now().UnixNano()%100000)
	}
	for i := range b {
		b[i] = alphabet[int(b[i])%len(alphabet)]
	}
	return string(b)
}
