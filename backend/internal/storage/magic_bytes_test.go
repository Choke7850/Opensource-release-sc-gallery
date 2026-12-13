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

import "testing"

func TestDetectImageMagic(t *testing.T) {
	if det, err := DetectImageMagic([]byte{0xFF, 0xD8, 0xFF, 0xE0, 0, 0, 0, 0, 0, 0, 0, 0}); err != nil || det.Ext != "jpg" {
		t.Fatalf("expected jpeg detection, got det=%+v err=%v", det, err)
	}
	if det, err := DetectImageMagic([]byte{0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0}); err != nil || det.Ext != "png" {
		t.Fatalf("expected png detection, got det=%+v err=%v", det, err)
	}
	if det, err := DetectImageMagic([]byte{0x00, 0x00, 0x00, 0x18, 'f', 't', 'y', 'p', 'h', 'e', 'i', 'c'}); err != nil || det.Ext != "heic" {
		t.Fatalf("expected heic detection, got det=%+v err=%v", det, err)
	}
	if _, err := DetectImageMagic([]byte("<script>alert(1)</script>")); err == nil {
		t.Fatal("expected script payload to be rejected")
	}
}
