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

type NSFWStatus string

const (
	NSFWPending      NSFWStatus = "pending"
	NSFWSafe         NSFWStatus = "safe"
	NSFWWarning      NSFWStatus = "warning"
	NSFWFlagged      NSFWStatus = "nsfw"
	NSFWManualReview NSFWStatus = "manual_review"
)

type SubmissionStatus string

const (
	SubmissionPending  SubmissionStatus = "pending"
	SubmissionApproved SubmissionStatus = "approved"
	SubmissionRejected SubmissionStatus = "rejected"
)

type ExternalUploadLink struct {
	ID                uuid.UUID  `json:"id"`
	Slug              string     `json:"slug"`
	IsRandomToken     bool       `json:"is_random_token"`
	Title             string     `json:"title"`
	Description       string     `json:"description"`
	CreatedBy         uuid.UUID  `json:"created_by"`
	CreatedByName     string     `json:"created_by_name,omitempty"`
	RequireLogin      bool       `json:"require_login"`
	MaxPhotos         *int       `json:"max_photos,omitempty"`
	MaxPerUploader    *int       `json:"max_per_uploader,omitempty"`
	UploadedCount     int        `json:"uploaded_count"`
	PendingCount      int        `json:"pending_count"`
	ApprovedCount     int        `json:"approved_count"`
	RejectedCount     int        `json:"rejected_count"`
	FlaggedCount      int        `json:"flagged_count"`
	StartsAt          *time.Time `json:"starts_at,omitempty"`
	ExpiresAt         *time.Time `json:"expires_at,omitempty"`
	DefaultEventID    *uuid.UUID `json:"default_event_id,omitempty"`
	DefaultEventTitle string     `json:"default_event_title,omitempty"`
	DefaultAlbumID    *uuid.UUID `json:"default_album_id,omitempty"`
	DefaultAlbumTitle string     `json:"default_album_title,omitempty"`
	AINSFWMode        string     `json:"ai_nsfw_mode"`
	IsActive          bool       `json:"is_active"`
	ShareURL          string     `json:"share_url"`
	CreatedAt         time.Time  `json:"created_at"`
	UpdatedAt         time.Time  `json:"updated_at"`
}

// PublicUploadLinkInfo exposes strictly non-sensitive metadata for external contributors on /submit/[slug].
type PublicUploadLinkInfo struct {
	Slug                string     `json:"slug"`
	Title               string     `json:"title"`
	Description         string     `json:"description"`
	RequireLogin        bool       `json:"require_login"`
	MaxPhotos           *int       `json:"max_photos,omitempty"`
	MaxPerUploader      *int       `json:"max_per_uploader,omitempty"`
	UploadedCount       int        `json:"uploaded_count"`
	RemainingPhotos     *int       `json:"remaining_photos,omitempty"`
	UserUploadedCount   int        `json:"user_uploaded_count"`
	UserRemainingPhotos *int       `json:"user_remaining_photos,omitempty"`
	StartsAt            *time.Time `json:"starts_at,omitempty"`
	ExpiresAt           *time.Time `json:"expires_at,omitempty"`
	IsActive            bool       `json:"is_active"`
	CanUpload           bool       `json:"can_upload"`
	ClosedReason        string     `json:"closed_reason,omitempty"`
	UploadMaxFileBytes  int64      `json:"upload_max_file_bytes"`
	AINSFWMode          string     `json:"ai_nsfw_mode"`
	LoggedIn            bool       `json:"logged_in"`
	LoggedInName        string     `json:"logged_in_name,omitempty"`
	LoggedInInstagram   string     `json:"logged_in_instagram,omitempty"`
}

type ExternalSubmission struct {
	ID                   uuid.UUID        `json:"id"`
	LinkID               uuid.UUID        `json:"link_id"`
	LinkSlug             string           `json:"link_slug,omitempty"`
	LinkTitle            string           `json:"link_title,omitempty"`
	ContributorUserID    *uuid.UUID       `json:"contributor_user_id,omitempty"`
	ContributorEmail     string           `json:"contributor_email,omitempty"`
	ContributorName      string           `json:"contributor_name"`
	ContributorInstagram string           `json:"contributor_instagram,omitempty"`
	ShowCreditPublic     bool             `json:"show_credit_public"`
	Note                 string           `json:"note,omitempty"`
	OriginalFilename     string           `json:"original_filename"`
	StagingRelPath       string           `json:"-"`
	ThumbRelPath         string           `json:"-"`
	MimeType             string           `json:"mime_type"`
	FileSize             int64            `json:"file_size"`
	FileHash             []byte           `json:"-"`
	Width                int              `json:"width"`
	Height               int              `json:"height"`
	NSFWStatus           NSFWStatus       `json:"nsfw_status"`
	NSFWScore            float32          `json:"nsfw_score"`
	NSFWLabels           []string         `json:"nsfw_labels"`
	AISuggestedCategory  string           `json:"ai_suggested_category,omitempty"`
	AITags               []VisionTag      `json:"ai_tags"`
	AISceneSummary       string           `json:"ai_scene_summary,omitempty"`
	Status               SubmissionStatus `json:"status"`
	ReviewedBy           *uuid.UUID       `json:"reviewed_by,omitempty"`
	ReviewedByName       string           `json:"reviewed_by_name,omitempty"`
	ReviewedAt           *time.Time       `json:"reviewed_at,omitempty"`
	RejectReason         string           `json:"reject_reason,omitempty"`
	PromotedPhotoID      *uuid.UUID       `json:"promoted_photo_id,omitempty"`
	PromotedShortCode    string           `json:"promoted_short_code,omitempty"`
	PromotedEventID      *uuid.UUID       `json:"promoted_event_id,omitempty"`
	PromotedAlbumID      *uuid.UUID       `json:"promoted_album_id,omitempty"`
	DefaultEventID       *uuid.UUID       `json:"default_event_id,omitempty"`
	DefaultAlbumID       *uuid.UUID       `json:"default_album_id,omitempty"`
	UploaderFingerprint  string           `json:"-"`
	IPAddress            string           `json:"-"`
	PreviewURL           string           `json:"preview_url"`
	OriginalURL          string           `json:"original_url"`
	CreatedAt            time.Time        `json:"created_at"`
}

type ExternalSubmissionStats struct {
	TotalLinks          int64 `json:"total_links"`
	ActiveLinks         int64 `json:"active_links"`
	PendingCount        int64 `json:"pending_count"`
	FlaggedPendingCount int64 `json:"flagged_pending_count"`
	ApprovedCount       int64 `json:"approved_count"`
	RejectedCount       int64 `json:"rejected_count"`
}
