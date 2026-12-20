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

import (
	"time"

	"github.com/google/uuid"
)

type VisionTag struct {
	Tag      string  `json:"tag"`
	Category string  `json:"category"`
	Score    float32 `json:"score"`
}

type VisionCategoryCount struct {
	Category         string `json:"category"`
	Group            string `json:"group,omitempty"`
	IsAutoDiscovered bool   `json:"is_auto_discovered,omitempty"`
	Count            int64  `json:"count"`
}

type PhotoVisionRecord struct {
	PhotoID           uuid.UUID   `json:"photo_id"`
	ModelVersion      string      `json:"model_version"`
	TaxonomyVersion   string      `json:"taxonomy_version,omitempty"`
	PrimaryCategory   string      `json:"primary_category"`
	CategoryGroup     string      `json:"category_group,omitempty"`
	IsAutoDiscovered  bool        `json:"is_auto_discovered,omitempty"`
	PrimaryConfidence float32     `json:"primary_confidence,omitempty"`
	Tags              []VisionTag `json:"tags"`
	TagsText          string      `json:"tags_text"`
	SceneSummary      string      `json:"scene_summary"`
	DominantTone      string      `json:"dominant_tone"`
	Embedding         []float32   `json:"-"`
	Status            string      `json:"status"`
	ErrorMessage      string      `json:"error_message,omitempty"`
	IndexedAt         time.Time   `json:"indexed_at"`
	UpdatedAt         time.Time   `json:"updated_at"`
}

// PublicVisionStatus exposes ONLY safe public metadata (no internal GPU/model details).
type PublicVisionStatus struct {
	Ready           bool                  `json:"ready"`
	IndexedPhotos   int64                 `json:"indexed_photos"`
	TotalCategories int                   `json:"total_categories"`
	Categories      []VisionCategoryCount `json:"categories"`
}

// AdminVisionOverview exposes detailed AI Vision metrics strictly for Admin Portal.
type AdminVisionOverview struct {
	Available                bool                  `json:"available"`
	Ready                    bool                  `json:"ready"`
	Model                    string                `json:"model"`
	Device                   string                `json:"device"`
	TaxonomyVersion          string                `json:"taxonomy_version"`
	TaxonomySize             int                   `json:"taxonomy_size"`
	CuratedCount             int                   `json:"curated_count"`
	DynamicCount             int                   `json:"dynamic_count"`
	IndexedPhotos            int64                 `json:"indexed_photos"`
	TotalReadyPhotos         int64                 `json:"total_ready_photos"`
	RemainingPhotos          int64                 `json:"remaining_photos"`
	OutdatedPhotos           int64                 `json:"outdated_photos"`
	FailedPhotos             int64                 `json:"failed_photos"`
	ActiveCategoryCount      int                   `json:"active_category_count"`
	AutoDiscoveredCategories int                   `json:"auto_discovered_categories"`
	ReindexRunning           bool                  `json:"reindex_running"`
	ErrorMessage             string                `json:"error_message,omitempty"`
	Categories               []VisionCategoryCount `json:"categories"`
}

type AdminVisionPhotoItem struct {
	PhotoID           uuid.UUID   `json:"photo_id"`
	ShortCode         string      `json:"short_code"`
	ThumbURL          string      `json:"thumb_url"`
	PreviewURL        string      `json:"preview_url"`
	EventTitle        string      `json:"event_title"`
	AlbumTitle        string      `json:"album_title"`
	PrimaryCategory   string      `json:"primary_category"`
	CategoryGroup     string      `json:"category_group,omitempty"`
	IsAutoDiscovered  bool        `json:"is_auto_discovered,omitempty"`
	PrimaryConfidence float32     `json:"primary_confidence,omitempty"`
	TaxonomyVersion   string      `json:"taxonomy_version,omitempty"`
	Tags              []VisionTag `json:"tags"`
	SceneSummary      string      `json:"scene_summary"`
	DominantTone      string      `json:"dominant_tone"`
	Status            string      `json:"status"`
	ErrorMessage      string      `json:"error_message,omitempty"`
	IndexedAt         time.Time   `json:"indexed_at"`
}

type AdminVisionPhotoList struct {
	Items  []AdminVisionPhotoItem `json:"items"`
	Total  int64                  `json:"total"`
	Limit  int                    `json:"limit"`
	Offset int                    `json:"offset"`
}
