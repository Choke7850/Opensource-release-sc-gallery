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

type IssueReportSource string

const (
	IssueSourceManual IssueReportSource = "manual"
	IssueSourceAuto   IssueReportSource = "auto"
)

type IssueReportUrgency string

const (
	IssueUrgencyNormal IssueReportUrgency = "normal"
	IssueUrgencyUrgent IssueReportUrgency = "urgent"
)

type IssueReportStatus string

const (
	IssueStatusOpen          IssueReportStatus = "open"
	IssueStatusInvestigating IssueReportStatus = "investigating"
	IssueStatusResolved      IssueReportStatus = "resolved"
	IssueStatusDismissed     IssueReportStatus = "dismissed"
)

type IssueReportAttachment struct {
	ID        uuid.UUID `json:"id"`
	ReportID  uuid.UUID `json:"report_id"`
	MediaType string    `json:"media_type"` // "image" | "video"
	Filename  string    `json:"filename"`
	MimeType  string    `json:"mime_type"`
	SizeBytes int64     `json:"size_bytes"`
	RelPath   string    `json:"-"`
	MediaURL  string    `json:"media_url"`
	CreatedAt time.Time `json:"created_at"`
}

type IssueReport struct {
	ID               uuid.UUID               `json:"id"`
	TicketCode       string                  `json:"ticket_code"`
	TrackingToken    string                  `json:"tracking_token,omitempty"`
	Source           IssueReportSource       `json:"source"`
	Urgency          IssueReportUrgency      `json:"urgency"`
	Category         string                  `json:"category"`
	Title            string                  `json:"title"`
	Description      string                  `json:"description"`
	TechnicalDetails string                  `json:"technical_details,omitempty"`
	AttachmentNote   string                  `json:"attachment_note"`
	PageURL          string                  `json:"page_url"`
	ErrorFingerprint string                  `json:"error_fingerprint,omitempty"`
	ErrorStack       string                  `json:"error_stack,omitempty"`
	Status           IssueReportStatus       `json:"status"`
	ReporterUserID   *uuid.UUID              `json:"reporter_user_id,omitempty"`
	ReporterName     string                  `json:"reporter_name"`
	ReporterEmail    string                  `json:"reporter_email,omitempty"`
	ReporterIP       string                  `json:"reporter_ip,omitempty"`
	UserAgent        string                  `json:"user_agent,omitempty"`
	AdminNote        string                  `json:"admin_note"`
	ResolvedBy       *uuid.UUID              `json:"resolved_by,omitempty"`
	ResolvedAt       *time.Time              `json:"resolved_at,omitempty"`
	OccurrenceCount  int                     `json:"occurrence_count"`
	LastOccurredAt   time.Time               `json:"last_occurred_at"`
	CreatedAt        time.Time               `json:"created_at"`
	UpdatedAt        time.Time               `json:"updated_at"`
	Attachments      []IssueReportAttachment `json:"attachments"`
}

// IssueReportTrackingView is the PII-free public status view returned by POST /api/v1/reports/track.
type IssueReportTrackingView struct {
	TicketCode      string             `json:"ticket_code"`
	Urgency         IssueReportUrgency `json:"urgency"`
	Category        string             `json:"category"`
	Title           string             `json:"title"`
	Status          IssueReportStatus  `json:"status"`
	AdminNote       string             `json:"admin_note"`
	AttachmentCount int                `json:"attachment_count"`
	ResolvedAt      *time.Time         `json:"resolved_at,omitempty"`
	CreatedAt       time.Time          `json:"created_at"`
	UpdatedAt       time.Time          `json:"updated_at"`
}

// ReportVideoSession persists chunked report video upload metadata in PostgreSQL across restarts and instances.
type ReportVideoSession struct {
	ID             uuid.UUID
	UserID         uuid.UUID
	OriginalName   string
	TotalSize      int64
	TotalChunks    int
	ChunkSize      int
	DurationSec    float64
	UploadedChunks []int
	Completed      bool
	FinalAbsPath   string
	DetectedMime   string
	DetectedExt    string
	CreatedAt      time.Time
	UpdatedAt      time.Time
}

type IssueReportSummaryStats struct {
	Total         int `json:"total"`
	Open          int `json:"open"`
	Investigating int `json:"investigating"`
	Resolved      int `json:"resolved"`
	UrgentOpen    int `json:"urgent_open"`
	AutoDetected  int `json:"auto_detected"`
}

type IssueReportAdminList struct {
	Stats   IssueReportSummaryStats `json:"stats"`
	Reports []IssueReport           `json:"reports"`
}
