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
	"errors"
	"math"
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
		WHERE p.processing_status = 'ready' AND p.visibility = 'public'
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

func (r *FaceRepo) UpsertUserProfile(ctx context.Context, userID uuid.UUID, embedding []float32, detScore float32) error {
	_, err := r.pool.Exec(ctx, `
		INSERT INTO user_face_profiles (user_id, embedding, det_score, updated_at)
		VALUES ($1, $2, $3, NOW())
		ON CONFLICT (user_id) DO UPDATE
		SET embedding = EXCLUDED.embedding,
		    det_score = EXCLUDED.det_score,
		    updated_at = NOW()
	`, userID, EncodeEmbedding(embedding), detScore)
	return err
}

func (r *FaceRepo) GetUserProfile(ctx context.Context, userID uuid.UUID) ([]float32, *time.Time, error) {
	var raw []byte
	var updatedAt time.Time
	err := r.pool.QueryRow(ctx, `
		SELECT embedding, updated_at
		FROM user_face_profiles
		WHERE user_id = $1
	`, userID).Scan(&raw, &updatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil, nil
	}
	if err != nil {
		return nil, nil, err
	}
	if len(raw) != domain.FaceEmbeddingDim*4 {
		return nil, nil, nil
	}
	return DecodeEmbedding(raw), &updatedAt, nil
}

func (r *FaceRepo) RevokeConsentAndDeleteProfile(ctx context.Context, userID uuid.UUID) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `DELETE FROM user_face_profiles WHERE user_id = $1`, userID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
		UPDATE user_face_consents
		SET revoked_at = NOW()
		WHERE user_id = $1 AND revoked_at IS NULL
	`, userID); err != nil {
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
		LEFT JOIN albums a ON a.id = p.album_id
		LEFT JOIN users u ON u.id = p.photographer_id
		WHERE p.id = ANY($1)
		  AND p.processing_status = 'ready'
		  AND p.visibility = 'public'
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
