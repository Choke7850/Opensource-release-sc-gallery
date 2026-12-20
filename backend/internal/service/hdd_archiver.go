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
	"bytes"
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/Choke7850/sc-gallery-oss/internal/security"
	"github.com/Choke7850/sc-gallery-oss/internal/storage"
)

const (
	ssdCacheMinFreeBytes    uint64 = 25 * 1024 * 1024 * 1024 // Evict cold files if SSD free < 25 GiB
	ssdCacheTargetFreeBytes uint64 = 35 * 1024 * 1024 * 1024 // Evict until SSD free >= 35 GiB
	ssdPromoteMinFreeBytes  uint64 = 30 * 1024 * 1024 * 1024 // Only promote HDD -> SSD when free >= 30 GiB
	ssdColdEvictNormalDays         = 30                      // Low-heat files (access_count <= 1) evicted after 30d idle
	ssdColdEvictHotDays            = 90                      // High-heat files evicted after 90d idle
)

var (
	ErrIntegrityMismatch = errors.New("file integrity checksum mismatch")
)

// HDDArchiver manages the 2-Tier Smart Hot-File SSD Cache & HDD Durability Engine:
// 1. Write-Back Archive (SSD -> HDD): sequentially copies newly uploaded originals to HDD with
//    post-write fsync + SHA-256 verification while KEEPING them warm on SSD for <15ms P95 downloads.
// 2. Smart Auto-Promote (HDD -> SSD): promotes frequently downloaded/viewed originals back onto SSD.
// 3. Verified 30/90-Day Cold Eviction + Free-Space Guard: NEVER deletes an SSD copy unless the HDD
//    master copy passes BOTH exact byte-size AND full SHA-256 checksum verification (auto-repairing
//    any corrupted/truncated HDD copy from the healthy SSD copy first).
type HDDArchiver struct {
	fs     *storage.TieredFS
	pool   *pgxpool.Pool
	log    *slog.Logger
	wakeCh chan struct{}
}

func NewHDDArchiver(tieredFS *storage.TieredFS, pool *pgxpool.Pool, log *slog.Logger) *HDDArchiver {
	return &HDDArchiver{
		fs:     tieredFS,
		pool:   pool,
		log:    log,
		wakeCh: make(chan struct{}, 1),
	}
}

// Notify wakes the sequential archiver immediately after a new original lands in SSD cache.
func (a *HDDArchiver) Notify() {
	select {
	case a.wakeCh <- struct{}{}:
	default:
	}
}

// Start runs the sequential SSD <-> HDD durability, hot-promotion, and 30/90-day eviction loops.
func (a *HDDArchiver) Start(ctx context.Context) {
	if err := os.MkdirAll(a.fs.OriginalsCacheDir(), 0o755); err != nil {
		a.log.Warn("failed creating originals_cache directory", "error", err.Error())
	}

	// Initial archive sweep on startup
	a.archiveNewToHDD(ctx)

	archiveTicker := time.NewTicker(12 * time.Second)
	cacheTicker := time.NewTicker(90 * time.Second)
	defer archiveTicker.Stop()
	defer cacheTicker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-a.wakeCh:
			select {
			case <-ctx.Done():
				return
			case <-time.After(1500 * time.Millisecond):
			}
			a.archiveNewToHDD(ctx)
		case <-archiveTicker.C:
			a.archiveNewToHDD(ctx)
		case <-cacheTicker.C:
			a.promoteHotFromHDD(ctx)
			a.evictColdFromSSD(ctx)
		}
	}
}

// archiveNewToHDD ensures every original in SSD originals_cache has a durable fsynced + SHA-256 verified
// copy on HDD, while KEEPING the warm copy on SSD for ultra-fast downloads.
func (a *HDDArchiver) archiveNewToHDD(ctx context.Context) {
	cacheRoot := a.fs.OriginalsCacheDir()
	type pendingItem struct {
		relPath  string
		cacheAbs string
		size     int64
	}
	pending := make([]pendingItem, 0, 64)
	verifyBuf := make([]byte, 1024*1024)

	_ = filepath.WalkDir(cacheRoot, func(path string, d fs.DirEntry, err error) error {
		if err != nil || ctx.Err() != nil || d.IsDir() {
			return nil
		}
		if strings.HasSuffix(d.Name(), ".part") {
			return nil
		}
		rel, relErr := filepath.Rel(cacheRoot, path)
		if relErr != nil {
			return nil
		}
		rel = filepath.ToSlash(rel)
		if err := security.ValidateShardedRelPath(rel); err != nil {
			return nil
		}
		info, statErr := d.Info()
		if statErr != nil || info.Size() <= 0 {
			return nil
		}
		hddAbs, hErr := a.fs.ResolveOriginal(rel)
		if hErr != nil {
			return nil
		}
		// Skip ONLY if HDD file exists, has identical size, AND matches full SHA-256 checksum
		if hInfo, hStatErr := os.Stat(hddAbs); hStatErr == nil && hInfo.Size() == info.Size() {
			expectedSize, expectedHash := a.lookupExpectedPhotoMeta(ctx, rel)
			if ok, _, _, _ := verifyHDDMatchesSSD(path, hddAbs, expectedSize, expectedHash, verifyBuf); ok {
				return nil
			}
			a.log.Warn("hdd_archiver_detected_corrupt_hdd_copy_scheduling_repair", "rel_path", rel)
		}
		pending = append(pending, pendingItem{
			relPath:  rel,
			cacheAbs: path,
			size:     info.Size(),
		})
		return nil
	})

	if len(pending) == 0 {
		return
	}

	archived := 0
	var totalBytes int64

	for _, item := range pending {
		if ctx.Err() != nil {
			break
		}
		hddAbs, err := a.fs.ResolveOriginal(item.relPath)
		if err != nil {
			continue
		}
		expectedSize, expectedHash := a.lookupExpectedPhotoMeta(ctx, item.relPath)
		if expectedSize > 0 && item.size != expectedSize {
			a.log.Error("hdd_archiver_refused_ssd_size_mismatch", "rel_path", item.relPath, "ssd_size", item.size, "expected_size", expectedSize)
			continue
		}
		writtenHash, err := archiveSequentialCopy(item.cacheAbs, hddAbs, item.size, verifyBuf)
		if err != nil {
			if os.IsNotExist(err) {
				continue
			}
			a.log.Warn("hdd_archiver_copy_failed", "rel_path", item.relPath, "error", err.Error())
			continue
		}
		if len(expectedHash) == sha256.Size && !bytes.Equal(writtenHash, expectedHash) {
			a.log.Error("hdd_archiver_sha256_mismatch_against_db_metadata", "rel_path", item.relPath)
			continue
		}
		if a.pool != nil {
			_, _ = a.pool.Exec(ctx, `
				INSERT INTO media_hot_cache (
					original_path, file_size, access_count, heat_score,
					last_accessed_at, cached_on_ssd, archived_on_hdd, promoted_at, updated_at
				) VALUES ($1, $2, 1, 2.0, NOW(), TRUE, TRUE, NOW(), NOW())
				ON CONFLICT (original_path) DO UPDATE SET
					file_size       = EXCLUDED.file_size,
					cached_on_ssd   = TRUE,
					archived_on_hdd = TRUE,
					updated_at      = NOW()
			`, item.relPath, item.size)
		}
		archived++
		totalBytes += item.size
	}

	if archived > 0 {
		a.log.Info("hdd_archiver_synced_batch_kept_warm_on_ssd",
			"files_archived", archived,
			"total_mb", float64(totalBytes)/(1024*1024),
			"remaining", len(pending)-archived,
		)
	}
}

// promoteHotFromHDD pulls frequently downloaded/viewed originals from slow HDD up to SSD with SHA-256 verification.
func (a *HDDArchiver) promoteHotFromHDD(ctx context.Context) {
	if a.pool == nil {
		return
	}
	ssdStat := storage.StatDiskUsage(a.fs.ThumbDir())
	if ssdStat.TotalBytes > 0 && ssdStat.FreeBytes < ssdPromoteMinFreeBytes {
		return
	}

	rows, err := a.pool.Query(ctx, `
		SELECT original_path, file_size
		FROM media_hot_cache
		WHERE cached_on_ssd = FALSE
		  AND archived_on_hdd = TRUE
		  AND (access_count >= 2 OR heat_score >= 3.0)
		  AND last_accessed_at >= NOW() - INTERVAL '30 days'
		ORDER BY heat_score DESC, last_accessed_at DESC
		LIMIT 24
	`)
	if err != nil {
		return
	}
	type candidate struct {
		rel  string
		size int64
	}
	list := make([]candidate, 0, 24)
	for rows.Next() {
		var c candidate
		if rows.Scan(&c.rel, &c.size) == nil {
			list = append(list, c)
		}
	}
	rows.Close()
	if len(list) == 0 {
		return
	}

	buf := make([]byte, 1024*1024)
	promoted := 0
	for _, item := range list {
		if ctx.Err() != nil {
			break
		}
		if err := security.ValidateShardedRelPath(item.rel); err != nil {
			continue
		}
		hddAbs, err1 := a.fs.ResolveOriginal(item.rel)
		ssdAbs, err2 := a.fs.ResolveOriginalCache(item.rel)
		if err1 != nil || err2 != nil {
			continue
		}
		fi, err := os.Stat(hddAbs)
		if err != nil || fi.Size() <= 0 {
			continue
		}
		expectedSize, expectedHash := a.lookupExpectedPhotoMeta(ctx, item.rel)
		if ok, _, _, _ := verifyHDDMatchesSSD(ssdAbs, hddAbs, expectedSize, expectedHash, buf); ok {
			_, _ = a.pool.Exec(ctx, `UPDATE media_hot_cache SET cached_on_ssd = TRUE, promoted_at = NOW(), updated_at = NOW() WHERE original_path = $1`, item.rel)
			continue
		}
		if _, err := archiveSequentialCopy(hddAbs, ssdAbs, fi.Size(), buf); err != nil {
			continue
		}
		_, _ = a.pool.Exec(ctx, `
			UPDATE media_hot_cache
			SET cached_on_ssd = TRUE, file_size = $2, promoted_at = NOW(), updated_at = NOW()
			WHERE original_path = $1
		`, item.rel, fi.Size())
		promoted++
	}
	if promoted > 0 {
		a.log.Info("smart_ssd_cache_promoted_hot_files", "promoted_count", promoted)
	}
}

// evictColdFromSSD removes cold files untouched for 30/90 days (or lowest-heat when SSD free < 25 GiB)
// ONLY after verifying BOTH exact byte size AND full SHA-256 checksum on HDD.
func (a *HDDArchiver) evictColdFromSSD(ctx context.Context) {
	if a.pool == nil {
		return
	}
	// Apply gentle time-decay so old spikes eventually cool down naturally
	_, _ = a.pool.Exec(ctx, `
		UPDATE media_hot_cache
		SET heat_score = GREATEST(0, heat_score * 0.995)
		WHERE cached_on_ssd = TRUE AND updated_at < NOW() - INTERVAL '6 hours'
	`)

	// 1. Evict expired cold files (>90d any file, or >30d for low-heat access_count <= 1)
	rows, err := a.pool.Query(ctx, `
		SELECT original_path
		FROM media_hot_cache
		WHERE cached_on_ssd = TRUE
		  AND archived_on_hdd = TRUE
		  AND (
		      last_accessed_at < NOW() - INTERVAL '90 days'
		      OR (access_count <= 1 AND last_accessed_at < NOW() - INTERVAL '30 days')
		  )
		ORDER BY last_accessed_at ASC
		LIMIT 60
	`)
	if err == nil {
		var toEvict []string
		for rows.Next() {
			var rel string
			if rows.Scan(&rel) == nil {
				toEvict = append(toEvict, rel)
			}
		}
		rows.Close()
		a.evictRelPaths(ctx, toEvict, "cold_ttl")
	}

	// 2. Free-space pressure guard: if SSD free < 25 GiB, evict lowest-heat archived files until >= 35 GiB
	ssdStat := storage.StatDiskUsage(a.fs.ThumbDir())
	if ssdStat.TotalBytes > 0 && ssdStat.FreeBytes < ssdCacheMinFreeBytes {
		rows2, err2 := a.pool.Query(ctx, `
			SELECT original_path
			FROM media_hot_cache
			WHERE cached_on_ssd = TRUE AND archived_on_hdd = TRUE
			ORDER BY heat_score ASC, last_accessed_at ASC
			LIMIT 200
		`)
		if err2 == nil {
			var pressure []string
			for rows2.Next() {
				var rel string
				if rows2.Scan(&rel) == nil {
					pressure = append(pressure, rel)
				}
			}
			rows2.Close()
			for _, rel := range pressure {
				a.evictRelPaths(ctx, []string{rel}, "ssd_space_guard")
				if st := storage.StatDiskUsage(a.fs.ThumbDir()); st.FreeBytes >= ssdCacheTargetFreeBytes {
					break
				}
			}
		}
	}
}

func (a *HDDArchiver) lookupExpectedPhotoMeta(ctx context.Context, relPath string) (int64, []byte) {
	if a.pool == nil {
		return 0, nil
	}
	var sz int64
	var hash []byte
	err := a.pool.QueryRow(ctx, `
		SELECT file_size, file_hash
		FROM photos
		WHERE original_path = $1 AND processing_status = 'ready'
		LIMIT 1
	`, relPath).Scan(&sz, &hash)
	if err != nil {
		return 0, nil
	}
	return sz, hash
}

// VerifyAndEvictOne strictly enforces the SSD->HDD durability invariant for a single file:
// 1. Verifies HDD copy matches SSD copy on BOTH exact byte size AND full SHA-256 (plus DB metadata if provided).
// 2. If HDD copy is missing, truncated, or corrupted (even with size > 0 or matching size with flipped bits!),
//    it REFUSES to delete the SSD copy and attempts an atomic fsync + SHA-256 verified repair to HDD first.
// 3. Only unlinks the SSD copy once post-verification succeeds 100%.
func (a *HDDArchiver) VerifyAndEvictOne(ctx context.Context, rel string, expectedSize int64, expectedHash []byte, buf []byte) (evicted bool, repaired bool, err error) {
	if err := security.ValidateShardedRelPath(rel); err != nil {
		return false, false, err
	}
	hddAbs, err1 := a.fs.ResolveOriginal(rel)
	ssdAbs, err2 := a.fs.ResolveOriginalCache(rel)
	if err1 != nil || err2 != nil {
		return false, false, fmt.Errorf("resolve paths: %v %v", err1, err2)
	}
	if len(buf) == 0 {
		buf = make([]byte, 1024*1024)
	}

	// If SSD file is already gone, nothing to remove (verify HDD exists before marking evicted)
	if _, sErr := os.Stat(ssdAbs); os.IsNotExist(sErr) {
		if hInfo, hErr := os.Stat(hddAbs); hErr == nil && hInfo.Size() > 0 {
			return true, false, nil
		}
		return false, false, os.ErrNotExist
	}

	ok, ssdHash, ssdSize, reason := verifyHDDMatchesSSD(ssdAbs, hddAbs, expectedSize, expectedHash, buf)
	if !ok {
		// Safety guard: if we have DB canonical hash and SSD itself doesn't match DB, NEVER touch either copy!
		if len(expectedHash) == sha256.Size && len(ssdHash) == sha256.Size && !bytes.Equal(ssdHash, expectedHash) {
			if a.log != nil {
				a.log.Error("hdd_evict_aborted_ssd_hash_mismatch_db", "rel_path", rel, "reason", reason)
			}
			return false, false, ErrIntegrityMismatch
		}
		if expectedSize > 0 && ssdSize != expectedSize {
			if a.log != nil {
				a.log.Error("hdd_evict_aborted_ssd_size_mismatch_db", "rel_path", rel, "ssd_size", ssdSize, "expected_size", expectedSize)
			}
			return false, false, ErrIntegrityMismatch
		}

		// Repair corrupted/missing HDD copy from the verified healthy SSD copy before any eviction!
		if a.log != nil {
			a.log.Warn("hdd_evict_detected_mismatch_repairing_from_ssd", "rel_path", rel, "reason", reason)
		}
		if _, copyErr := archiveSequentialCopy(ssdAbs, hddAbs, ssdSize, buf); copyErr != nil {
			return false, false, fmt.Errorf("repair hdd copy: %w", copyErr)
		}
		repaired = true

		// Re-verify post-repair before allowing SSD deletion
		ok2, _, _, reason2 := verifyHDDMatchesSSD(ssdAbs, hddAbs, expectedSize, expectedHash, buf)
		if !ok2 {
			if a.log != nil {
				a.log.Error("hdd_evict_aborted_post_repair_verification_failed", "rel_path", rel, "reason", reason2)
			}
			return false, repaired, fmt.Errorf("%w: %s", ErrIntegrityMismatch, reason2)
		}
	}

	if err := os.Remove(ssdAbs); err != nil && !os.IsNotExist(err) {
		return false, repaired, err
	}
	return true, repaired, nil
}

func (a *HDDArchiver) evictRelPaths(ctx context.Context, rels []string, reason string) {
	evicted := 0
	repairedCount := 0
	buf := make([]byte, 1024*1024)
	for _, rel := range rels {
		expectedSize, expectedHash := a.lookupExpectedPhotoMeta(ctx, rel)
		didEvict, didRepair, err := a.VerifyAndEvictOne(ctx, rel, expectedSize, expectedHash, buf)
		if didRepair {
			repairedCount++
		}
		if err != nil || !didEvict {
			continue
		}
		if a.pool != nil {
			_, _ = a.pool.Exec(ctx, `
				UPDATE media_hot_cache
				SET cached_on_ssd = FALSE, evicted_at = NOW(), updated_at = NOW()
				WHERE original_path = $1
			`, rel)
		}
		evicted++
	}
	if evicted > 0 || repairedCount > 0 {
		a.log.Info("smart_ssd_cache_evicted_cold_files", "count", evicted, "repaired_hdd", repairedCount, "reason", reason)
	}
}

func computeFileSHA256AndSize(path string, buf []byte) ([]byte, int64, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, 0, err
	}
	defer f.Close()
	if len(buf) == 0 {
		buf = make([]byte, 1024*1024)
	}
	h := sha256.New()
	n, err := io.CopyBuffer(h, f, buf)
	if err != nil {
		return nil, 0, err
	}
	return h.Sum(nil), n, nil
}

// verifyHDDMatchesSSD checks that both SSD and HDD copies exist, have identical non-zero byte sizes,
// match expected metadata size (when provided), and have identical SHA-256 digests (matching expectedHash if provided).
func verifyHDDMatchesSSD(ssdAbs, hddAbs string, expectedSize int64, expectedHash []byte, buf []byte) (bool, []byte, int64, string) {
	sInfo, sErr := os.Stat(ssdAbs)
	if sErr != nil || sInfo.Size() <= 0 {
		return false, nil, 0, "ssd_missing_or_empty"
	}
	ssdHash, ssdReadSize, err := computeFileSHA256AndSize(ssdAbs, buf)
	if err != nil || ssdReadSize != sInfo.Size() {
		return false, nil, sInfo.Size(), "ssd_read_failed"
	}

	hInfo, hErr := os.Stat(hddAbs)
	if hErr != nil {
		return false, ssdHash, ssdReadSize, "hdd_missing"
	}
	if hInfo.Size() <= 0 {
		return false, ssdHash, ssdReadSize, "hdd_empty"
	}
	if hInfo.Size() != ssdReadSize {
		return false, ssdHash, ssdReadSize, fmt.Sprintf("size_mismatch(ssd=%d,hdd=%d)", ssdReadSize, hInfo.Size())
	}
	if expectedSize > 0 && hInfo.Size() != expectedSize {
		return false, ssdHash, ssdReadSize, fmt.Sprintf("metadata_size_mismatch(hdd=%d,meta=%d)", hInfo.Size(), expectedSize)
	}

	hddHash, hddReadSize, err := computeFileSHA256AndSize(hddAbs, buf)
	if err != nil || hddReadSize != hInfo.Size() {
		return false, ssdHash, ssdReadSize, "hdd_read_failed"
	}
	if !bytes.Equal(ssdHash, hddHash) {
		return false, ssdHash, ssdReadSize, "sha256_mismatch_ssd_vs_hdd"
	}
	if len(expectedHash) == sha256.Size && !bytes.Equal(hddHash, expectedHash) {
		return false, ssdHash, ssdReadSize, "sha256_mismatch_hdd_vs_db"
	}
	return true, ssdHash, ssdReadSize, ""
}

// archiveSequentialCopy copies src -> dst atomically via .part temp file, calls fsync,
// verifies exact byte count AND re-reads the written temp file to confirm SHA-256 integrity
// BEFORE renaming into place.
func archiveSequentialCopy(src, dst string, expectedSize int64, buf []byte) ([]byte, error) {
	if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
		return nil, err
	}
	in, err := os.Open(src)
	if err != nil {
		return nil, err
	}
	defer in.Close()

	if len(buf) == 0 {
		buf = make([]byte, 1024*1024)
	}

	tmp := dst + ".part"
	out, err := os.OpenFile(tmp, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644)
	if err != nil {
		return nil, err
	}

	srcHasher := sha256.New()
	written, err := io.CopyBuffer(out, io.TeeReader(in, srcHasher), buf)
	if err != nil {
		_ = out.Close()
		_ = os.Remove(tmp)
		return nil, err
	}
	if err := out.Sync(); err != nil {
		_ = out.Close()
		_ = os.Remove(tmp)
		return nil, err
	}
	if err := out.Close(); err != nil {
		_ = os.Remove(tmp)
		return nil, err
	}
	if expectedSize > 0 && written != expectedSize {
		_ = os.Remove(tmp)
		return nil, io.ErrShortWrite
	}

	srcSum := srcHasher.Sum(nil)

	// Post-write readback verification: catch silent disk/controller corruption BEFORE atomic rename!
	dstSum, dstSize, err := computeFileSHA256AndSize(tmp, buf)
	if err != nil || dstSize != written || !bytes.Equal(dstSum, srcSum) {
		_ = os.Remove(tmp)
		return nil, fmt.Errorf("%w: post-write readback failed", ErrIntegrityMismatch)
	}

	if err := os.Rename(tmp, dst); err != nil {
		_ = os.Remove(tmp)
		return nil, err
	}
	return srcSum, nil
}
