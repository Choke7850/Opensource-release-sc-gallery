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

// HDDArchiver manages the 2-Tier Smart Hot-File SSD Cache & Seagate Exos HDD Durability Engine:
// 1. Write-Back Archive (SSD -> HDD): sequentially copies newly uploaded originals to HDD while KEEPING
//    them warm on SSD so immediate download bursts serve from Samsung PM883 SSD at <15ms P95.
// 2. Smart Auto-Promote (HDD -> SSD): promotes frequently downloaded/viewed originals back onto SSD.
// 3. Adaptive 30/90-Day Cold Eviction + Free-Space Guard: removes cold/low-heat already-archived files
//    from SSD once untouched for 30–90 days (or when SSD free space drops below 25 GiB).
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

// archiveNewToHDD ensures every original in SSD originals_cache has a durable fsynced copy on Exos HDD,
// while KEEPING the warm copy on SSD for ultra-fast downloads (zero immediate eviction!).
func (a *HDDArchiver) archiveNewToHDD(ctx context.Context) {
	cacheRoot := a.fs.OriginalsCacheDir()
	type pendingItem struct {
		relPath  string
		cacheAbs string
		size     int64
	}
	pending := make([]pendingItem, 0, 64)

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
		// Skip if already durably archived on HDD with matching byte size
		if hInfo, hStatErr := os.Stat(hddAbs); hStatErr == nil && hInfo.Size() == info.Size() {
			return nil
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
	buf := make([]byte, 1024*1024)

	for _, item := range pending {
		if ctx.Err() != nil {
			break
		}
		hddAbs, err := a.fs.ResolveOriginal(item.relPath)
		if err != nil {
			continue
		}
		if err := archiveSequentialCopy(item.cacheAbs, hddAbs, item.size, buf); err != nil {
			if os.IsNotExist(err) {
				continue
			}
			a.log.Warn("hdd_archiver_copy_failed", "rel_path", item.relPath, "error", err.Error())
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

// promoteHotFromHDD pulls frequently downloaded/viewed originals from slow HDD up to Samsung PM883 SSD.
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
		if curSSD, sErr := os.Stat(ssdAbs); sErr == nil && curSSD.Size() == fi.Size() {
			_, _ = a.pool.Exec(ctx, `UPDATE media_hot_cache SET cached_on_ssd = TRUE, promoted_at = NOW(), updated_at = NOW() WHERE original_path = $1`, item.rel)
			continue
		}
		if err := archiveSequentialCopy(hddAbs, ssdAbs, fi.Size(), buf); err != nil {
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
// ONLY after verifying the master copy is safely intact on Exos HDD.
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

func (a *HDDArchiver) evictRelPaths(ctx context.Context, rels []string, reason string) {
	evicted := 0
	for _, rel := range rels {
		if err := security.ValidateShardedRelPath(rel); err != nil {
			continue
		}
		hddAbs, err1 := a.fs.ResolveOriginal(rel)
		ssdAbs, err2 := a.fs.ResolveOriginalCache(rel)
		if err1 != nil || err2 != nil {
			continue
		}
		// Safety invariant: NEVER evict from SSD unless verified master copy exists on HDD!
		if hInfo, hErr := os.Stat(hddAbs); hErr != nil || hInfo.Size() <= 0 {
			continue
		}
		_ = os.Remove(ssdAbs)
		_, _ = a.pool.Exec(ctx, `
			UPDATE media_hot_cache
			SET cached_on_ssd = FALSE, evicted_at = NOW(), updated_at = NOW()
			WHERE original_path = $1
		`, rel)
		evicted++
	}
	if evicted > 0 {
		a.log.Info("smart_ssd_cache_evicted_cold_files", "count", evicted, "reason", reason)
	}
}

func archiveSequentialCopy(src, dst string, expectedSize int64, buf []byte) error {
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
	written, err := io.CopyBuffer(out, in, buf)
	if err != nil {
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
	if written != expectedSize {
		_ = os.Remove(tmp)
		return io.ErrShortWrite
	}
	if err := os.Rename(tmp, dst); err != nil {
		_ = os.Remove(tmp)
		return err
	}
	return nil
}
