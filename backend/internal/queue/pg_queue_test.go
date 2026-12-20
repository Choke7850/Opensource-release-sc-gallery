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
package queue

import (
	"errors"
	"fmt"
	"io"
	"log/slog"
	"testing"
	"time"

	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

func TestRunner_DefaultConcurrencyAndInitialization(t *testing.T) {
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	r := NewRunner(0, 10*time.Minute, nil, nil, logger)
	if r.concurrency != 2 {
		t.Fatalf("expected default concurrency 2 when <=0 passed, got %d", r.concurrency)
	}
	if r.activeLimit.Load() != 2 {
		t.Fatalf("expected activeLimit=2, got %d", r.activeLimit.Load())
	}

	r4 := NewRunner(4, 5*time.Minute, nil, nil, logger)
	if r4.concurrency != 4 || r4.activeLimit.Load() != 4 {
		t.Fatalf("expected concurrency=4 activeLimit=4, got %d / %d", r4.concurrency, r4.activeLimit.Load())
	}
}

func TestJobLeaseLostSentinelMatching(t *testing.T) {
	wrapped := fmt.Errorf("commit failed: %w", domain.ErrJobLeaseLost)
	if !errors.Is(wrapped, domain.ErrJobLeaseLost) {
		t.Fatalf("expected wrapped ErrJobLeaseLost to match via errors.Is")
	}
}
