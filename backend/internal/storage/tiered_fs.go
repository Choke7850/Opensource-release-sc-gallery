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
package storage

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"syscall"

	"github.com/google/uuid"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/security"
)

type TieredFS struct {
	mediaRoot     string
	originalsRoot string
}

func NewTieredFS(mediaRoot, originalsRoot string) *TieredFS {
	return &TieredFS{
		mediaRoot:     filepath.Clean(mediaRoot),
		originalsRoot: filepath.Clean(originalsRoot),
	}
}

func (fs *TieredFS) StagingDir() string        { return filepath.Join(fs.mediaRoot, "staging") }
func (fs *TieredFS) OriginalsCacheDir() string { return filepath.Join(fs.mediaRoot, "originals_cache") }
func (fs *TieredFS) ThumbDir() string          { return filepath.Join(fs.mediaRoot, "thumb") }
func (fs *TieredFS) PreviewDir() string        { return filepath.Join(fs.mediaRoot, "preview") }
func (fs *TieredFS) QuarantineDir() string      { return filepath.Join(fs.mediaRoot, "quarantine") }
func (fs *TieredFS) SubmissionsDir() string     { return filepath.Join(fs.mediaRoot, "quarantine", "submissions") }
func (fs *TieredFS) SubmissionsThumbDir() string { return filepath.Join(fs.mediaRoot, "quarantine", "submissions", "thumbs") }
func (fs *TieredFS) OriginalsDir() string       { return fs.originalsRoot }

// ShardedRelPath creates a 2-level hash-sharded relative path using UUID hex characters:
// e.g. a1/b2/a1b2c3d4-....webp
func ShardedRelPath(photoID uuid.UUID, ext string) string {
	cleanHex := strings.ReplaceAll(strings.ToLower(photoID.String()), "-", "")
	h1 := cleanHex[0:2]
	h2 := cleanHex[2:4]
	return fmt.Sprintf("%s/%s/%s.%s", h1, h2, strings.ToLower(photoID.String()), strings.TrimPrefix(strings.ToLower(ext), "."))
}

// WriteStaging validates magic bytes and streams an uploaded file into SSD staging up to maxBytes.
func (fs *TieredFS) WriteStaging(photoID uuid.UUID, src io.Reader, maxBytes int64) (relName string, size int64, det *DetectedImage, err error) {
	det, head, err := DetectReader(src)
	if err != nil {
		return "", 0, nil, err
	}

	relName = photoID.String() + ".upload"
	destPath, err := security.SafeJoin(fs.StagingDir(), relName)
	if err != nil {
		return "", 0, nil, err
	}
	if err := os.MkdirAll(filepath.Dir(destPath), 0o755); err != nil {
		return "", 0, nil, fmt.Errorf("create staging dir: %w", err)
	}

	tmpPath := destPath + ".part"
	f, err := os.OpenFile(tmpPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o640)
	if err != nil {
		return "", 0, nil, fmt.Errorf("open staging file: %w", err)
	}

	cleanup := func() {
		_ = f.Close()
		_ = os.Remove(tmpPath)
	}

	nHead, err := f.Write(head)
	if err != nil {
		cleanup()
		return "", 0, nil, fmt.Errorf("write header to staging: %w", err)
	}

	limited := io.LimitReader(src, maxBytes-int64(nHead)+1)
	nRest, err := io.Copy(f, limited)
	if err != nil {
		cleanup()
		return "", 0, nil, fmt.Errorf("stream to staging: %w", err)
	}
	total := int64(nHead) + nRest
	if total > maxBytes {
		cleanup()
		return "", 0, nil, fmt.Errorf("file exceeds maximum allowed size (%d bytes)", maxBytes)
	}

	if err := f.Sync(); err != nil {
		cleanup()
		return "", 0, nil, fmt.Errorf("sync staging file: %w", err)
	}
	if err := f.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return "", 0, nil, err
	}
	if err := os.Rename(tmpPath, destPath); err != nil {
		_ = os.Remove(tmpPath)
		return "", 0, nil, fmt.Errorf("finalize staging file: %w", err)
	}
	return relName, total, det, nil
}

func (fs *TieredFS) ResolveStaging(relName string) (string, error) {
	return security.SafeJoin(fs.StagingDir(), relName)
}

func (fs *TieredFS) ResolveOriginal(relPath string) (string, error) {
	if err := security.ValidateShardedRelPath(relPath); err != nil {
		return "", err
	}
	return security.SafeJoin(fs.OriginalsDir(), relPath)
}

func (fs *TieredFS) ResolveOriginalCache(relPath string) (string, error) {
	if err := security.ValidateShardedRelPath(relPath); err != nil {
		return "", err
	}
	return security.SafeJoin(fs.OriginalsCacheDir(), relPath)
}

// ResolveOriginalReadable checks the PM883 SSD write-back cache first for hot newly-uploaded photos,
// falling back to the Seagate Exos HDD archive.
func (fs *TieredFS) ResolveOriginalReadable(relPath string) (absPath string, inCache bool, err error) {
	cachePath, err := fs.ResolveOriginalCache(relPath)
	if err != nil {
		return "", false, err
	}
	if _, statErr := os.Stat(cachePath); statErr == nil {
		return cachePath, true, nil
	}
	hddPath, err := fs.ResolveOriginal(relPath)
	if err != nil {
		return "", false, err
	}
	return hddPath, false, nil
}

func (fs *TieredFS) ResolveThumb(relPath string) (string, error) {
	if err := security.ValidateShardedRelPath(relPath); err != nil {
		return "", err
	}
	return security.SafeJoin(fs.ThumbDir(), relPath)
}

func (fs *TieredFS) ResolvePreview(relPath string) (string, error) {
	if err := security.ValidateShardedRelPath(relPath); err != nil {
		return "", err
	}
	return security.SafeJoin(fs.PreviewDir(), relPath)
}

func (fs *TieredFS) RemoveStaging(relName string) {
	if p, err := fs.ResolveStaging(relName); err == nil {
		_ = os.Remove(p)
	}
}

// ComputeFileSHA256 hashes a file by streaming in 256 KB chunks.
func ComputeFileSHA256(absPath string) ([]byte, string, error) {
	f, err := os.Open(absPath)
	if err != nil {
		return nil, "", err
	}
	defer f.Close()
	h := sha256.New()
	if _, err := io.CopyBuffer(h, f, make([]byte, 256*1024)); err != nil {
		return nil, "", err
	}
	sum := h.Sum(nil)
	return sum, hex.EncodeToString(sum), nil
}

// AtomicMoveCrossDevice safely moves a file across separate mount points (SSD -> HDD)
// without failing on EXDEV: copy to .part on destination -> fsync -> rename -> remove source.
func AtomicMoveCrossDevice(srcAbs, dstAbs string) error {
	if err := os.MkdirAll(filepath.Dir(dstAbs), 0o755); err != nil {
		return fmt.Errorf("create destination directory: %w", err)
	}
	// Fast path if same filesystem
	if err := os.Rename(srcAbs, dstAbs); err == nil {
		return nil
	}

	tmpDst := dstAbs + ".part"
	in, err := os.Open(srcAbs)
	if err != nil {
		return fmt.Errorf("open source for copy: %w", err)
	}
	out, err := os.OpenFile(tmpDst, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o640)
	if err != nil {
		_ = in.Close()
		return fmt.Errorf("open destination part: %w", err)
	}
	_, copyErr := io.CopyBuffer(out, in, make([]byte, 512*1024))
	_ = in.Close()
	if copyErr != nil {
		_ = out.Close()
		_ = os.Remove(tmpDst)
		return fmt.Errorf("copy across devices: %w", copyErr)
	}
	if err := out.Sync(); err != nil {
		_ = out.Close()
		_ = os.Remove(tmpDst)
		return fmt.Errorf("sync destination part: %w", err)
	}
	if err := out.Close(); err != nil {
		_ = os.Remove(tmpDst)
		return err
	}
	if err := os.Rename(tmpDst, dstAbs); err != nil {
		_ = os.Remove(tmpDst)
		return fmt.Errorf("atomic rename destination: %w", err)
	}
	_ = os.Remove(srcAbs)
	return nil
}

// MoveToQuarantine moves public WebP thumb and preview files out of Nginx public roots immediately.
func (fs *TieredFS) MoveToQuarantine(thumbRel, previewRel string) error {
	if thumbRel != "" {
		src, err := fs.ResolveThumb(thumbRel)
		if err != nil {
			return err
		}
		dst, err := security.SafeJoin(filepath.Join(fs.QuarantineDir(), "thumb"), thumbRel)
		if err != nil {
			return err
		}
		if err := moveIfExists(src, dst); err != nil {
			return err
		}
	}
	if previewRel != "" {
		src, err := fs.ResolvePreview(previewRel)
		if err != nil {
			return err
		}
		dst, err := security.SafeJoin(filepath.Join(fs.QuarantineDir(), "preview"), previewRel)
		if err != nil {
			return err
		}
		if err := moveIfExists(src, dst); err != nil {
			return err
		}
	}
	return nil
}

// RestoreFromQuarantine returns previously hidden WebP files back to public Nginx roots.
func (fs *TieredFS) RestoreFromQuarantine(thumbRel, previewRel string) error {
	if thumbRel != "" {
		src, err := security.SafeJoin(filepath.Join(fs.QuarantineDir(), "thumb"), thumbRel)
		if err != nil {
			return err
		}
		dst, err := fs.ResolveThumb(thumbRel)
		if err != nil {
			return err
		}
		if err := moveIfExists(src, dst); err != nil {
			return err
		}
	}
	if previewRel != "" {
		src, err := security.SafeJoin(filepath.Join(fs.QuarantineDir(), "preview"), previewRel)
		if err != nil {
			return err
		}
		dst, err := fs.ResolvePreview(previewRel)
		if err != nil {
			return err
		}
		if err := moveIfExists(src, dst); err != nil {
			return err
		}
	}
	return nil
}

func moveIfExists(src, dst string) error {
	if _, err := os.Stat(src); errors.Is(err, os.ErrNotExist) {
		return nil
	}
	return AtomicMoveCrossDevice(src, dst)
}

// DeletePhotoFiles permanently removes thumb, preview, quarantine copies, original, and staging file if present.
func (fs *TieredFS) DeletePhotoFiles(thumbRel, previewRel, origRel, stagingRel string) {
	if thumbRel != "" {
		if p, err := fs.ResolveThumb(thumbRel); err == nil {
			_ = os.Remove(p)
		}
		if p, err := security.SafeJoin(filepath.Join(fs.QuarantineDir(), "thumb"), thumbRel); err == nil {
			_ = os.Remove(p)
		}
	}
	if previewRel != "" {
		if p, err := fs.ResolvePreview(previewRel); err == nil {
			_ = os.Remove(p)
		}
		if p, err := security.SafeJoin(filepath.Join(fs.QuarantineDir(), "preview"), previewRel); err == nil {
			_ = os.Remove(p)
		}
	}
	if origRel != "" {
		if p, err := fs.ResolveOriginalCache(origRel); err == nil {
			_ = os.Remove(p)
		}
		if p, err := fs.ResolveOriginal(origRel); err == nil {
			_ = os.Remove(p)
		}
	}
	if stagingRel != "" {
		fs.RemoveStaging(stagingRel)
	}
}

// WriteSubmission streams an external submission into isolated quarantine/submissions (never exposed via Nginx),
// validating magic bytes, enforcing maxBytes, and computing SHA-256 in a single pass.
func (fs *TieredFS) WriteSubmission(submissionID uuid.UUID, src io.Reader, maxBytes int64) (relName string, size int64, shaSum []byte, det *DetectedImage, err error) {
	det, head, err := DetectReader(src)
	if err != nil {
		return "", 0, nil, nil, err
	}

	relName = submissionID.String() + ".upload"
	destPath, err := security.SafeJoin(fs.SubmissionsDir(), relName)
	if err != nil {
		return "", 0, nil, nil, err
	}
	if err := os.MkdirAll(filepath.Dir(destPath), 0o755); err != nil {
		return "", 0, nil, nil, fmt.Errorf("create submissions dir: %w", err)
	}

	tmpPath := destPath + ".part"
	f, err := os.OpenFile(tmpPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o640)
	if err != nil {
		return "", 0, nil, nil, fmt.Errorf("open submission file: %w", err)
	}

	cleanup := func() {
		_ = f.Close()
		_ = os.Remove(tmpPath)
	}

	hasher := sha256.New()
	mw := io.MultiWriter(f, hasher)

	nHead, err := mw.Write(head)
	if err != nil {
		cleanup()
		return "", 0, nil, nil, fmt.Errorf("write submission header: %w", err)
	}

	limited := io.LimitReader(src, maxBytes-int64(nHead)+1)
	nRest, err := io.CopyBuffer(mw, limited, make([]byte, 256*1024))
	if err != nil {
		cleanup()
		return "", 0, nil, nil, fmt.Errorf("stream submission: %w", err)
	}
	total := int64(nHead) + nRest
	if total > maxBytes {
		cleanup()
		return "", 0, nil, nil, fmt.Errorf("file exceeds maximum allowed size (%d bytes)", maxBytes)
	}

	if err := f.Sync(); err != nil {
		cleanup()
		return "", 0, nil, nil, fmt.Errorf("sync submission file: %w", err)
	}
	if err := f.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return "", 0, nil, nil, err
	}
	if err := os.Rename(tmpPath, destPath); err != nil {
		_ = os.Remove(tmpPath)
		return "", 0, nil, nil, fmt.Errorf("finalize submission file: %w", err)
	}
	return relName, total, hasher.Sum(nil), det, nil
}

func (fs *TieredFS) WriteSubmissionThumb(submissionID uuid.UUID, jpgBytes []byte) (string, error) {
	if len(jpgBytes) == 0 {
		return "", nil
	}
	relName := submissionID.String() + ".jpg"
	destPath, err := security.SafeJoin(fs.SubmissionsThumbDir(), relName)
	if err != nil {
		return "", err
	}
	if err := os.MkdirAll(filepath.Dir(destPath), 0o755); err != nil {
		return "", fmt.Errorf("create submission thumbs dir: %w", err)
	}
	tmpPath := destPath + ".part"
	if err := os.WriteFile(tmpPath, jpgBytes, 0o640); err != nil {
		return "", err
	}
	if err := os.Rename(tmpPath, destPath); err != nil {
		_ = os.Remove(tmpPath)
		return "", err
	}
	return relName, nil
}

func (fs *TieredFS) ResolveSubmission(relName string) (string, error) {
	return security.SafeJoin(fs.SubmissionsDir(), relName)
}

func (fs *TieredFS) ResolveSubmissionThumb(relName string) (string, error) {
	return security.SafeJoin(fs.SubmissionsThumbDir(), relName)
}

// PromoteSubmissionToStaging moves an approved external submission atomically into the main worker staging queue.
func (fs *TieredFS) PromoteSubmissionToStaging(submissionRel string, photoID uuid.UUID) (string, error) {
	srcPath, err := fs.ResolveSubmission(submissionRel)
	if err != nil {
		return "", err
	}
	stagingRel := photoID.String() + ".upload"
	dstPath, err := fs.ResolveStaging(stagingRel)
	if err != nil {
		return "", err
	}
	if err := AtomicMoveCrossDevice(srcPath, dstPath); err != nil {
		return "", err
	}
	return stagingRel, nil
}

func (fs *TieredFS) RemoveSubmissionFiles(stagingRel, thumbRel string) {
	if stagingRel != "" {
		if p, err := fs.ResolveSubmission(stagingRel); err == nil {
			_ = os.Remove(p)
		}
	}
	if thumbRel != "" {
		if p, err := fs.ResolveSubmissionThumb(thumbRel); err == nil {
			_ = os.Remove(p)
		}
	}
}

// StatDiskUsage reports free/total/used bytes for a mounted Linux directory inside Docker.
func StatDiskUsage(path string) domain.DiskUsage {
	du := domain.DiskUsage{Path: path}
	var st syscall.Statfs_t
	if err := syscall.Statfs(path, &st); err != nil {
		return du
	}
	bsize := uint64(st.Bsize)
	du.TotalBytes = st.Blocks * bsize
	du.FreeBytes = st.Bavail * bsize
	if du.TotalBytes >= du.FreeBytes {
		du.UsedBytes = du.TotalBytes - du.FreeBytes
	}
	return du
}
