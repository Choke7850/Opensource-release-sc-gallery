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
package config

import "testing"

func TestForbiddenPortsRejected(t *testing.T) {
	for _, banned := range []string{"80", "443", "3000", "3001", "5432", "8000", "8080"} {
		t.Setenv("TEST_PORT", banned)
		if _, err := reqPort("TEST_PORT"); err == nil {
			t.Fatalf("expected forbidden port %s to be rejected", banned)
		}
	}
	t.Setenv("TEST_PORT", "16103")
	if p, err := reqPort("TEST_PORT"); err != nil || p != 16103 {
		t.Fatalf("expected custom port 16103 to pass, got p=%d err=%v", p, err)
	}
}
