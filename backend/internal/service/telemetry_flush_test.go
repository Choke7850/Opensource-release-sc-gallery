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
	"testing"
	"time"

	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
)

func TestMergeHourlyDelta_RetainsAllCountersAndPeaksOnTransientError(t *testing.T) {
	h1 := time.Date(2026, 12, 20, 14, 0, 0, 0, time.UTC)
	h2 := time.Date(2026, 12, 20, 15, 0, 0, 0, time.UTC)

	current := repository.HourlyStatDelta{
		BucketHour:          h2,
		RequestsDelta:       40,
		PageViewsDelta:      12,
		SingleDownloads:     3,
		ZIPDownloads:        1,
		ZIPPhotosDownloaded: 10,
		DownloadBytes:       5_000_000,
		UniqueVisitorsCount: 15,
		PeakActiveVisitors:  8,
		PeakInFlight:        4,
		LatencySumMs:        420.5,
		LatencyCount:        40,
		P95LatencyMs:        45.0,
		Errors5xxDelta:      0,
	}

	failed := repository.HourlyStatDelta{
		BucketHour:          h1,
		RequestsDelta:       100,
		PageViewsDelta:      35,
		SingleDownloads:     7,
		ZIPDownloads:        2,
		ZIPPhotosDownloaded: 25,
		DownloadBytes:       12_500_000,
		UniqueVisitorsCount: 22,
		PeakActiveVisitors:  19,
		PeakInFlight:        9,
		LatencySumMs:        1200.0,
		LatencyCount:        100,
		P95LatencyMs:        88.5,
		Errors5xxDelta:      1,
	}

	MergeHourlyDelta(&current, failed)

	if !current.BucketHour.Equal(h1) {
		t.Fatalf("expected earliest bucket hour %v, got %v", h1, current.BucketHour)
	}
	if current.RequestsDelta != 140 {
		t.Fatalf("expected RequestsDelta=140, got %d", current.RequestsDelta)
	}
	if current.PageViewsDelta != 47 || current.SingleDownloads != 10 || current.ZIPDownloads != 3 || current.ZIPPhotosDownloaded != 35 {
		t.Fatalf("download/pageview sums did not merge accurately: %+v", current)
	}
	if current.DownloadBytes != 17_500_000 {
		t.Fatalf("expected DownloadBytes=17500000, got %d", current.DownloadBytes)
	}
	if current.UniqueVisitorsCount != 22 || current.PeakActiveVisitors != 19 || current.PeakInFlight != 9 || current.P95LatencyMs != 88.5 {
		t.Fatalf("peak/max metrics were not preserved: %+v", current)
	}
	if current.Errors5xxDelta != 1 || current.LatencyCount != 140 {
		t.Fatalf("error/latency counts did not merge: 5xx=%d latencyCount=%d", current.Errors5xxDelta, current.LatencyCount)
	}
}

func TestRetainFailedLogBatch_PreservesOrderAndCapsMemory(t *testing.T) {
	failed := []domain.SystemActivityLog{
		{Action: "act_1"},
		{Action: "act_2"},
	}
	newer := []domain.SystemActivityLog{
		{Action: "act_3"},
		{Action: "act_4"},
	}

	merged := RetainFailedLogBatch(failed, newer, 10)
	if len(merged) != 4 {
		t.Fatalf("expected 4 retained entries, got %d", len(merged))
	}
	if merged[0].Action != "act_1" || merged[3].Action != "act_4" {
		t.Fatalf("expected chronological order act_1..act_4, got %+v", merged)
	}

	// Verify strict memory cap keeps the newest entries when DB stays down
	capped := RetainFailedLogBatch(failed, newer, 3)
	if len(capped) != 3 {
		t.Fatalf("expected cap=3, got %d", len(capped))
	}
	if capped[0].Action != "act_2" || capped[2].Action != "act_4" {
		t.Fatalf("expected newest 3 entries (act_2..act_4), got %+v", capped)
	}
}
