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
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/security"
	"github.com/Choke7850/sc-gallery-oss/internal/storage"
)

func TestGenerateTicketCodeEntropyAndFormat(t *testing.T) {
	re := regexp.MustCompile(`^REP-[0-9A-F]{12}$`)
	seen := make(map[string]struct{}, 200)
	for i := 0; i < 200; i++ {
		code := generateTicketCode("REP")
		if !re.MatchString(code) {
			t.Fatalf("expected 48-bit ticket code matching REP-[0-9A-F]{12}, got %q", code)
		}
		if _, dup := seen[code]; dup {
			t.Fatalf("unexpected duplicate 48-bit ticket code: %s", code)
		}
		seen[code] = struct{}{}
	}
}

func TestTrackingTokenGenerationAndHashing(t *testing.T) {
	re := regexp.MustCompile(`^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$`)
	tok := GenerateTrackingToken()
	if !re.MatchString(tok) {
		t.Fatalf("unexpected tracking token format: %q", tok)
	}

	h1 := HashTrackingToken(tok)
	h2 := HashTrackingToken(strings.ToLower(strings.ReplaceAll(tok, "-", " ")))
	if h1 == "" || len(h1) != 64 {
		t.Fatalf("expected 64-char sha256 hex digest, got %q", h1)
	}
	if !security.SecureEqual(h1, h2) {
		t.Fatalf("expected normalized tracking token hash to match: %s vs %s", h1, h2)
	}
	other := HashTrackingToken(GenerateTrackingToken())
	if security.SecureEqual(h1, other) {
		t.Fatalf("distinct tracking tokens must not hash equally")
	}
}

func TestSanitizeTechnicalDetailsPreservesCodeAndStripsControl(t *testing.T) {
	raw := "TypeError: const x = function() { return SELECT * FROM photos; };\n\tline 2\x00\x07end"
	clean := sanitizeTechnicalDetails(raw)
	if !strings.Contains(clean, "const x = function()") || !strings.Contains(clean, "SELECT * FROM photos") {
		t.Fatalf("expected technical details to preserve code/SQL diagnostics, got %q", clean)
	}
	if strings.ContainsRune(clean, '\x00') || strings.ContainsRune(clean, '\x07') {
		t.Fatalf("expected control characters stripped, got %q", clean)
	}
	if !strings.Contains(clean, "\n\tline 2") {
		t.Fatalf("expected newlines and tabs preserved, got %q", clean)
	}

	longInput := strings.Repeat("A", 5000)
	if got := len([]rune(sanitizeTechnicalDetails(longInput))); got != 4000 {
		t.Fatalf("expected truncation to 4000 runes, got %d", got)
	}
}

func TestAuthServiceInvalidateUserSessions(t *testing.T) {
	svc := &AuthService{
		sessionCache: make(map[string]cachedAuthSession),
	}
	targetUID := uuid.New()
	otherUID := uuid.New()

	svc.sessionCache["k1"] = cachedAuthSession{
		sess:      domain.Session{ID: uuid.New(), UserID: targetUID, ExpiresAt: time.Now().Add(time.Hour)},
		user:      domain.User{ID: targetUID, Role: domain.RoleAdmin},
		expiresAt: time.Now().Add(time.Minute),
	}
	svc.sessionCache["k2"] = cachedAuthSession{
		sess:      domain.Session{ID: uuid.New(), UserID: targetUID, ExpiresAt: time.Now().Add(time.Hour)},
		user:      domain.User{ID: targetUID, Role: domain.RoleAdmin},
		expiresAt: time.Now().Add(time.Minute),
	}
	svc.sessionCache["k3"] = cachedAuthSession{
		sess:      domain.Session{ID: uuid.New(), UserID: otherUID, ExpiresAt: time.Now().Add(time.Hour)},
		user:      domain.User{ID: otherUID, Role: domain.RoleStudent},
		expiresAt: time.Now().Add(time.Minute),
	}

	svc.InvalidateUserSessions(targetUID)

	if _, exists := svc.sessionCache["k1"]; exists {
		t.Fatalf("expected target user session k1 evicted")
	}
	if _, exists := svc.sessionCache["k2"]; exists {
		t.Fatalf("expected target user session k2 evicted")
	}
	if _, exists := svc.sessionCache["k3"]; !exists {
		t.Fatalf("expected unrelated user session k3 to remain cached")
	}
}

func TestZIPCRC32CorruptionDetectedOnFullRead(t *testing.T) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	w, err := zw.CreateHeader(&zip.FileHeader{
		Name:   "photo.jpg",
		Method: zip.Store,
	})
	if err != nil {
		t.Fatalf("create zip header: %v", err)
	}
	payload := []byte("JPEG_FAKE_PAYLOAD_FOR_CRC_CHECK_1234567890")
	if _, err := w.Write(payload); err != nil {
		t.Fatalf("write zip payload: %v", err)
	}
	if err := zw.Close(); err != nil {
		t.Fatalf("close zip: %v", err)
	}

	raw := buf.Bytes()
	idx := bytes.Index(raw, []byte("FAKE_PAYLOAD"))
	if idx < 0 {
		t.Fatalf("could not locate payload in zip bytes")
	}
	// Flip a byte inside the stored entry payload without updating CRC-32
	raw[idx] ^= 0xFF

	zr, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
	if err != nil {
		t.Fatalf("open corrupted zip: %v", err)
	}
	rc, err := zr.File[0].Open()
	if err != nil {
		t.Fatalf("open entry: %v", err)
	}
	_, readErr := io.Copy(io.Discard, rc)
	_ = rc.Close()
	if !errors.Is(readErr, zip.ErrChecksum) {
		t.Fatalf("expected zip.ErrChecksum on bit-flipped entry, got %v", readErr)
	}

	// Verify chunk SHA-256 mismatch detection helper logic
	goodHash := sha256.Sum256(payload)
	corruptPayload := append([]byte(nil), payload...)
	corruptPayload[0] ^= 0x01
	badHash := sha256.Sum256(corruptPayload)
	if security.SecureEqual(hex.EncodeToString(goodHash[:]), hex.EncodeToString(badHash[:])) {
		t.Fatalf("expected sha256 digests to differ after bit flip")
	}
}

func TestBulkZIPPreFlightResolveAndMissingManifest(t *testing.T) {
	ssd := t.TempDir()
	hdd := t.TempDir()
	fs := storage.NewTieredFS(ssd, hdd)
	svc := &GalleryDownloadService{fs: fs}

	// Put one original on HDD and leave another missing
	relGood := "ab/cd/11111111-1111-1111-1111-111111111111.jpg"
	hddPath, err := fs.ResolveOriginal(relGood)
	if err != nil {
		t.Fatalf("resolve original path: %v", err)
	}
	if err := os.MkdirAll(filepath.Dir(hddPath), 0o755); err != nil {
		t.Fatalf("mkdir: %v", err)
	}
	if err := os.WriteFile(hddPath, []byte("VALID_JPEG_DATA"), 0o644); err != nil {
		t.Fatalf("write: %v", err)
	}

	gotPath, inCache, sz, err := svc.resolveReadableOriginalForZIP(relGood)
	if err != nil {
		t.Fatalf("expected HDD file to resolve, got err: %v", err)
	}
	if inCache || sz != int64(len("VALID_JPEG_DATA")) || gotPath == "" {
		t.Fatalf("unexpected resolve result: path=%q inCache=%v sz=%d", gotPath, inCache, sz)
	}

	relMissing := "ef/01/22222222-2222-2222-2222-222222222222.jpg"
	if _, _, _, err := svc.resolveReadableOriginalForZIP(relMissing); err == nil {
		t.Fatalf("expected missing file to return error in pre-flight check")
	}

	manifest := buildMissingFilesManifest([]string{"AB12CD34", "EF56GH78"})
	if !strings.Contains(manifest, "AB12CD34") || !strings.Contains(manifest, "EF56GH78") || !strings.Contains(manifest, "2") {
		t.Fatalf("expected manifest to list missing codes and count, got:\n%s", manifest)
	}
}
