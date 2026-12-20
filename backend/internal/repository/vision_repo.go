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
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

type VisionRepo struct {
	pool *pgxpool.Pool
}

func NewVisionRepo(pool *pgxpool.Pool) *VisionRepo {
	return &VisionRepo{pool: pool}
}

type UnindexedVisionPhoto struct {
	PhotoID     uuid.UUID
	PreviewPath string
}

type OutdatedVisionEmbedding struct {
	PhotoID      uuid.UUID
	DominantTone string
	Embedding    []float32
}

type ReclassifiedVisionUpdate struct {
	PhotoID           uuid.UUID
	TaxonomyVersion   string
	PrimaryCategory   string
	CategoryGroup     string
	IsAutoDiscovered  bool
	PrimaryConfidence float32
	Tags              []domain.VisionTag
	TagsText          string
	SceneSummary      string
}

type CachedVisionVector struct {
	PhotoID         uuid.UUID
	PrimaryCategory string
	CategoryGroup   string
	TagsTextLower   string
	Embedding       []float32
}

// FindUnindexedPhotos returns ready public photos that do not yet have an indexed vision context record
// (or lack embeddings, or failed more than 1 hour ago so they can retry automatically).
func (r *VisionRepo) FindUnindexedPhotos(ctx context.Context, limit int) ([]UnindexedVisionPhoto, error) {
	if limit <= 0 || limit > 100 {
		limit = 16
	}
	const q = `
		SELECT p.id, p.preview_path
		FROM photos p
		LEFT JOIN photo_vision_index v ON v.photo_id = p.id
		WHERE p.processing_status = 'ready'
		  AND p.visibility = 'public'
		  AND p.preview_path <> ''
		  AND (
			v.photo_id IS NULL
			OR array_length(v.embedding, 1) IS NULL
			OR array_length(v.embedding, 1) < 256
			OR (v.status = 'failed' AND v.updated_at < NOW() - INTERVAL '1 hour')
		  )
		ORDER BY p.uploaded_at DESC
		LIMIT $1`
	rows, err := r.pool.Query(ctx, q, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]UnindexedVisionPhoto, 0, limit)
	for rows.Next() {
		var u UnindexedVisionPhoto
		if err := rows.Scan(&u.PhotoID, &u.PreviewPath); err != nil {
			return nil, err
		}
		out = append(out, u)
	}
	return out, rows.Err()
}

// FindOutdatedIndexedPhotos finds indexed photos that already have valid 768-d embeddings
// but were categorized under an older taxonomy version, ready for ultra-fast vector re-classification.
func (r *VisionRepo) FindOutdatedIndexedPhotos(ctx context.Context, currentTaxonomyVersion string, limit int) ([]OutdatedVisionEmbedding, error) {
	if limit <= 0 || limit > 500 {
		limit = 300
	}
	const q = `
		SELECT v.photo_id, COALESCE(v.dominant_tone, ''), v.embedding
		FROM photo_vision_index v
		INNER JOIN photos p ON p.id = v.photo_id
		WHERE p.processing_status = 'ready'
		  AND p.visibility <> 'deleted'
		  AND v.status = 'indexed'
		  AND v.taxonomy_version <> $1
		  AND array_length(v.embedding, 1) >= 256
		ORDER BY v.indexed_at DESC
		LIMIT $2`
	rows, err := r.pool.Query(ctx, q, currentTaxonomyVersion, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]OutdatedVisionEmbedding, 0, limit)
	for rows.Next() {
		var item OutdatedVisionEmbedding
		if err := rows.Scan(&item.PhotoID, &item.DominantTone, &item.Embedding); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

// BulkUpdateReclassified updates hundreds of re-classified vision records in a single pipelined pgx.Batch.
func (r *VisionRepo) BulkUpdateReclassified(ctx context.Context, updates []ReclassifiedVisionUpdate) error {
	if len(updates) == 0 {
		return nil
	}
	const q = `
		UPDATE photo_vision_index
		SET taxonomy_version   = $2,
		    primary_category   = $3,
		    category_group     = $4,
		    is_auto_discovered = $5,
		    primary_confidence = $6,
		    tags_json          = $7::jsonb,
		    tags_text          = $8,
		    scene_summary      = $9,
		    updated_at         = NOW()
		WHERE photo_id = $1`

	batch := &pgx.Batch{}
	for _, u := range updates {
		tagsRaw, err := json.Marshal(u.Tags)
		if err != nil {
			tagsRaw = []byte("[]")
		}
		batch.Queue(q,
			u.PhotoID,
			strings.TrimSpace(u.TaxonomyVersion),
			strings.TrimSpace(u.PrimaryCategory),
			strings.TrimSpace(u.CategoryGroup),
			u.IsAutoDiscovered,
			u.PrimaryConfidence,
			string(tagsRaw),
			strings.TrimSpace(u.TagsText),
			strings.TrimSpace(u.SceneSummary),
		)
	}
	br := r.pool.SendBatch(ctx, batch)
	defer br.Close()
	for range updates {
		if _, err := br.Exec(); err != nil {
			return err
		}
	}
	return nil
}

func (r *VisionRepo) FindPreviewPathByPhotoID(ctx context.Context, photoID uuid.UUID) (string, error) {
	var path string
	err := r.pool.QueryRow(ctx, `SELECT preview_path FROM photos WHERE id = $1 AND processing_status = 'ready'`, photoID).Scan(&path)
	if err != nil {
		return "", err
	}
	return path, nil
}

func (r *VisionRepo) UpsertIndexed(ctx context.Context, rec domain.PhotoVisionRecord) error {
	tagsRaw, err := json.Marshal(rec.Tags)
	if err != nil {
		tagsRaw = []byte("[]")
	}
	taxVer := strings.TrimSpace(rec.TaxonomyVersion)
	if taxVer == "" {
		taxVer = "v3_granular_300"
	}
	const q = `
		INSERT INTO photo_vision_index (
			photo_id, model_version, taxonomy_version, primary_category, category_group,
			is_auto_discovered, primary_confidence, tags_json, tags_text,
			scene_summary, dominant_tone, embedding, status, error_message, indexed_at, updated_at
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12, 'indexed', '', NOW(), NOW())
		ON CONFLICT (photo_id) DO UPDATE SET
			model_version      = EXCLUDED.model_version,
			taxonomy_version   = EXCLUDED.taxonomy_version,
			primary_category   = EXCLUDED.primary_category,
			category_group     = EXCLUDED.category_group,
			is_auto_discovered = EXCLUDED.is_auto_discovered,
			primary_confidence = EXCLUDED.primary_confidence,
			tags_json          = EXCLUDED.tags_json,
			tags_text          = EXCLUDED.tags_text,
			scene_summary      = EXCLUDED.scene_summary,
			dominant_tone      = EXCLUDED.dominant_tone,
			embedding          = EXCLUDED.embedding,
			status             = 'indexed',
			error_message      = '',
			indexed_at         = NOW(),
			updated_at         = NOW()`
	_, err = r.pool.Exec(ctx, q,
		rec.PhotoID,
		rec.ModelVersion,
		taxVer,
		strings.TrimSpace(rec.PrimaryCategory),
		strings.TrimSpace(rec.CategoryGroup),
		rec.IsAutoDiscovered,
		rec.PrimaryConfidence,
		string(tagsRaw),
		strings.TrimSpace(rec.TagsText),
		strings.TrimSpace(rec.SceneSummary),
		strings.TrimSpace(rec.DominantTone),
		rec.Embedding,
	)
	return err
}

func (r *VisionRepo) BulkUpsertIndexed(ctx context.Context, recs []domain.PhotoVisionRecord) error {
	if len(recs) == 0 {
		return nil
	}
	const q = `
		INSERT INTO photo_vision_index (
			photo_id, model_version, taxonomy_version, primary_category, category_group,
			is_auto_discovered, primary_confidence, tags_json, tags_text,
			scene_summary, dominant_tone, embedding, status, error_message, indexed_at, updated_at
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12, 'indexed', '', NOW(), NOW())
		ON CONFLICT (photo_id) DO UPDATE SET
			model_version      = EXCLUDED.model_version,
			taxonomy_version   = EXCLUDED.taxonomy_version,
			primary_category   = EXCLUDED.primary_category,
			category_group     = EXCLUDED.category_group,
			is_auto_discovered = EXCLUDED.is_auto_discovered,
			primary_confidence = EXCLUDED.primary_confidence,
			tags_json          = EXCLUDED.tags_json,
			tags_text          = EXCLUDED.tags_text,
			scene_summary      = EXCLUDED.scene_summary,
			dominant_tone      = EXCLUDED.dominant_tone,
			embedding          = EXCLUDED.embedding,
			status             = 'indexed',
			error_message      = '',
			indexed_at         = NOW(),
			updated_at         = NOW()`
	batch := &pgx.Batch{}
	for _, rec := range recs {
		tagsRaw, err := json.Marshal(rec.Tags)
		if err != nil {
			tagsRaw = []byte("[]")
		}
		taxVer := strings.TrimSpace(rec.TaxonomyVersion)
		if taxVer == "" {
			taxVer = "v3_granular_300"
		}
		batch.Queue(q,
			rec.PhotoID,
			rec.ModelVersion,
			taxVer,
			strings.TrimSpace(rec.PrimaryCategory),
			strings.TrimSpace(rec.CategoryGroup),
			rec.IsAutoDiscovered,
			rec.PrimaryConfidence,
			string(tagsRaw),
			strings.TrimSpace(rec.TagsText),
			strings.TrimSpace(rec.SceneSummary),
			strings.TrimSpace(rec.DominantTone),
			rec.Embedding,
		)
	}
	br := r.pool.SendBatch(ctx, batch)
	defer br.Close()
	for range recs {
		if _, err := br.Exec(); err != nil {
			return err
		}
	}
	return nil
}

// SyncCategoryRegistry refreshes ai_vision_categories from live indexed public photos.
func (r *VisionRepo) SyncCategoryRegistry(ctx context.Context) error {
	const q = `
		WITH live_cats AS (
			SELECT
				v.primary_category AS category,
				COALESCE(NULLIF(MAX(v.category_group), ''), 'ทั่วไป') AS category_group,
				BOOL_OR(v.is_auto_discovered) AS is_auto_discovered,
				COUNT(*)::bigint AS photo_count
			FROM photo_vision_index v
			INNER JOIN photos p ON p.id = v.photo_id
			WHERE p.processing_status = 'ready'
			  AND p.visibility = 'public'
			  AND v.status = 'indexed'
			  AND v.primary_category <> ''
			GROUP BY v.primary_category
		)
		INSERT INTO ai_vision_categories (category, category_group, is_auto_discovered, photo_count, first_seen_at, updated_at)
		SELECT category, category_group, is_auto_discovered, photo_count, NOW(), NOW()
		FROM live_cats
		ON CONFLICT (category) DO UPDATE SET
			category_group     = EXCLUDED.category_group,
			is_auto_discovered = EXCLUDED.is_auto_discovered,
			photo_count        = EXCLUDED.photo_count,
			updated_at         = NOW()`
	if _, err := r.pool.Exec(ctx, q); err != nil {
		return err
	}
	// Zero out categories that no longer have any active public photos
	_, _ = r.pool.Exec(ctx, `
		UPDATE ai_vision_categories c
		SET photo_count = 0, updated_at = NOW()
		WHERE NOT EXISTS (
			SELECT 1 FROM photo_vision_index v
			INNER JOIN photos p ON p.id = v.photo_id
			WHERE p.processing_status = 'ready'
			  AND p.visibility = 'public'
			  AND v.status = 'indexed'
			  AND v.primary_category = c.category
		)`)
	return nil
}

func (r *VisionRepo) MarkFailed(ctx context.Context, photoID uuid.UUID, errMsg string) error {
	if len(errMsg) > 400 {
		errMsg = errMsg[:400]
	}
	const q = `
		INSERT INTO photo_vision_index (photo_id, status, error_message, indexed_at, updated_at)
		VALUES ($1, 'failed', $2, NOW(), NOW())
		ON CONFLICT (photo_id) DO UPDATE SET
			status        = 'failed',
			error_message = EXCLUDED.error_message,
			updated_at    = NOW()`
	_, err := r.pool.Exec(ctx, q, photoID, errMsg)
	return err
}

func (r *VisionRepo) UpdateManualContext(ctx context.Context, photoID uuid.UUID, primaryCategory string, tags []domain.VisionTag, sceneSummary string) error {
	tagsRaw, err := json.Marshal(tags)
	if err != nil {
		return err
	}
	parts := make([]string, 0, len(tags)+2)
	if c := strings.TrimSpace(primaryCategory); c != "" {
		parts = append(parts, c)
	}
	for _, t := range tags {
		if tt := strings.TrimSpace(t.Tag); tt != "" {
			parts = append(parts, tt)
		}
	}
	if s := strings.TrimSpace(sceneSummary); s != "" {
		parts = append(parts, s)
	}
	tagsText := strings.Join(parts, " ")

	const q = `
		UPDATE photo_vision_index
		SET primary_category = $2,
		    tags_json        = $3::jsonb,
		    tags_text        = $4,
		    scene_summary    = $5,
		    updated_at       = NOW()
		WHERE photo_id = $1`
	tag, err := r.pool.Exec(ctx, q, photoID, strings.TrimSpace(primaryCategory), string(tagsRaw), tagsText, strings.TrimSpace(sceneSummary))
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return domain.ErrNotFound
	}
	_ = r.SyncCategoryRegistry(ctx)
	return nil
}

func (r *VisionRepo) DeleteIndexForPhoto(ctx context.Context, photoID uuid.UUID) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM photo_vision_index WHERE photo_id = $1`, photoID)
	return err
}

func (r *VisionRepo) ResetFailedForRescan(ctx context.Context) (int64, error) {
	tag, err := r.pool.Exec(ctx, `DELETE FROM photo_vision_index WHERE status = 'failed'`)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

// MarkAllOutdatedForReindex flags every indexed photo for re-classification (and optionally clears embeddings for full GPU re-encoding).
func (r *VisionRepo) MarkAllOutdatedForReindex(ctx context.Context, fullReembed bool) (int64, error) {
	_, _ = r.pool.Exec(ctx, `DELETE FROM photo_vision_index WHERE status = 'failed'`)
	if fullReembed {
		tag, err := r.pool.Exec(ctx, `UPDATE photo_vision_index SET taxonomy_version = 'pending_full_reembed', embedding = '{}', updated_at = NOW()`)
		if err != nil {
			return 0, err
		}
		return tag.RowsAffected(), nil
	}
	tag, err := r.pool.Exec(ctx, `UPDATE photo_vision_index SET taxonomy_version = 'pending_reclassify', updated_at = NOW() WHERE status = 'indexed'`)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

// LoadAllActiveVectors loads all indexed public photo embeddings into memory for fast (<3ms) semantic search.
func (r *VisionRepo) LoadAllActiveVectors(ctx context.Context) ([]CachedVisionVector, error) {
	const q = `
		SELECT v.photo_id, v.primary_category, COALESCE(v.category_group, ''), v.tags_text, v.embedding
		FROM photo_vision_index v
		INNER JOIN photos p ON p.id = v.photo_id
		INNER JOIN events e ON e.id = p.event_id
		INNER JOIN albums a ON a.id = p.album_id
		WHERE p.processing_status = 'ready'
		  AND p.visibility = 'public'
		  AND e.is_published = TRUE
		  AND a.is_published = TRUE
		  AND v.status = 'indexed'
		  AND array_length(v.embedding, 1) >= 256`
	rows, err := r.pool.Query(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]CachedVisionVector, 0, 22000)
	for rows.Next() {
		var item CachedVisionVector
		var tagsText string
		if err := rows.Scan(&item.PhotoID, &item.PrimaryCategory, &item.CategoryGroup, &tagsText, &item.Embedding); err != nil {
			return nil, err
		}
		item.TagsTextLower = strings.ToLower(item.PrimaryCategory + " " + item.CategoryGroup + " " + tagsText)
		out = append(out, item)
	}
	return out, rows.Err()
}

func (r *VisionRepo) GetStats(ctx context.Context, currentTaxonomyVersion string) (indexed, totalReady, failed, outdated int64, categories []domain.VisionCategoryCount, err error) {
	const qCounts = `
		SELECT
			COUNT(*) FILTER (WHERE p.processing_status = 'ready' AND p.visibility = 'public')::bigint AS total_ready,
			COUNT(*) FILTER (WHERE p.processing_status = 'ready' AND p.visibility = 'public' AND v.status = 'indexed')::bigint AS indexed_count,
			COUNT(*) FILTER (WHERE p.processing_status = 'ready' AND p.visibility = 'public' AND v.status = 'failed')::bigint AS failed_count,
			COUNT(*) FILTER (WHERE p.processing_status = 'ready' AND p.visibility = 'public' AND v.status = 'indexed' AND ($1 <> '' AND v.taxonomy_version <> $1))::bigint AS outdated_count
		FROM photos p
		LEFT JOIN photo_vision_index v ON v.photo_id = p.id`
	if err = r.pool.QueryRow(ctx, qCounts, currentTaxonomyVersion).Scan(&totalReady, &indexed, &failed, &outdated); err != nil {
		return 0, 0, 0, 0, nil, err
	}

	const qCats = `
		SELECT
			v.primary_category,
			COALESCE(NULLIF(MAX(v.category_group), ''), 'ทั่วไป') AS grp,
			BOOL_OR(v.is_auto_discovered) AS is_auto,
			COUNT(*)::bigint AS cnt
		FROM photo_vision_index v
		INNER JOIN photos p ON p.id = v.photo_id
		WHERE p.processing_status = 'ready'
		  AND p.visibility = 'public'
		  AND v.status = 'indexed'
		  AND v.primary_category <> ''
		GROUP BY v.primary_category
		ORDER BY cnt DESC, v.primary_category ASC`
	rows, err := r.pool.Query(ctx, qCats)
	if err != nil {
		return indexed, totalReady, failed, outdated, []domain.VisionCategoryCount{}, err
	}
	defer rows.Close()

	categories = make([]domain.VisionCategoryCount, 0, 180)
	for rows.Next() {
		var c domain.VisionCategoryCount
		if err := rows.Scan(&c.Category, &c.Group, &c.IsAutoDiscovered, &c.Count); err != nil {
			return indexed, totalReady, failed, outdated, categories, err
		}
		categories = append(categories, c)
	}
	return indexed, totalReady, failed, outdated, categories, rows.Err()
}

func (r *VisionRepo) ListAdminPhotos(
	ctx context.Context,
	imgBaseURL, category, status, search string,
	limit, offset int,
) (*domain.AdminVisionPhotoList, error) {
	if limit <= 0 || limit > 80 {
		limit = 24
	}
	if offset < 0 {
		offset = 0
	}

	where := []string{"p.processing_status = 'ready'", "p.visibility <> 'deleted'"}
	args := make([]any, 0, 6)
	idx := 1

	switch strings.TrimSpace(status) {
	case "indexed":
		where = append(where, "v.status = 'indexed'")
	case "failed":
		where = append(where, "v.status = 'failed'")
	case "unindexed":
		where = append(where, "v.photo_id IS NULL")
	case "auto_discovered":
		where = append(where, "v.status = 'indexed' AND v.is_auto_discovered = TRUE")
	}

	if c := strings.TrimSpace(category); c != "" && c != "all" {
		where = append(where, fmt.Sprintf("v.primary_category = $%d", idx))
		args = append(args, c)
		idx++
	}

	if q := strings.TrimSpace(search); q != "" {
		where = append(where, fmt.Sprintf("(p.short_code ILIKE $%d OR v.primary_category ILIKE $%d OR v.category_group ILIKE $%d OR v.tags_text ILIKE $%d OR v.scene_summary ILIKE $%d OR e.title ILIKE $%d OR a.title ILIKE $%d)", idx, idx, idx, idx, idx, idx, idx))
		args = append(args, "%"+q+"%")
		idx++
	}

	whereSQL := strings.Join(where, " AND ")

	var total int64
	countSQL := fmt.Sprintf(`
		SELECT COUNT(*)::bigint
		FROM photos p
		INNER JOIN events e ON e.id = p.event_id
		INNER JOIN albums a ON a.id = p.album_id
		LEFT JOIN photo_vision_index v ON v.photo_id = p.id
		WHERE %s`, whereSQL)
	if err := r.pool.QueryRow(ctx, countSQL, args...).Scan(&total); err != nil {
		return nil, err
	}

	listArgs := append(append([]any{}, args...), limit, offset)
	listSQL := fmt.Sprintf(`
		SELECT
			p.id, p.short_code, p.thumb_path, p.preview_path,
			e.title, a.title,
			COALESCE(v.primary_category, ''),
			COALESCE(v.category_group, ''),
			COALESCE(v.is_auto_discovered, FALSE),
			COALESCE(v.primary_confidence, 0),
			COALESCE(v.taxonomy_version, ''),
			COALESCE(v.tags_json::text, '[]'),
			COALESCE(v.scene_summary, ''),
			COALESCE(v.dominant_tone, ''),
			COALESCE(v.status, 'unindexed'),
			COALESCE(v.error_message, ''),
			COALESCE(v.indexed_at, p.uploaded_at)
		FROM photos p
		INNER JOIN events e ON e.id = p.event_id
		INNER JOIN albums a ON a.id = p.album_id
		LEFT JOIN photo_vision_index v ON v.photo_id = p.id
		WHERE %s
		ORDER BY COALESCE(v.updated_at, p.uploaded_at) DESC
		LIMIT $%d OFFSET $%d`, whereSQL, idx, idx+1)

	rows, err := r.pool.Query(ctx, listSQL, listArgs...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := make([]domain.AdminVisionPhotoItem, 0, limit)
	for rows.Next() {
		var it domain.AdminVisionPhotoItem
		var thumbPath, previewPath, tagsRaw string
		var indexedAt time.Time
		if err := rows.Scan(
			&it.PhotoID, &it.ShortCode, &thumbPath, &previewPath,
			&it.EventTitle, &it.AlbumTitle,
			&it.PrimaryCategory, &it.CategoryGroup, &it.IsAutoDiscovered, &it.PrimaryConfidence, &it.TaxonomyVersion,
			&tagsRaw, &it.SceneSummary, &it.DominantTone,
			&it.Status, &it.ErrorMessage, &indexedAt,
		); err != nil {
			return nil, err
		}
		if thumbPath != "" {
			it.ThumbURL = imgBaseURL + "/thumb/" + thumbPath
		}
		if previewPath != "" {
			it.PreviewURL = imgBaseURL + "/preview/" + previewPath
		}
		it.IndexedAt = indexedAt
		it.Tags = []domain.VisionTag{}
		_ = json.Unmarshal([]byte(tagsRaw), &it.Tags)
		items = append(items, it)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	return &domain.AdminVisionPhotoList{
		Items:  items,
		Total:  total,
		Limit:  limit,
		Offset: offset,
	}, nil
}
