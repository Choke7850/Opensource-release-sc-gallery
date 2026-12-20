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
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

type UserRole string

const (
	RoleStudent      UserRole = "student"
	RolePhotographer UserRole = "photographer"
	RoleAdmin        UserRole = "admin"
	RoleSuperAdmin   UserRole = "super_admin"
)

func (r UserRole) Rank() int {
	switch r {
	case RoleSuperAdmin:
		return 4
	case RoleAdmin:
		return 3
	case RolePhotographer:
		return 2
	case RoleStudent:
		return 1
	default:
		return 0
	}
}

func (r UserRole) Valid() bool {
	return r.Rank() > 0
}

type PhotoStatus string

const (
	PhotoPending PhotoStatus = "pending"
	PhotoReady   PhotoStatus = "ready"
	PhotoFailed  PhotoStatus = "failed"
)

type PhotoVisibility string

const (
	VisibilityPublic  PhotoVisibility = "public"
	VisibilityHidden  PhotoVisibility = "hidden"
	VisibilityDeleted PhotoVisibility = "deleted"
)

type JobStatus string

const (
	JobQueued     JobStatus = "queued"
	JobProcessing JobStatus = "processing"
	JobDone       JobStatus = "done"
	JobFailed     JobStatus = "failed"
)

type TakedownStatus string

const (
	TakedownOpen     TakedownStatus = "open"
	TakedownApproved TakedownStatus = "approved"
	TakedownRejected TakedownStatus = "rejected"
)

type AnnouncementLevel string

const (
	LevelInfo    AnnouncementLevel = "info"
	LevelWarning AnnouncementLevel = "warning"
	LevelUrgent  AnnouncementLevel = "urgent"
)

type SortOrder string

const (
	SortNewestTaken      SortOrder = "newest_taken"
	SortOldestTaken      SortOrder = "oldest_taken"
	SortRecentlyUploaded SortOrder = "recently_uploaded"
	SortMostDownloaded   SortOrder = "most_downloaded"
	SortMostLiked        SortOrder = "most_liked"
	SortTrending         SortOrder = "trending"
	SortForYou           SortOrder = "for_you"
)

type User struct {
	ID                  uuid.UUID  `json:"id"`
	Email               string     `json:"email"`
	GoogleSub           *string    `json:"-"`
	DisplayName         string     `json:"display_name"`
	AvatarURL           string     `json:"avatar_url"`
	Role                UserRole   `json:"role"`
	AllowExternalDomain bool       `json:"allow_external_domain"`
	IsActive            bool       `json:"is_active"`
	StudentID           string     `json:"student_id,omitempty"`
	Nickname            string     `json:"nickname,omitempty"`
	ClassRoom           string     `json:"class_room,omitempty"`
	StudyPlan           string     `json:"study_plan,omitempty"`
	Department          string     `json:"department,omitempty"`
	Position            string     `json:"position,omitempty"`
	InstagramHandle     string     `json:"instagram_handle,omitempty"`
	Bio                 string     `json:"bio,omitempty"`
	IsPhotographer      bool       `json:"is_photographer"`
	IsLockedRootAdmin   bool       `json:"is_locked_root_admin,omitempty"`
	IsMonitorAccount    bool       `json:"is_monitor_account,omitempty"`
	MonitorModeActive   bool       `json:"monitor_mode_active,omitempty"`
	LastLoginAt         *time.Time `json:"last_login_at,omitempty"`
	CreatedAt           time.Time  `json:"created_at"`
	UpdatedAt           time.Time  `json:"updated_at"`
}

type SchoolStudent struct {
	StudentID    string `json:"student_id"`
	RawStudentID string `json:"raw_student_id"`
	FullName     string `json:"full_name"`
	ClassRoom    string `json:"class_room"`
	StudyPlan    string `json:"study_plan"`
	SeatNo       string `json:"seat_no"`
}

type Session struct {
	ID             uuid.UUID
	UserID         uuid.UUID
	TokenHash      []byte
	CSRFSecretHash []byte
	IPAddress      string
	UserAgent      string
	ExpiresAt      time.Time
	RevokedAt      *time.Time
	CreatedAt      time.Time
}

type EventSummary struct {
	ID           uuid.UUID  `json:"id"`
	Slug         string     `json:"slug"`
	Title        string     `json:"title"`
	Description  string     `json:"description"`
	EventDate    string     `json:"event_date"`
	CoverPhotoID *uuid.UUID `json:"cover_photo_id,omitempty"`
	CoverThumb   string     `json:"cover_thumb_url,omitempty"`
	CoverBlur    string     `json:"cover_blurhash,omitempty"`
	Priority     int        `json:"priority"`
	IsPublished  bool       `json:"is_published"`
	PhotoCount     int64      `json:"photo_count"`
	TotalLikes     int64      `json:"total_likes"`
	TotalDownloads int64      `json:"total_downloads"`
	TotalViews     int64      `json:"total_views"`
	AlertCount     int64      `json:"alert_count"`
	CreatedAt      time.Time  `json:"created_at"`
}

type AlbumSummary struct {
	ID          uuid.UUID `json:"id"`
	EventID     uuid.UUID `json:"event_id"`
	Slug        string    `json:"slug"`
	Title       string    `json:"title"`
	Description string    `json:"description"`
	SortOrder   int       `json:"sort_order"`
	Priority    int       `json:"priority"`
	IsPublished bool      `json:"is_published"`
	PhotoCount  int64     `json:"photo_count"`
}

type EventDetail struct {
	EventSummary
	Albums []AlbumSummary `json:"albums"`
}

type RefBrief struct {
	ID    uuid.UUID `json:"id"`
	Slug  string    `json:"slug,omitempty"`
	Title string    `json:"title,omitempty"`
}

type PhotographerBrief struct {
	ID              uuid.UUID `json:"id"`
	DisplayName     string    `json:"display_name"`
	Nickname        string    `json:"nickname,omitempty"`
	Department      string    `json:"department,omitempty"`
	InstagramHandle string    `json:"instagram_handle,omitempty"`
	AvatarURL       string    `json:"avatar_url,omitempty"`
	PhotoCount      int64     `json:"photo_count,omitempty"`
}

type PhotoCard struct {
	ID               uuid.UUID         `json:"id"`
	ShortCode        string            `json:"short_code"`
	Event            RefBrief          `json:"event"`
	Album            RefBrief          `json:"album"`
	Photographer     PhotographerBrief `json:"photographer"`
	ThumbURL         string            `json:"thumb_url"`
	PreviewURL       string            `json:"preview_url"`
	DownloadURL      string            `json:"download_url"`
	BlurHash         string            `json:"blurhash"`
	Width            int               `json:"width"`
	Height           int               `json:"height"`
	Orientation      string            `json:"orientation"`
	FileSize         int64             `json:"file_size"`
	CameraModel      string            `json:"camera_model"`
	LensModel        string            `json:"lens_model"`
	TakenAt          time.Time         `json:"taken_at"`
	DownloadCount    int64             `json:"download_count"`
	LikeCount        int64             `json:"like_count"`
	FavoriteCount    int64             `json:"favorite_count"`
	UploadedAt       time.Time         `json:"uploaded_at"`
	ProcessingStatus     PhotoStatus       `json:"processing_status,omitempty"`
	Visibility           PhotoVisibility   `json:"visibility,omitempty"`
	UploadedBy           *uuid.UUID        `json:"uploaded_by,omitempty"`
	IsExternalSubmission bool              `json:"is_external_submission,omitempty"`
}

type PhotoRecord struct {
	ID               uuid.UUID
	ShortCode        string
	EventID          uuid.UUID
	EventSlug        string
	EventTitle       string
	EventIsPublished bool
	AlbumID          uuid.UUID
	AlbumSlug        string
	AlbumTitle       string
	AlbumIsPublished bool
	PhotographerID   uuid.UUID
	PhotographerName string
	PhotographerNick string
	PhotographerDept string
	PhotographerIG   string
	UploadedBy       uuid.UUID
	OriginalFilename string
	MimeType         string
	OriginalPath     string
	PreviewPath      string
	ThumbPath        string
	BlurHash         string
	Width            int
	Height           int
	Orientation      string
	FileSize         int64
	CameraModel      string
	LensModel        string
	TakenAt          time.Time
	ProcessingStatus PhotoStatus
	Visibility       PhotoVisibility
	DownloadCount           int64
	LikeCount               int64
	FavoriteCount           int64
	UploadedAt              time.Time
	IsExternalSubmission    bool
	ExternalCreditName      string
	ExternalCreditInstagram string
}

type PhotoFilter struct {
	EventSlug       string
	AlbumSlugs      []string
	PhotographerIDs []uuid.UUID
	Date            string
	DateFrom        string
	DateTo          string
	TimeFrom        string
	TimeTo          string
	Orientation      string
	Query            string
	AICategory       string
	SemanticPhotoIDs []uuid.UUID
	Sort             SortOrder
	Limit           int
	Cursor          *Cursor
	IncludeHidden   bool
	UploadedByID    *uuid.UUID
	UploadedFrom    *time.Time
	UploadedTo      *time.Time
	StatusFilter    string
	ViewerUserID    *uuid.UUID
	AffinityEvents  []string
}

type DateFacet struct {
	Date  string `json:"date"`
	Count int64  `json:"count"`
}

type HourBucket struct {
	Hour  int   `json:"hour"`
	Count int64 `json:"count"`
}

type OrientationFacets struct {
	Landscape int64 `json:"landscape"`
	Portrait  int64 `json:"portrait"`
	Square    int64 `json:"square"`
}

type PhotoFacets struct {
	TotalMatching int64               `json:"total_matching"`
	Dates         []DateFacet         `json:"dates"`
	HourlyHist    []HourBucket        `json:"hourly_histogram"`
	Albums        []AlbumSummary      `json:"albums"`
	Photographers []PhotographerBrief `json:"photographers"`
	Orientations  OrientationFacets   `json:"orientations"`
}

type ImageJob struct {
	ID          int64      `json:"id"`
	PhotoID     uuid.UUID  `json:"photo_id"`
	ShortCode   string     `json:"short_code,omitempty"`
	StagingPath string     `json:"staging_path,omitempty"`
	Status      JobStatus  `json:"status"`
	Attempts    int        `json:"attempts"`
	MaxAttempts int        `json:"max_attempts"`
	LastError   string     `json:"last_error"`
	LockedBy    string     `json:"locked_by,omitempty"`
	LockedAt    *time.Time `json:"locked_at,omitempty"`
	NextRunAt   time.Time  `json:"next_run_at"`
	CreatedAt   time.Time  `json:"created_at"`
	FinishedAt  *time.Time `json:"finished_at,omitempty"`
}

type JobCounts struct {
	Queued     int64 `json:"queued"`
	Processing int64 `json:"processing"`
	Done       int64 `json:"done"`
	Failed     int64 `json:"failed"`
}

type TakedownReport struct {
	ID             uuid.UUID      `json:"id"`
	PhotoID        uuid.UUID      `json:"photo_id"`
	PhotoShortCode string         `json:"photo_short_code"`
	PhotoThumbURL  string         `json:"photo_thumb_url,omitempty"`
	EventTitle     string         `json:"event_title,omitempty"`
	AlbumTitle     string         `json:"album_title,omitempty"`
	ReporterUserID uuid.UUID      `json:"reporter_user_id"`
	ReporterEmail  string         `json:"reporter_email"`
	ReasonCategory string         `json:"reason_category"`
	ReasonDetail   string         `json:"reason_detail"`
	Status         TakedownStatus `json:"status"`
	ReviewedBy     *uuid.UUID     `json:"reviewed_by,omitempty"`
	ReviewerEmail  string         `json:"reviewer_email,omitempty"`
	ReviewNote     string         `json:"review_note"`
	CreatedAt      time.Time      `json:"created_at"`
	ResolvedAt     *time.Time     `json:"resolved_at,omitempty"`
}

type Announcement struct {
	ID        uuid.UUID         `json:"id"`
	Title     string            `json:"title"`
	Content   string            `json:"content"`
	Level     AnnouncementLevel `json:"level"`
	IsPinned  bool              `json:"is_pinned"`
	StartsAt  time.Time         `json:"starts_at"`
	ExpiresAt *time.Time        `json:"expires_at,omitempty"`
	CreatedBy uuid.UUID         `json:"created_by"`
	CreatedAt time.Time         `json:"created_at"`
	UpdatedAt time.Time         `json:"updated_at"`
}

type AuditLog struct {
	ID         int64           `json:"id"`
	ActorID    *uuid.UUID      `json:"actor_id,omitempty"`
	ActorEmail string          `json:"actor_email"`
	Action     string          `json:"action"`
	TargetType string          `json:"target_type"`
	TargetID   string          `json:"target_id"`
	Metadata   json.RawMessage `json:"metadata"`
	IPAddress  string          `json:"ip_address"`
	RequestID  string          `json:"request_id"`
	CreatedAt  time.Time       `json:"created_at"`
}

type DiskUsage struct {
	Path       string `json:"path"`
	TotalBytes uint64 `json:"total_bytes"`
	FreeBytes  uint64 `json:"free_bytes"`
	UsedBytes  uint64 `json:"used_bytes"`
}

type DashboardStats struct {
	TotalPhotos     int64     `json:"total_photos"`
	ReadyPhotos     int64     `json:"ready_photos"`
	PendingPhotos   int64     `json:"pending_photos"`
	HiddenPhotos    int64     `json:"hidden_photos"`
	TotalDownloads  int64     `json:"total_downloads"`
	OpenTakedowns   int64     `json:"open_takedowns"`
	Jobs            JobCounts `json:"jobs"`
	SSDMemberUsage  DiskUsage `json:"ssd_media"`
	HDDOriginalsUse DiskUsage `json:"hdd_originals"`
}

type PhotoAdminDetail struct {
	PhotoCard
	OriginalFilename  string    `json:"original_filename"`
	MimeType          string    `json:"mime_type"`
	FileHashSHA256    string    `json:"file_hash_sha256"`
	OriginalPath      string    `json:"original_path"`
	PreviewPath       string    `json:"preview_path"`
	ThumbPath         string    `json:"thumb_path"`
	PhotographerEmail string    `json:"photographer_email"`
	UploadedByName    string    `json:"uploaded_by_name"`
	UploadedByEmail   string    `json:"uploaded_by_email"`
	TakedownCount     int64     `json:"takedown_count"`
	LatestJob         *ImageJob `json:"latest_job,omitempty"`
}

type Notification struct {
	ID                   uuid.UUID `json:"id"`
	Audience             string    `json:"audience"`
	TargetUserID         *uuid.UUID `json:"target_user_id,omitempty"`
	Kind                 string    `json:"kind"`
	Severity             string    `json:"severity"`
	Title                string    `json:"title"`
	Message              string    `json:"message"`
	ActorName            string    `json:"actor_name,omitempty"`
	PrimaryActionLabel   string    `json:"primary_action_label,omitempty"`
	PrimaryActionURL     string    `json:"primary_action_url,omitempty"`
	SecondaryActionLabel string    `json:"secondary_action_label,omitempty"`
	SecondaryActionURL   string    `json:"secondary_action_url,omitempty"`
	RefType              string    `json:"ref_type,omitempty"`
	RefID                string    `json:"ref_id,omitempty"`
	IsRead               bool      `json:"is_read"`
	CreatedAt            time.Time `json:"created_at"`
}
