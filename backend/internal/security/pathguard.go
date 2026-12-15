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

package security

import (
	"crypto/rand"
	"fmt"
	"math/big"
	"path/filepath"
	"regexp"
	"strings"
)

const shortCodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
const randomLinkAlphabet = "abcdefghjkmnpqrstuvwxyz23456789"

var shardedRelPathPattern = regexp.MustCompile(`^[a-f0-9]{2}/[a-f0-9]{2}/[a-f0-9-]{36}\.(webp|jpg|jpeg|png|heic)$`)

// GenerateShortCode creates a human-friendly non-enumerable photo code like IMG-7K4M9P.
func GenerateShortCode() (string, error) {
	const length = 6
	maxVal := big.NewInt(int64(len(shortCodeAlphabet)))
	var b strings.Builder
	b.Grow(4 + length)
	b.WriteString("IMG-")
	for i := 0; i < length; i++ {
		n, err := rand.Int(rand.Reader, maxVal)
		if err != nil {
			return "", fmt.Errorf("generate short code: %w", err)
		}
		b.WriteByte(shortCodeAlphabet[n.Int64()])
	}
	return b.String(), nil
}

// GenerateRandomLinkToken creates a cryptographically secure lowercase alphanumeric link token (default 16 chars).
func GenerateRandomLinkToken(length int) (string, error) {
	if length < 16 {
		length = 16
	}
	maxVal := big.NewInt(int64(len(randomLinkAlphabet)))
	var b strings.Builder
	b.Grow(length)
	for i := 0; i < length; i++ {
		n, err := rand.Int(rand.Reader, maxVal)
		if err != nil {
			return "", fmt.Errorf("generate random link slug: %w", err)
		}
		b.WriteByte(randomLinkAlphabet[n.Int64()])
	}
	return b.String(), nil
}

// SafeJoin ensures relPath stays strictly inside rootDir without path traversal.
func SafeJoin(rootDir, relPath string) (string, error) {
	trimmed := strings.TrimSpace(relPath)
	if trimmed == "" {
		return "", fmt.Errorf("empty relative path")
	}
	cleanRoot := filepath.Clean(rootDir)
	cleanRel := filepath.Clean(strings.TrimPrefix(trimmed, "/"))
	if cleanRel == "" || cleanRel == "." || strings.HasPrefix(cleanRel, "..") || filepath.IsAbs(cleanRel) {
		return "", fmt.Errorf("invalid relative path")
	}
	joined := filepath.Join(cleanRoot, cleanRel)
	relCheck, err := filepath.Rel(cleanRoot, joined)
	if err != nil || relCheck == "." || strings.HasPrefix(relCheck, "..") {
		return "", fmt.Errorf("path escapes root directory")
	}
	return joined, nil
}

// ValidateShardedRelPath verifies a DB-stored sharded media path matches <h1:2>/<h2:2>/<uuid>.<ext>.
func ValidateShardedRelPath(relPath string) error {
	norm := strings.ToLower(strings.TrimSpace(relPath))
	if !shardedRelPathPattern.MatchString(norm) {
		return fmt.Errorf("invalid sharded media path format")
	}
	return nil
}
