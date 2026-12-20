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
	"strings"
	"time"

	"github.com/google/uuid"
)

// Bump policy version to force explicit re-consent under Face-Lock, quota & anti-abuse rules.
const FacePolicyVersion = "2026-12-v2"
const FaceEmbeddingDim = 512

const (
	FaceMaxChangesPer7Days  = 1
	FaceMaxChangesPer30Days = 2
	FaceMaxMismatchStrikes  = 4

	// Council Developer / Testing Mode (exclusively for council@example.org when toggled ON)
	FaceDevMaxChangesPer7Days  = 10
	FaceDevMaxChangesPer30Days = 30

	CouncilFaceAccountEmail  = "council@example.org"
	CoSuperAdminFaceDevEmail = "superadmin@example.org"
)

// IsCouncilFaceAccount returns true strictly for the main Student Council account.
func IsCouncilFaceAccount(email string) bool {
	return strings.EqualFold(strings.TrimSpace(email), CouncilFaceAccountEmail)
}

// CanManageFaceDevMode returns true strictly for the 2 authorized super-admin emails.
func CanManageFaceDevMode(email string) bool {
	clean := strings.ToLower(strings.TrimSpace(email))
	return clean == CouncilFaceAccountEmail || clean == CoSuperAdminFaceDevEmail
}

type FaceAngleEmbedding struct {
	Angle     string    `json:"angle"`
	DetScore  float32   `json:"det_score"`
	Embedding []float32 `json:"embedding"`
}

type NamedFaceProfile struct {
	ID          uuid.UUID `json:"id"`
	Label       string    `json:"label"`
	AnglesCount int       `json:"angles_count"`
	DetScore    float32   `json:"det_score"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

type NamedFaceProfileWithVectors struct {
	NamedFaceProfile
	UserID          uuid.UUID
	Embedding       []float32
	AngleEmbeddings []FaceAngleEmbedding
}

type PhotoFaceRecord struct {
	ID        int64     `json:"id"`
	PhotoID   uuid.UUID `json:"photo_id"`
	FaceIndex int16     `json:"face_index"`
	BBoxX     float32   `json:"bbox_x"`
	BBoxY     float32   `json:"bbox_y"`
	BBoxW     float32   `json:"bbox_w"`
	BBoxH     float32   `json:"bbox_h"`
	DetScore  float32   `json:"det_score"`
	Embedding []float32 `json:"-"`
}

type UserFaceConsent struct {
	ID                   int64      `json:"id"`
	UserID               uuid.UUID  `json:"user_id"`
	PolicyVersion        string     `json:"policy_version"`
	AgeConfirmed13Plus   bool       `json:"age_confirmed_13plus"`
	GuardianAcknowledged bool       `json:"guardian_acknowledged"`
	BiometricConsented   bool       `json:"biometric_consented"`
	IPAddress            string     `json:"-"`
	UserAgent            string     `json:"-"`
	AcceptedAt           time.Time  `json:"accepted_at"`
	RevokedAt            *time.Time `json:"revoked_at,omitempty"`
}

type UserFaceSecurity struct {
	UserID              uuid.UUID  `json:"user_id"`
	AnchorEmbedding     []float32  `json:"-"`
	MismatchStrikes     int        `json:"mismatch_strikes"`
	IsPermanentlyBanned bool       `json:"is_permanently_banned"`
	BannedAt            *time.Time `json:"banned_at,omitempty"`
	BanReason           string     `json:"ban_reason,omitempty"`
	LastChangedAt       *time.Time `json:"last_changed_at,omitempty"`
}

type FaceDevModeSetting struct {
	Enabled   bool       `json:"enabled"`
	CanManage bool       `json:"can_manage"`
	UpdatedBy string     `json:"updated_by,omitempty"`
	UpdatedAt *time.Time `json:"updated_at,omitempty"`
}

type FaceServiceStatus struct {
	Available       bool       `json:"available"`
	Provider        string     `json:"provider"`
	Model           string     `json:"model"`
	IndexedPhotos   int64      `json:"indexed_photos"`
	TotalPhotos     int64      `json:"total_photos"`
	TotalFaces      int64      `json:"total_faces"`
	PolicyVersion   string     `json:"policy_version"`
	HasConsent      bool       `json:"has_consent"`
	NeedsReconsent  bool       `json:"needs_reconsent"`
	ConsentAccepted *time.Time `json:"consent_accepted_at,omitempty"`
	HasSavedProfile bool       `json:"has_saved_profile"`
	SavedAngles     int        `json:"saved_angles_count"`
	ProfileUpdated  *time.Time `json:"profile_updated_at,omitempty"`

	// Anti-Stalking Face-Lock & Quota Status
	IsBanned        bool       `json:"is_banned"`
	BanReason       string     `json:"ban_reason,omitempty"`
	MismatchStrikes int        `json:"mismatch_strikes"`
	MaxStrikes      int        `json:"max_strikes"`
	ChangesLast7d   int        `json:"changes_last_7d"`
	MaxChanges7d    int        `json:"max_changes_7d"`
	ChangesLast30d  int        `json:"changes_last_30d"`
	MaxChanges30d   int        `json:"max_changes_30d"`
	NextChangeAt    *time.Time `json:"next_change_at,omitempty"`

	// Developer / Council Test Mode (council@example.org only)
	IsCouncilAccount bool               `json:"is_council_account"`
	DevModeEnabled   bool               `json:"dev_mode_enabled"`
	DevModeActive    bool               `json:"dev_mode_active"`
	FaceLockBypassed bool               `json:"face_lock_bypassed"`
	NamedProfiles    []NamedFaceProfile `json:"named_profiles,omitempty"`
}

type FaceSearchMatch struct {
	Photo         PhotoCard `json:"photo"`
	Similarity    float32   `json:"similarity"`
	ConfidencePct int       `json:"confidence_pct"`
	BBoxX         float32   `json:"bbox_x"`
	BBoxY         float32   `json:"bbox_y"`
	BBoxW         float32   `json:"bbox_w"`
	BBoxH         float32   `json:"bbox_h"`
}

type FaceSearchResponse struct {
	Matches       []FaceSearchMatch `json:"matches"`
	TotalMatches  int               `json:"total_matches"`
	IndexedPhotos int64             `json:"indexed_photos"`
	TotalPhotos   int64             `json:"total_photos"`
	ProfileSaved  bool              `json:"profile_saved"`
	AnglesUsed    int               `json:"angles_used"`
	ProfileID     string            `json:"profile_id,omitempty"`
	ProfileLabel  string            `json:"profile_label,omitempty"`
	SearchMs      int64             `json:"search_ms"`
}
