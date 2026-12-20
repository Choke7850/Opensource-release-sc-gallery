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
package repository

import (
	"context"
	"encoding/binary"
	"encoding/json"
	"errors"
	"math"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

type FaceRepo struct {
	pool *pgxpool.Pool
}

func NewFaceRepo(pool *pgxpool.Pool) *FaceRepo {
	return &FaceRepo{pool: pool}
}

func EncodeEmbedding(vec []float32) []byte {
	buf := make([]byte, len(vec)*4)
	for i, v := range vec {
		binary.LittleEndian.PutUint32(buf[i*4:(i+1)*4], math.Float32bits(v))
	}
	return buf
}

func DecodeEmbedding(raw []byte) []float32 {
	n := len(raw) / 4
	out := make([]float32, n)
	for i := 0; i < n; i++ {
		out[i] = math.Float32frombits(binary.LittleEndian.Uint32(raw[i*4 : (i+1)*4]))
	}
	return out
}

type UnindexedPhoto struct {
	ID         uuid.UUID
	PreviewRel string
}

func (r *FaceRepo) ListUnindexedPhotos(ctx context.Context, limit int) ([]UnindexedPhoto, error) {
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	rows, err := r.pool.Query(ctx, `
		SELECT id, preview_path
		FROM photos
		WHERE processing_status = 'ready'
		  AND visibility = 'public'
		  AND face_indexed_at IS NULL
		  AND preview_path <> ''
		ORDER BY uploaded_at DESC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []UnindexedPhoto
	for rows.Next() {
		var p UnindexedPhoto
		if err := rows.Scan(&p.ID, &p.PreviewRel); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

func (r *FaceRepo) SavePhotoFaces(ctx context.Context, photoID uuid.UUID, faces []domain.PhotoFaceRecord) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `DELETE FROM photo_faces WHERE photo_id = $1`, photoID); err != nil {
		return err
	}
	for _, f := range faces {
		if len(f.Embedding) != domain.FaceEmbeddingDim {
			continue
		}
		_, err := tx.Exec(ctx, `
			INSERT INTO photo_faces (photo_id, face_index, bbox_x, bbox_y, bbox_w, bbox_h, det_score, embedding)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		`, photoID, f.FaceIndex, f.BBoxX, f.BBoxY, f.BBoxW, f.BBoxH, f.DetScore, EncodeEmbedding(f.Embedding))
		if err != nil {
			return err
		}
	}
	if _, err := tx.Exec(ctx, `
		UPDATE photos
		SET face_indexed_at = NOW(), face_count = $2
		WHERE id = $1
	`, photoID, len(faces)); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (r *FaceRepo) LoadAllActiveFaces(ctx context.Context) ([]domain.PhotoFaceRecord, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT pf.id, pf.photo_id, pf.face_index, pf.bbox_x, pf.bbox_y, pf.bbox_w, pf.bbox_h, pf.det_score, pf.embedding
		FROM photo_faces pf
		JOIN photos p ON p.id = pf.photo_id
		JOIN events e ON e.id = p.event_id
		JOIN albums a ON a.id = p.album_id
		WHERE p.processing_status = 'ready'
		  AND p.visibility = 'public'
		  AND e.is_published = TRUE
		  AND a.is_published = TRUE
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []domain.PhotoFaceRecord
	for rows.Next() {
		var rec domain.PhotoFaceRecord
		var raw []byte
		if err := rows.Scan(
			&rec.ID, &rec.PhotoID, &rec.FaceIndex,
			&rec.BBoxX, &rec.BBoxY, &rec.BBoxW, &rec.BBoxH, &rec.DetScore, &raw,
		); err != nil {
			return nil, err
		}
		if len(raw) == domain.FaceEmbeddingDim*4 {
			rec.Embedding = DecodeEmbedding(raw)
			out = append(out, rec)
		}
	}
	return out, rows.Err()
}

func (r *FaceRepo) GetIndexingStats(ctx context.Context) (indexed int64, total int64, totalFaces int64, err error) {
	err = r.pool.QueryRow(ctx, `
		SELECT
			COUNT(*) FILTER (WHERE face_indexed_at IS NOT NULL) AS indexed_photos,
			COUNT(*) AS total_photos,
			COALESCE(SUM(face_count), 0) AS total_faces
		FROM photos
		WHERE processing_status = 'ready' AND visibility = 'public'
	`).Scan(&indexed, &total, &totalFaces)
	return
}

// GetFaceDevMode reads the persistent runtime toggle for Council Developer Face Mode.
func (r *FaceRepo) GetFaceDevMode(ctx context.Context) (bool, string, *time.Time, error) {
	var raw string
	var updatedAt time.Time
	err := r.pool.QueryRow(ctx, `
		SELECT setting_val::text, updated_at
		FROM system_runtime_settings
		WHERE setting_key = 'face_dev_mode_enabled'
	`).Scan(&raw, &updatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, "", nil, nil
	}
	if err != nil {
		return false, "", nil, err
	}
	var parsed struct {
		Enabled   bool   `json:"enabled"`
		UpdatedBy string `json:"updated_by"`
	}
	_ = json.Unmarshal([]byte(raw), &parsed)
	return parsed.Enabled, parsed.UpdatedBy, &updatedAt, nil
}

// SetFaceDevMode persists the Council Developer Face Mode toggle.
func (r *FaceRepo) SetFaceDevMode(ctx context.Context, enabled bool, updatedBy string) (*time.Time, error) {
	val, _ := json.Marshal(map[string]any{
		"enabled":    enabled,
		"updated_by": strings.TrimSpace(updatedBy),
	})
	var updatedAt time.Time
	err := r.pool.QueryRow(ctx, `
		INSERT INTO system_runtime_settings (setting_key, setting_val, updated_at)
		VALUES ('face_dev_mode_enabled', $1::jsonb, NOW())
		ON CONFLICT (setting_key) DO UPDATE SET
			setting_val = EXCLUDED.setting_val,
			updated_at  = NOW()
		RETURNING updated_at
	`, string(val)).Scan(&updatedAt)
	if err != nil {
		return nil, err
	}
	return &updatedAt, nil
}

func (r *FaceRepo) GetActiveConsent(ctx context.Context, userID uuid.UUID) (*domain.UserFaceConsent, error) {
	var c domain.UserFaceConsent
	err := r.pool.QueryRow(ctx, `
		SELECT id, user_id, policy_version, age_confirmed_13plus, guardian_acknowledged,
		       biometric_consented, accepted_at, revoked_at
		FROM user_face_consents
		WHERE user_id = $1 AND revoked_at IS NULL
		ORDER BY accepted_at DESC
		LIMIT 1
	`, userID).Scan(
		&c.ID, &c.UserID, &c.PolicyVersion, &c.AgeConfirmed13Plus,
		&c.GuardianAcknowledged, &c.BiometricConsented, &c.AcceptedAt, &c.RevokedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &c, nil
}

func (r *FaceRepo) RecordConsent(ctx context.Context, c domain.UserFaceConsent) (*domain.UserFaceConsent, error) {
	var out domain.UserFaceConsent
	err := r.pool.QueryRow(ctx, `
		INSERT INTO user_face_consents
			(user_id, policy_version, age_confirmed_13plus, guardian_acknowledged, biometric_consented, ip_address, user_agent)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id, user_id, policy_version, age_confirmed_13plus, guardian_acknowledged, biometric_consented, accepted_at, revoked_at
	`, c.UserID, c.PolicyVersion, c.AgeConfirmed13Plus, c.GuardianAcknowledged, c.BiometricConsented, c.IPAddress, c.UserAgent).Scan(
		&out.ID, &out.UserID, &out.PolicyVersion, &out.AgeConfirmed13Plus,
		&out.GuardianAcknowledged, &out.BiometricConsented, &out.AcceptedAt, &out.RevokedAt,
	)
	if err != nil {
		return nil, err
	}
	return &out, nil
}

func (r *FaceRepo) GetUserProfileWithAngles(ctx context.Context, userID uuid.UUID) ([]float32, []domain.FaceAngleEmbedding, int, *time.Time, error) {
	var raw []byte
	var anglesRaw string
	var anglesCount int
	var updatedAt time.Time
	err := r.pool.QueryRow(ctx, `
		SELECT embedding, COALESCE(angle_embeddings_json::text, '[]'), COALESCE(angles_count, 1), updated_at
		FROM user_face_profiles
		WHERE user_id = $1
	`, userID).Scan(&raw, &anglesRaw, &anglesCount, &updatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil, 0, nil, nil
	}
	if err != nil {
		return nil, nil, 0, nil, err
	}
	if len(raw) != domain.FaceEmbeddingDim*4 {
		return nil, nil, 0, nil, nil
	}
	var angles []domain.FaceAngleEmbedding
	_ = json.Unmarshal([]byte(anglesRaw), &angles)
	if anglesCount <= 0 {
		anglesCount = 1
	}
	return DecodeEmbedding(raw), angles, anglesCount, &updatedAt, nil
}

func (r *FaceRepo) GetUserSecurity(ctx context.Context, userID uuid.UUID) (*domain.UserFaceSecurity, error) {
	var sec domain.UserFaceSecurity
	var raw []byte
	err := r.pool.QueryRow(ctx, `
		SELECT user_id, anchor_embedding, mismatch_strikes, is_permanently_banned, banned_at, ban_reason, last_changed_at
		FROM user_face_security
		WHERE user_id = $1
	`, userID).Scan(
		&sec.UserID, &raw, &sec.MismatchStrikes, &sec.IsPermanentlyBanned,
		&sec.BannedAt, &sec.BanReason, &sec.LastChangedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return &domain.UserFaceSecurity{UserID: userID}, nil
	}
	if err != nil {
		return nil, err
	}
	if len(raw) == domain.FaceEmbeddingDim*4 {
		sec.AnchorEmbedding = DecodeEmbedding(raw)
	}
	return &sec, nil
}

func (r *FaceRepo) UpsertAnchorAndProfile(
	ctx context.Context,
	userID uuid.UUID,
	embedding []float32,
	angles []domain.FaceAngleEmbedding,
	detScore float32,
	setAnchor bool,
	eventType, ip string,
	similarity float32,
) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	enc := EncodeEmbedding(embedding)
	anglesRaw, _ := json.Marshal(angles)
	anglesCount := len(angles)
	if anglesCount <= 0 {
		anglesCount = 1
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO user_face_profiles (user_id, embedding, angle_embeddings_json, angles_count, det_score, updated_at)
		VALUES ($1, $2, $3::jsonb, $4, $5, NOW())
		ON CONFLICT (user_id) DO UPDATE
		SET embedding             = EXCLUDED.embedding,
		    angle_embeddings_json = EXCLUDED.angle_embeddings_json,
		    angles_count          = EXCLUDED.angles_count,
		    det_score             = EXCLUDED.det_score,
		    updated_at            = NOW()
	`, userID, enc, string(anglesRaw), anglesCount, detScore); err != nil {
		return err
	}

	if setAnchor {
		if _, err := tx.Exec(ctx, `
			INSERT INTO user_face_security (user_id, anchor_embedding, last_changed_at, updated_at)
			VALUES ($1, $2, NOW(), NOW())
			ON CONFLICT (user_id) DO UPDATE
			SET anchor_embedding = COALESCE(user_face_security.anchor_embedding, EXCLUDED.anchor_embedding),
			    last_changed_at = NOW(),
			    updated_at = NOW()
		`, userID, enc); err != nil {
			return err
		}
	} else {
		if _, err := tx.Exec(ctx, `
			INSERT INTO user_face_security (user_id, last_changed_at, updated_at)
			VALUES ($1, NOW(), NOW())
			ON CONFLICT (user_id) DO UPDATE
			SET last_changed_at = NOW(),
			    updated_at = NOW()
		`, userID); err != nil {
			return err
		}
	}

	if _, err := tx.Exec(ctx, `
		INSERT INTO user_face_change_logs (user_id, event_type, similarity, ip_address)
		VALUES ($1, $2, $3, $4)
	`, userID, eventType, similarity, ip); err != nil {
		return err
	}

	return tx.Commit(ctx)
}

// --- Developer Mode Multi-Face Named Profiles ---

func (r *FaceRepo) ListNamedProfiles(ctx context.Context, userID uuid.UUID) ([]domain.NamedFaceProfile, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id, label, COALESCE(angles_count, 1), det_score, created_at, updated_at
		FROM user_face_named_profiles
		WHERE user_id = $1
		ORDER BY updated_at DESC, created_at DESC
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]domain.NamedFaceProfile, 0, 8)
	for rows.Next() {
		var p domain.NamedFaceProfile
		if err := rows.Scan(&p.ID, &p.Label, &p.AnglesCount, &p.DetScore, &p.CreatedAt, &p.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

func (r *FaceRepo) GetNamedProfile(ctx context.Context, userID, profileID uuid.UUID) (*domain.NamedFaceProfileWithVectors, error) {
	var p domain.NamedFaceProfileWithVectors
	var raw []byte
	var anglesRaw string
	err := r.pool.QueryRow(ctx, `
		SELECT id, user_id, label, embedding, COALESCE(angle_embeddings_json::text, '[]'), COALESCE(angles_count, 1), det_score, created_at, updated_at
		FROM user_face_named_profiles
		WHERE id = $1 AND user_id = $2
	`, profileID, userID).Scan(
		&p.ID, &p.UserID, &p.Label, &raw, &anglesRaw, &p.AnglesCount, &p.DetScore, &p.CreatedAt, &p.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if len(raw) == domain.FaceEmbeddingDim*4 {
		p.Embedding = DecodeEmbedding(raw)
	}
	_ = json.Unmarshal([]byte(anglesRaw), &p.AngleEmbeddings)
	return &p, nil
}

func (r *FaceRepo) SaveNamedProfile(
	ctx context.Context,
	userID uuid.UUID,
	profileID *uuid.UUID,
	label string,
	embedding []float32,
	angles []domain.FaceAngleEmbedding,
	detScore float32,
	ip string,
) (*domain.NamedFaceProfile, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	enc := EncodeEmbedding(embedding)
	anglesRaw, _ := json.Marshal(angles)
	anglesCount := len(angles)
	if anglesCount <= 0 {
		anglesCount = 1
	}

	var out domain.NamedFaceProfile
	if profileID != nil && *profileID != uuid.Nil {
		err = tx.QueryRow(ctx, `
			UPDATE user_face_named_profiles
			SET label                 = COALESCE(NULLIF($3, ''), label),
			    embedding             = $4,
			    angle_embeddings_json = $5::jsonb,
			    angles_count          = $6,
			    det_score             = $7,
			    updated_at            = NOW()
			WHERE id = $1 AND user_id = $2
			RETURNING id, label, angles_count, det_score, created_at, updated_at
		`, *profileID, userID, strings.TrimSpace(label), enc, string(anglesRaw), anglesCount, detScore).Scan(
			&out.ID, &out.Label, &out.AnglesCount, &out.DetScore, &out.CreatedAt, &out.UpdatedAt,
		)
	} else {
		cleanLabel := strings.TrimSpace(label)
		if cleanLabel == "" {
			var existingCount int
			_ = tx.QueryRow(ctx, `SELECT COUNT(*) FROM user_face_named_profiles WHERE user_id = $1`, userID).Scan(&existingCount)
			cleanLabel = "ใบหน้าที่ " + string(rune('1'+existingCount%9))
			if existingCount >= 9 {
				cleanLabel = "โปรไฟล์ใบหน้า #" + time.Now().Format("1504")
			}
		}
		err = tx.QueryRow(ctx, `
			INSERT INTO user_face_named_profiles (user_id, label, embedding, angle_embeddings_json, angles_count, det_score, created_at, updated_at)
			VALUES ($1, $2, $3, $4::jsonb, $5, $6, NOW(), NOW())
			RETURNING id, label, angles_count, det_score, created_at, updated_at
		`, userID, cleanLabel, enc, string(anglesRaw), anglesCount, detScore).Scan(
			&out.ID, &out.Label, &out.AnglesCount, &out.DetScore, &out.CreatedAt, &out.UpdatedAt,
		)
	}
	if err != nil {
		return nil, err
	}

	// Also sync latest search face to primary user_face_profiles for quick 1-click search
	if _, err := tx.Exec(ctx, `
		INSERT INTO user_face_profiles (user_id, embedding, angle_embeddings_json, angles_count, det_score, updated_at)
		VALUES ($1, $2, $3::jsonb, $4, $5, NOW())
		ON CONFLICT (user_id) DO UPDATE
		SET embedding             = EXCLUDED.embedding,
		    angle_embeddings_json = EXCLUDED.angle_embeddings_json,
		    angles_count          = EXCLUDED.angles_count,
		    det_score             = EXCLUDED.det_score,
		    updated_at            = NOW()
	`, userID, enc, string(anglesRaw), anglesCount, detScore); err != nil {
		return nil, err
	}

	// Log under 'update_ok' so weekly (10/7d) and monthly (30/30d) rate limits accurately track every face upload
	if _, err := tx.Exec(ctx, `
		INSERT INTO user_face_change_logs (user_id, event_type, similarity, ip_address)
		VALUES ($1, 'update_ok', 1.0, $2)
	`, userID, ip); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &out, nil
}

func (r *FaceRepo) RenameNamedProfile(ctx context.Context, userID, profileID uuid.UUID, newLabel string) error {
	tag, err := r.pool.Exec(ctx, `
		UPDATE user_face_named_profiles
		SET label = $3, updated_at = NOW()
		WHERE id = $1 AND user_id = $2
	`, profileID, userID, strings.TrimSpace(newLabel))
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrNotFound
	}
	return nil
}

func (r *FaceRepo) DeleteNamedProfile(ctx context.Context, userID, profileID uuid.UUID) error {
	tag, err := r.pool.Exec(ctx, `
		DELETE FROM user_face_named_profiles
		WHERE id = $1 AND user_id = $2
	`, profileID, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrNotFound
	}
	return nil
}

func (r *FaceRepo) RecordMismatchStrike(ctx context.Context, userID uuid.UUID, similarity float32, ip string) (strikes int, banned bool, err error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return 0, false, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	err = tx.QueryRow(ctx, `
		INSERT INTO user_face_security (user_id, mismatch_strikes, updated_at)
		VALUES ($1, 1, NOW())
		ON CONFLICT (user_id) DO UPDATE
		SET mismatch_strikes = user_face_security.mismatch_strikes + 1,
		    updated_at = NOW()
		RETURNING mismatch_strikes
	`, userID).Scan(&strikes)
	if err != nil {
		return 0, false, err
	}

	if _, err := tx.Exec(ctx, `
		INSERT INTO user_face_change_logs (user_id, event_type, similarity, ip_address)
		VALUES ($1, 'mismatch_strike', $2, $3)
	`, userID, similarity, ip); err != nil {
		return 0, false, err
	}

	if strikes >= domain.FaceMaxMismatchStrikes {
		banned = true
		if _, err := tx.Exec(ctx, `
			UPDATE user_face_security
			SET is_permanently_banned = TRUE,
			    banned_at = NOW(),
			    ban_reason = 'auto_mismatch_limit_exceeded',
			    updated_at = NOW()
			WHERE user_id = $1
		`, userID); err != nil {
			return strikes, false, err
		}
		if _, err := tx.Exec(ctx, `
			INSERT INTO user_face_change_logs (user_id, event_type, similarity, ip_address)
			VALUES ($1, 'auto_ban', $2, $3)
		`, userID, similarity, ip); err != nil {
			return strikes, false, err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return strikes, banned, err
	}
	return strikes, banned, nil
}

func (r *FaceRepo) GetFaceQuotaUsageWithLimits(ctx context.Context, userID uuid.UUID, max7d, max30d int) (changes7d int, changes30d int, nextChangeAt *time.Time, err error) {
	var oldest7d, oldest30d *time.Time
	err = r.pool.QueryRow(ctx, `
		SELECT
			COUNT(*) FILTER (WHERE event_type IN ('update_ok', 'reenroll', 'pdpa_delete') AND created_at > NOW() - INTERVAL '7 days') AS c7,
			COUNT(*) FILTER (WHERE event_type IN ('update_ok', 'reenroll', 'pdpa_delete') AND created_at > NOW() - INTERVAL '30 days') AS c30,
			MIN(created_at) FILTER (WHERE event_type IN ('update_ok', 'reenroll', 'pdpa_delete') AND created_at > NOW() - INTERVAL '7 days') AS o7,
			MIN(created_at) FILTER (WHERE event_type IN ('update_ok', 'reenroll', 'pdpa_delete') AND created_at > NOW() - INTERVAL '30 days') AS o30
		FROM user_face_change_logs
		WHERE user_id = $1
	`, userID).Scan(&changes7d, &changes30d, &oldest7d, &oldest30d)
	if err != nil {
		return 0, 0, nil, err
	}
	if changes30d >= max30d && oldest30d != nil {
		t := oldest30d.Add(30 * 24 * time.Hour)
		nextChangeAt = &t
	} else if changes7d >= max7d && oldest7d != nil {
		t := oldest7d.Add(7 * 24 * time.Hour)
		nextChangeAt = &t
	}
	return changes7d, changes30d, nextChangeAt, nil
}

func (r *FaceRepo) HasPriorEnrollment(ctx context.Context, userID uuid.UUID) (bool, error) {
	var exists bool
	err := r.pool.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM user_face_change_logs
			WHERE user_id = $1 AND event_type IN ('enroll', 'reenroll', 'pdpa_delete')
		)
	`, userID).Scan(&exists)
	return exists, err
}

func (r *FaceRepo) AdminUnbanAndReset(ctx context.Context, userID uuid.UUID, ip string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `
		UPDATE user_face_security
		SET mismatch_strikes = 0,
		    is_permanently_banned = FALSE,
		    banned_at = NULL,
		    ban_reason = '',
		    updated_at = NOW()
		WHERE user_id = $1
	`, userID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO user_face_change_logs (user_id, event_type, similarity, ip_address)
		VALUES ($1, 'admin_unban', 0, $2)
	`, userID, ip); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (r *FaceRepo) RevokeConsentAndDeleteProfile(ctx context.Context, userID uuid.UUID, ip string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `DELETE FROM user_face_profiles WHERE user_id = $1`, userID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `DELETE FROM user_face_named_profiles WHERE user_id = $1`, userID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
		UPDATE user_face_security
		SET anchor_embedding = NULL,
		    updated_at = NOW()
		WHERE user_id = $1
	`, userID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
		UPDATE user_face_consents
		SET revoked_at = NOW()
		WHERE user_id = $1 AND revoked_at IS NULL
	`, userID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO user_face_change_logs (user_id, event_type, similarity, ip_address)
		VALUES ($1, 'pdpa_delete', 0, $2)
	`, userID, ip); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (r *FaceRepo) FetchPhotoCardsByIDs(ctx context.Context, ids []uuid.UUID, imgBaseURL string) (map[uuid.UUID]domain.PhotoCard, error) {
	out := make(map[uuid.UUID]domain.PhotoCard, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := r.pool.Query(ctx, `
		SELECT
			p.id, p.short_code,
			e.id, e.slug, e.title,
			COALESCE(a.id, '00000000-0000-0000-0000-000000000000'::uuid), COALESCE(a.slug, ''), COALESCE(a.title, ''),
			COALESCE(u.id, '00000000-0000-0000-0000-000000000000'::uuid), COALESCE(u.display_name, ''), COALESCE(u.nickname, ''), COALESCE(u.department, ''), COALESCE(u.instagram_handle, ''), COALESCE(u.avatar_url, ''),
			p.thumb_path, p.preview_path, COALESCE(p.blurhash, ''),
			p.width, p.height, COALESCE(p.orientation, 'landscape'), COALESCE(p.file_size, 0),
			COALESCE(p.camera_model, ''), COALESCE(p.lens_model, ''),
			COALESCE(p.taken_at, p.uploaded_at), p.uploaded_at,
			p.download_count, p.like_count, p.favorite_count
		FROM photos p
		JOIN events e ON e.id = p.event_id
		JOIN albums a ON a.id = p.album_id
		LEFT JOIN users u ON u.id = p.photographer_id
		WHERE p.id = ANY($1)
		  AND p.processing_status = 'ready'
		  AND p.visibility = 'public'
		  AND e.is_published = TRUE
		  AND a.is_published = TRUE
	`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	for rows.Next() {
		var item domain.PhotoCard
		var thumbRel, previewRel string
		if err := rows.Scan(
			&item.ID, &item.ShortCode,
			&item.Event.ID, &item.Event.Slug, &item.Event.Title,
			&item.Album.ID, &item.Album.Slug, &item.Album.Title,
			&item.Photographer.ID, &item.Photographer.DisplayName, &item.Photographer.Nickname, &item.Photographer.Department, &item.Photographer.InstagramHandle, &item.Photographer.AvatarURL,
			&thumbRel, &previewRel, &item.BlurHash,
			&item.Width, &item.Height, &item.Orientation, &item.FileSize,
			&item.CameraModel, &item.LensModel,
			&item.TakenAt, &item.UploadedAt,
			&item.DownloadCount, &item.LikeCount, &item.FavoriteCount,
		); err != nil {
			return nil, err
		}
		if thumbRel != "" {
			item.ThumbURL = imgBaseURL + "/thumb/" + thumbRel
		}
		if previewRel != "" {
			item.PreviewURL = imgBaseURL + "/preview/" + previewRel
		}
		item.DownloadURL = "/api/v1/photos/" + item.ID.String() + "/download"
		out[item.ID] = item
	}
	return out, rows.Err()
}
