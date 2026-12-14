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

	"github.com/Choke7850/sc-gallery-oss/internal/security"
	"github.com/Choke7850/sc-gallery-oss/internal/storage"
)

// HDDArchiver drains validated original photos from the Samsung PM883 SSD write-back cache
// onto the Seagate Exos HDD using a single sequential writer so concurrent upload bursts
// never stall on mechanical disk seeks.
type HDDArchiver struct {
	fs     *storage.TieredFS
	log    *slog.Logger
	wakeCh chan struct{}
}

func NewHDDArchiver(tieredFS *storage.TieredFS, log *slog.Logger) *HDDArchiver {
	return &HDDArchiver{
		fs:     tieredFS,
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

// Start runs the single-threaded sequential SSD -> HDD archiver loop until ctx is cancelled.
func (a *HDDArchiver) Start(ctx context.Context) {
	if err := os.MkdirAll(a.fs.OriginalsCacheDir(), 0o755); err != nil {
		a.log.Warn("failed creating originals_cache directory", "error", err.Error())
	}

	// Initial sweep on startup in case previous run exited with cached originals pending
	a.sweep(ctx)

	ticker := time.NewTicker(8 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-a.wakeCh:
			// Brief coalesce delay so bursts write to SSD at full speed while archiver streams sequentially
			select {
			case <-ctx.Done():
				return
			case <-time.After(1500 * time.Millisecond):
			}
			a.sweep(ctx)
		case <-ticker.C:
			a.sweep(ctx)
		}
	}
}

func (a *HDDArchiver) sweep(ctx context.Context) {
	cacheRoot := a.fs.OriginalsCacheDir()
	type pendingItem struct {
		relPath  string
		cacheAbs string
		size     int64
	}
	pending := make([]pendingItem, 0, 64)

	_ = filepath.WalkDir(cacheRoot, func(path string, d fs.DirEntry, err error) error {
		if err != nil || ctx.Err() != nil {
			return nil
		}
		if d.IsDir() {
			return nil
		}
		name := d.Name()
		if strings.HasSuffix(name, ".part") {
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

	moved := 0
	var totalBytes int64
	buf := make([]byte, 1024*1024) // 1 MiB sequential buffer optimal for Exos HDD streaming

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
				// Photo was permanently deleted while queued; nothing to archive
				continue
			}
			a.log.Warn("hdd_archiver_copy_failed", "rel_path", item.relPath, "error", err.Error())
			continue
		}
		// Remove SSD cached copy ONLY after HDD copy is fsynced, atomically renamed, and size-verified
		_ = os.Remove(item.cacheAbs)
		moved++
		totalBytes += item.size
	}

	if moved > 0 {
		a.log.Info("hdd_archiver_flushed_batch",
			"files_moved", moved,
			"total_mb", float64(totalBytes)/(1024*1024),
			"remaining", len(pending)-moved,
		)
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
