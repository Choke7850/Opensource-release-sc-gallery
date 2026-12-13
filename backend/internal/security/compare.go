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
	"crypto/sha256"
	"crypto/subtle"
	"strings"
)

// SecureEqual compares two strings in constant time without leaking length
// by normalizing both inputs through SHA-256 before ConstantTimeCompare.
func SecureEqual(a, b string) bool {
	ha := sha256.Sum256([]byte(a))
	hb := sha256.Sum256([]byte(b))
	return subtle.ConstantTimeCompare(ha[:], hb[:]) > 0
}

// SecureEqualFold trims and lowercases both inputs before constant-time comparison.
// Used for email allowlists, allowed school domains, and Host header verification.
func SecureEqualFold(a, b string) bool {
	na := strings.ToLower(strings.TrimSpace(a))
	nb := strings.ToLower(strings.TrimSpace(b))
	return SecureEqual(na, nb)
}

// SecureEqualBytes compares two byte slices in constant time without length leakage.
func SecureEqualBytes(a, b []byte) bool {
	ha := sha256.Sum256(a)
	hb := sha256.Sum256(b)
	return subtle.ConstantTimeCompare(ha[:], hb[:]) > 0
}

// SecureContainsFold checks whether target exists in list using constant-time
// comparisons across EVERY item (never short-circuiting early).
func SecureContainsFold(list []string, target string) bool {
	nt := strings.ToLower(strings.TrimSpace(target))
	ht := sha256.Sum256([]byte(nt))
	var matched int
	for _, item := range list {
		ni := strings.ToLower(strings.TrimSpace(item))
		hi := sha256.Sum256([]byte(ni))
		matched |= subtle.ConstantTimeCompare(hi[:], ht[:])
	}
	return matched > 0
}

// HasSecureDomainSuffix checks whether email ends with "@<domain>" in constant time.
func HasSecureDomainSuffix(email, domain string) bool {
	ne := strings.ToLower(strings.TrimSpace(email))
	nd := strings.ToLower(strings.TrimSpace(domain))
	atIdx := strings.LastIndexByte(ne, '@')
	if atIdx < 1 || atIdx+1 >= len(ne) {
		return false
	}
	emailDomain := ne[atIdx+1:]
	return SecureEqual(emailDomain, nd)
}
