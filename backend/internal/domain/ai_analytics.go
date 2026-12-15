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

package domain

import "time"

type AIUsageSummary struct {
	TotalUniqueUsers      int64   `json:"total_unique_users"`
	FaceSearchUsers       int64   `json:"face_search_users"`
	VisionSearchUsers     int64   `json:"vision_search_users"`
	TotalFaceConsented    int64   `json:"total_face_consented"`
	TotalFaceProfiles     int64   `json:"total_face_profiles"`
	TotalFaceBanned       int64   `json:"total_face_banned"`
	TotalAISearches       int64   `json:"total_ai_searches"`
	FaceSearches          int64   `json:"face_searches"`
	VisionTextSearches    int64   `json:"vision_text_searches"`
	VisionCategoryFilters int64   `json:"vision_category_filters"`
	FaceAvgLatencyMs      float64 `json:"face_avg_latency_ms"`
	VisionAvgLatencyMs    float64 `json:"vision_avg_latency_ms"`
	PeakHour              int     `json:"peak_hour"`
	PeakHourCount         int64   `json:"peak_hour_count"`
}

type AIUsageTimelinePoint struct {
	Label          string `json:"label"`
	BucketISO      string `json:"bucket_iso"`
	FaceSearches   int64  `json:"face_searches"`
	VisionText     int64  `json:"vision_text"`
	VisionCategory int64  `json:"vision_category"`
	UniqueUsers    int64  `json:"unique_users"`
}

type AIUsageHourBucket struct {
	Hour           int    `json:"hour"`
	Label          string `json:"label"`
	FaceSearches   int64  `json:"face_searches"`
	VisionSearches int64  `json:"vision_searches"`
	Total          int64  `json:"total"`
}

type AIUsageGradeBucket struct {
	Grade          string `json:"grade"`
	UniqueUsers    int64  `json:"unique_users"`
	FaceUsers      int64  `json:"face_users"`
	VisionUsers    int64  `json:"vision_users"`
	ConsentedUsers int64  `json:"consented_users"`
	FaceSearches   int64  `json:"face_searches"`
	VisionSearches int64  `json:"vision_searches"`
	TotalUses      int64  `json:"total_uses"`
}

type AIUsageClassroomBucket struct {
	ClassRoom      string `json:"class_room"`
	Grade          string `json:"grade"`
	UniqueUsers    int64  `json:"unique_users"`
	ConsentedUsers int64  `json:"consented_users"`
	FaceSearches   int64  `json:"face_searches"`
	VisionSearches int64  `json:"vision_searches"`
	TotalUses      int64  `json:"total_uses"`
}

type AIUsageQueryStat struct {
	Query       string `json:"query"`
	Count       int64  `json:"count"`
	UniqueUsers int64  `json:"unique_users"`
}

type AIUsageCategoryStat struct {
	Category    string `json:"category"`
	Count       int64  `json:"count"`
	UniqueUsers int64  `json:"unique_users"`
}

type AIUsageDeviceStat struct {
	Device      string `json:"device"`
	Count       int64  `json:"count"`
	UniqueUsers int64  `json:"unique_users"`
}

type AIUsageAnalytics struct {
	Range           string                   `json:"range"`
	GeneratedAt     time.Time                `json:"generated_at"`
	Summary         AIUsageSummary           `json:"summary"`
	Timeline        []AIUsageTimelinePoint   `json:"timeline"`
	HourlyFrequency []AIUsageHourBucket      `json:"hourly_frequency"`
	ByGrade         []AIUsageGradeBucket     `json:"by_grade"`
	TopClassrooms   []AIUsageClassroomBucket `json:"top_classrooms"`
	TopQueries      []AIUsageQueryStat       `json:"top_queries"`
	TopCategories   []AIUsageCategoryStat    `json:"top_categories"`
	ByDevice        []AIUsageDeviceStat      `json:"by_device"`
}
