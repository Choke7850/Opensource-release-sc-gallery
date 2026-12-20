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
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"testing"

	"github.com/Choke7850/sc-gallery-oss/internal/storage"
)

func newTestArchiver(t *testing.T) (*HDDArchiver, *storage.TieredFS) {
	t.Helper()
	mediaRoot := t.TempDir()
	origRoot := t.TempDir()
	tfs := storage.NewTieredFS(mediaRoot, origRoot)
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	return NewHDDArchiver(tfs, nil, logger), tfs
}

func writeTestFile(t *testing.T, absPath string, data []byte) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(absPath), 0o755); err != nil {
		t.Fatalf("mkdir %s: %v", absPath, err)
	}
	if err := os.WriteFile(absPath, data, 0o644); err != nil {
		t.Fatalf("write %s: %v", absPath, err)
	}
}

func TestHDDArchiver_EvictSuccessWhenSizeAndSHA256Match(t *testing.T) {
	arch, tfs := newTestArchiver(t)
	rel := "ab/cd/11111111-1111-1111-1111-111111111111.jpg"
	payload := bytes.Repeat([]byte("SC-PHOTO-ORIGINAL-GOOD-BYTES-"), 2048)
	sum := sha256.Sum256(payload)

	ssdAbs, _ := tfs.ResolveOriginalCache(rel)
	hddAbs, _ := tfs.ResolveOriginal(rel)
	writeTestFile(t, ssdAbs, payload)
	writeTestFile(t, hddAbs, payload)

	evicted, repaired, err := arch.VerifyAndEvictOne(context.Background(), rel, int64(len(payload)), sum[:], nil)
	if err != nil {
		t.Fatalf("expected clean eviction, got err: %v", err)
	}
	if !evicted || repaired {
		t.Fatalf("expected evicted=true repaired=false, got evicted=%v repaired=%v", evicted, repaired)
	}
	if _, err := os.Stat(ssdAbs); !os.IsNotExist(err) {
		t.Fatalf("expected SSD copy to be removed after verified eviction")
	}
	gotHDD, err := os.ReadFile(hddAbs)
	if err != nil || !bytes.Equal(gotHDD, payload) {
		t.Fatalf("expected intact HDD copy matching original payload")
	}
}

// Reproduces the exact audit scenario:
// Good original on SSD, existing HDD file with size > 0 but truncated/partially corrupted.
// Archiver MUST NOT delete SSD blindly — it must detect the mismatch, repair HDD from SSD, verify SHA-256, and preserve 100% intact data.
func TestHDDArchiver_CorruptedExistingHDDWithNonZeroSizeIsRepairedNotLost(t *testing.T) {
	arch, tfs := newTestArchiver(t)
	rel := "ab/cd/22222222-2222-2222-2222-222222222222.jpg"
	goodPayload := bytes.Repeat([]byte("HEALTHY-JPEG-DATA-"), 4096)
	corruptTruncated := goodPayload[:512] // size > 0, but truncated!
	sum := sha256.Sum256(goodPayload)

	ssdAbs, _ := tfs.ResolveOriginalCache(rel)
	hddAbs, _ := tfs.ResolveOriginal(rel)
	writeTestFile(t, ssdAbs, goodPayload)
	writeTestFile(t, hddAbs, corruptTruncated)

	evicted, repaired, err := arch.VerifyAndEvictOne(context.Background(), rel, int64(len(goodPayload)), sum[:], nil)
	if err != nil {
		t.Fatalf("expected auto-repair and eviction to succeed, got err: %v", err)
	}
	if !repaired || !evicted {
		t.Fatalf("expected repaired=true evicted=true, got repaired=%v evicted=%v", repaired, evicted)
	}
	gotHDD, err := os.ReadFile(hddAbs)
	if err != nil {
		t.Fatalf("read repaired HDD: %v", err)
	}
	if !bytes.Equal(gotHDD, goodPayload) {
		t.Fatalf("HDD file was NOT repaired to exact good payload (len=%d vs %d)", len(gotHDD), len(goodPayload))
	}
}

// Reproduces silent bit-rot where HDD file has the EXACT SAME BYTE SIZE as SSD,
// but 1 byte inside is corrupted. Size-only verification would fail; SHA-256 catches and repairs it!
func TestHDDArchiver_SameSizeBitFlippedHDDDetectedBySHA256(t *testing.T) {
	arch, tfs := newTestArchiver(t)
	rel := "ab/cd/33333333-3333-3333-3333-333333333333.jpg"
	goodPayload := bytes.Repeat([]byte("BIT-EXACT-IMAGE-FRAME-"), 2048)
	bitFlipped := make([]byte, len(goodPayload))
	copy(bitFlipped, goodPayload)
	bitFlipped[len(bitFlipped)/2] ^= 0xFF // Same length, 1 byte corrupted!
	sum := sha256.Sum256(goodPayload)

	ssdAbs, _ := tfs.ResolveOriginalCache(rel)
	hddAbs, _ := tfs.ResolveOriginal(rel)
	writeTestFile(t, ssdAbs, goodPayload)
	writeTestFile(t, hddAbs, bitFlipped)

	evicted, repaired, err := arch.VerifyAndEvictOne(context.Background(), rel, int64(len(goodPayload)), sum[:], nil)
	if err != nil {
		t.Fatalf("expected bit-flip detection + repair, got err: %v", err)
	}
	if !repaired || !evicted {
		t.Fatalf("expected repaired=true evicted=true, got repaired=%v evicted=%v", repaired, evicted)
	}
	gotHDD, _ := os.ReadFile(hddAbs)
	if !bytes.Equal(gotHDD, goodPayload) {
		t.Fatalf("HDD bit-flipped file was not restored to good bytes")
	}
}

// Verifies fail-closed guard: if SSD itself disagrees with canonical DB SHA-256 metadata,
// NEVER overwrite HDD and NEVER delete SSD.
func TestHDDArchiver_RefusesEvictOrOverwriteWhenSSDMismatchesDBMetadata(t *testing.T) {
	arch, tfs := newTestArchiver(t)
	rel := "ab/cd/44444444-4444-4444-4444-444444444444.jpg"
	dbCanonical := bytes.Repeat([]byte("CANONICAL-DB-DATA-"), 1024)
	badSSD := bytes.Repeat([]byte("CORRUPTED-SSD-DATA"), 1024)
	dbSum := sha256.Sum256(dbCanonical)

	ssdAbs, _ := tfs.ResolveOriginalCache(rel)
	hddAbs, _ := tfs.ResolveOriginal(rel)
	writeTestFile(t, ssdAbs, badSSD)
	writeTestFile(t, hddAbs, []byte("partial"))

	evicted, repaired, err := arch.VerifyAndEvictOne(context.Background(), rel, int64(len(dbCanonical)), dbSum[:], nil)
	if !errors.Is(err, ErrIntegrityMismatch) {
		t.Fatalf("expected ErrIntegrityMismatch, got err=%v", err)
	}
	if evicted || repaired {
		t.Fatalf("expected evicted=false repaired=false when SSD disagrees with DB")
	}
	if _, statErr := os.Stat(ssdAbs); statErr != nil {
		t.Fatalf("SSD file must NOT be deleted on integrity error")
	}
}

func TestArchiveSequentialCopy_WritesExactSHA256AndCleansTemp(t *testing.T) {
	dir := t.TempDir()
	src := filepath.Join(dir, "src.jpg")
	dst := filepath.Join(dir, "sub", "dst.jpg")
	payload := bytes.Repeat([]byte("SEQUENTIAL-COPY-TEST-"), 1024)
	expected := sha256.Sum256(payload)
	writeTestFile(t, src, payload)

	gotSum, err := archiveSequentialCopy(src, dst, int64(len(payload)), nil)
	if err != nil {
		t.Fatalf("archiveSequentialCopy failed: %v", err)
	}
	if !bytes.Equal(gotSum, expected[:]) {
		t.Fatalf("returned sha256 mismatch")
	}
	if _, err := os.Stat(dst + ".part"); !os.IsNotExist(err) {
		t.Fatalf("expected .part temporary file to be cleaned up")
	}
}
