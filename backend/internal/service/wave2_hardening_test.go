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
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/security"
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
