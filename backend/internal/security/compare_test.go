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

import "testing"

func TestSecureEqualAndContains(t *testing.T) {
	if !SecureEqual("secret-token-123", "secret-token-123") {
		t.Fatal("expected SecureEqual to match identical strings")
	}
	if SecureEqual("secret-token-123", "secret-token-124") {
		t.Fatal("expected SecureEqual to reject differing strings")
	}
	if SecureEqual("short", "much-longer-string") {
		t.Fatal("expected SecureEqual to reject differing lengths")
	}
	if !SecureEqualFold("  10001@SCHOOL.EXAMPLE.EDU ", "10001@school.example.edu") {
		t.Fatal("expected SecureEqualFold to normalize whitespace and case")
	}
	if !HasSecureDomainSuffix("student01@SCHOOL.EXAMPLE.EDU", "school.example.edu") {
		t.Fatal("expected HasSecureDomainSuffix to accept @school.example.edu")
	}
	if HasSecureDomainSuffix("evil@fake-school.example.edu", "school.example.edu") {
		t.Fatal("expected HasSecureDomainSuffix to reject lookalike domain")
	}
	admins := []string{"contact@example.org", "choke16614@gmail.com", "10001@school.example.edu"}
	if !SecureContainsFold(admins, "CHOKE16614@gmail.com") {
		t.Fatal("expected SecureContainsFold to find allowlisted admin")
	}
	if SecureContainsFold(admins, "attacker@gmail.com") {
		t.Fatal("expected SecureContainsFold to reject unlisted email")
	}
}

func TestSafeJoinPreventsTraversal(t *testing.T) {
	if _, err := SafeJoin("/srv/scphoto/media", "../etc/passwd"); err == nil {
		t.Fatal("expected SafeJoin to reject directory traversal")
	}
	if err := ValidateShardedRelPath("a1/b2/a1b2c3d4-1234-5678-90ab-cdef12345678.webp"); err != nil {
		t.Fatalf("expected valid sharded path, got %v", err)
	}
	if err := ValidateShardedRelPath("../../secret.webp"); err == nil {
		t.Fatal("expected invalid sharded path to fail")
	}
}
