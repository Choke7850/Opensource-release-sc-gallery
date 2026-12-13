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

type ZIPUploadStatus string

const (
	ZIPStatusUploading  ZIPUploadStatus = "uploading"
	ZIPStatusAssembling ZIPUploadStatus = "assembling"
	ZIPStatusExtracting ZIPUploadStatus = "extracting"
	ZIPStatusCompleted  ZIPUploadStatus = "completed"
	ZIPStatusFailed     ZIPUploadStatus = "failed"
	ZIPStatusCancelled  ZIPUploadStatus = "cancelled"
)

type ZIPUploadSession struct {
	ID              uuid.UUID       `json:"id"`
	UserID          uuid.UUID       `json:"user_id"`
	EventID         uuid.UUID       `json:"event_id"`
	AlbumID         uuid.UUID       `json:"album_id"`
	PhotographerID  uuid.UUID       `json:"photographer_id"`
	Filename        string          `json:"filename"`
	FileFingerprint string          `json:"file_fingerprint"`
	TotalSize       int64           `json:"total_size"`
	ChunkSize       int             `json:"chunk_size"`
	TotalChunks     int             `json:"total_chunks"`
	UploadedChunks  []int           `json:"uploaded_chunks"`
	UploadedBytes   int64           `json:"uploaded_bytes"`
	Status          ZIPUploadStatus `json:"status"`
	ExtractedTotal  int             `json:"extracted_total"`
	EnqueuedCount   int             `json:"enqueued_count"`
	SkippedCount    int             `json:"skipped_count"`
	FailedCount     int             `json:"failed_count"`
	ErrorMessage    string          `json:"error_message"`
	CreatedAt       time.Time       `json:"created_at"`
	UpdatedAt       time.Time       `json:"updated_at"`
	CompletedAt     *time.Time      `json:"completed_at,omitempty"`
}
