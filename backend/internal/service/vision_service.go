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

package service

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
)

type VisionService struct {
	repo       *repository.VisionRepo
	serviceURL string
	imgBaseURL string
	httpClient *http.Client
	log        *slog.Logger

	mu      sync.RWMutex
	vectors []repository.CachedVisionVector

	qCacheMu sync.Mutex
	qCache   map[string]cachedQueryEmbedding

	triggerCh chan struct{}
}

type cachedQueryEmbedding struct {
	embedding []float32
	at        time.Time
}

type visionHealthPayload struct {
	Status       string `json:"status"`
	Ready        bool   `json:"ready"`
	Device       string `json:"device"`
	Model        string `json:"model"`
	EmbeddingDim int    `json:"embedding_dim"`
	TaxonomySize int    `json:"taxonomy_size"`
	Error        string `json:"error"`
}

type visionAnalyzeResponse struct {
	PrimaryCategory string             `json:"primary_category"`
	Tags            []domain.VisionTag `json:"tags"`
	SceneSummary    string             `json:"scene_summary"`
	DominantTone    string             `json:"dominant_tone"`
	Embedding       []float32          `json:"embedding"`
}

type visionEmbedTextResponse struct {
	Embedding []float32 `json:"embedding"`
	Model     string    `json:"model"`
}

func NewVisionService(repo *repository.VisionRepo, serviceURL, imgHost string, log *slog.Logger) *VisionService {
	base := strings.TrimRight(strings.TrimSpace(serviceURL), "/")
	imgBase := strings.TrimRight(strings.TrimSpace(imgHost), "/")
	if imgBase != "" && !strings.HasPrefix(imgBase, "http://") && !strings.HasPrefix(imgBase, "https://") {
		imgBase = "https://" + imgBase
	}
	return &VisionService{
		repo:       repo,
		serviceURL: base,
		imgBaseURL: imgBase,
		httpClient: &http.Client{Timeout: 45 * time.Second},
		log:        log,
		qCache:     make(map[string]cachedQueryEmbedding, 128),
		triggerCh:  make(chan struct{}, 2),
	}
}

func (s *VisionService) Start(ctx context.Context) {
	if s.serviceURL == "" {
		return
	}
	go func() {
		if err := s.reloadCache(ctx); err != nil {
			s.log.Warn("vision_cache_initial_load_failed", "err", err)
		}

		// Give scphoto_face a short window to finish loading SigLIP model into VRAM
		select {
		case <-ctx.Done():
			return
		case <-time.After(14 * time.Second):
		}

		ticker := time.NewTicker(10 * time.Second)
		defer ticker.Stop()

		for {
			s.indexPendingBatch(ctx)
			select {
			case <-ctx.Done():
				return
			case <-s.triggerCh:
			case <-ticker.C:
			}
		}
	}()
}

func (s *VisionService) TriggerScanNow() {
	select {
	case s.triggerCh <- struct{}{}:
	default:
	}
}

func (s *VisionService) EvictPhotos(ids ...uuid.UUID) {
	if len(ids) == 0 {
		return
	}
	removeSet := make(map[uuid.UUID]struct{}, len(ids))
	for _, id := range ids {
		removeSet[id] = struct{}{}
	}
	s.mu.Lock()
	kept := s.vectors[:0]
	for _, v := range s.vectors {
		if _, drop := removeSet[v.PhotoID]; !drop {
			kept = append(kept, v)
		}
	}
	s.vectors = kept
	s.mu.Unlock()
}

func (s *VisionService) upsertCachedVector(v repository.CachedVisionVector) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range s.vectors {
		if s.vectors[i].PhotoID == v.PhotoID {
			s.vectors[i] = v
			return
		}
	}
	s.vectors = append(s.vectors, v)
}

func (s *VisionService) reloadCache(ctx context.Context) error {
	vecs, err := s.repo.LoadAllActiveVectors(ctx)
	if err != nil {
		return err
	}
	s.mu.Lock()
	s.vectors = vecs
	s.mu.Unlock()
	s.log.Info("vision_index_loaded", "photos", len(vecs))
	return nil
}

func (s *VisionService) checkHealth(ctx context.Context) (visionHealthPayload, bool) {
	var out visionHealthPayload
	if s.serviceURL == "" {
		return out, false
	}
	cctx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(cctx, http.MethodGet, s.serviceURL+"/vision/health", nil)
	if err != nil {
		return out, false
	}
	resp, err := s.httpClient.Do(req)
	if err != nil {
		return out, false
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return out, false
	}
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return out, false
	}
	return out, out.Ready
}

func (s *VisionService) analyzePreviewPath(ctx context.Context, relPath string) (*visionAnalyzeResponse, error) {
	bodyBytes, _ := json.Marshal(map[string]string{"rel_path": relPath})
	cctx, cancel := context.WithTimeout(ctx, 35*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(cctx, http.MethodPost, s.serviceURL+"/vision/analyze-path", bytes.NewReader(bodyBytes))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return nil, fmt.Errorf("vision service status %d: %s", resp.StatusCode, strings.TrimSpace(string(raw)))
	}
	var out visionAnalyzeResponse
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return nil, err
	}
	if len(out.Embedding) < 256 {
		return nil, fmt.Errorf("invalid embedding dimension: %d", len(out.Embedding))
	}
	return &out, nil
}

func (s *VisionService) indexPendingBatch(ctx context.Context) {
	health, ready := s.checkHealth(ctx)
	if !ready {
		return
	}

	pending, err := s.repo.FindUnindexedPhotos(ctx, 20)
	if err != nil {
		s.log.Warn("vision_find_unindexed_failed", "err", err)
		return
	}
	if len(pending) == 0 {
		return
	}

	modelVer := strings.TrimSpace(health.Model)
	if modelVer == "" {
		modelVer = "siglip-base-256-multi"
	}

	indexedAny := false
	for _, item := range pending {
		if ctx.Err() != nil {
			return
		}
		res, err := s.analyzePreviewPath(ctx, item.PreviewPath)
		if err != nil {
			s.log.Warn("vision_analyze_photo_failed", "photo_id", item.PhotoID, "err", err)
			_ = s.repo.MarkFailed(ctx, item.PhotoID, err.Error())
			continue
		}

		parts := make([]string, 0, len(res.Tags)+3)
		parts = append(parts, res.PrimaryCategory)
		for _, t := range res.Tags {
			parts = append(parts, t.Tag)
		}
		parts = append(parts, res.SceneSummary, res.DominantTone)
		tagsText := strings.Join(parts, " ")

		rec := domain.PhotoVisionRecord{
			PhotoID:         item.PhotoID,
			ModelVersion:    modelVer,
			PrimaryCategory: res.PrimaryCategory,
			Tags:            res.Tags,
			TagsText:        tagsText,
			SceneSummary:    res.SceneSummary,
			DominantTone:    res.DominantTone,
			Embedding:       res.Embedding,
		}
		if err := s.repo.UpsertIndexed(ctx, rec); err != nil {
			s.log.Warn("vision_upsert_failed", "photo_id", item.PhotoID, "err", err)
			continue
		}
		// Incremental cache update avoids O(N^2) full-table reload every 20 photos
		s.upsertCachedVector(repository.CachedVisionVector{
			PhotoID:         item.PhotoID,
			PrimaryCategory: res.PrimaryCategory,
			TagsTextLower:   strings.ToLower(tagsText),
			Embedding:       res.Embedding,
		})
		indexedAny = true
	}

	if indexedAny {
		// Immediately continue scanning if more backlog remains
		s.TriggerScanNow()
	}
}

func (s *VisionService) embedQueryText(ctx context.Context, query string) ([]float32, error) {
	normQ := strings.ToLower(strings.TrimSpace(query))
	if normQ == "" {
		return nil, nil
	}

	s.qCacheMu.Lock()
	if hit, ok := s.qCache[normQ]; ok && time.Since(hit.at) < 30*time.Minute {
		s.qCacheMu.Unlock()
		return hit.embedding, nil
	}
	s.qCacheMu.Unlock()

	bodyBytes, _ := json.Marshal(map[string]string{"query": strings.TrimSpace(query)})
	cctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(cctx, http.MethodPost, s.serviceURL+"/vision/embed-text", bytes.NewReader(bodyBytes))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("vision embed-text status %d", resp.StatusCode)
	}
	var out visionEmbedTextResponse
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return nil, err
	}
	if len(out.Embedding) < 256 {
		return nil, fmt.Errorf("short query embedding")
	}

	s.qCacheMu.Lock()
	if len(s.qCache) >= 256 {
		// Evict oldest entries cleanly
		for k, v := range s.qCache {
			if time.Since(v.at) > 15*time.Minute || len(s.qCache) > 200 {
				delete(s.qCache, k)
			}
		}
	}
	s.qCache[normQ] = cachedQueryEmbedding{embedding: out.Embedding, at: time.Now()}
	s.qCacheMu.Unlock()
	return out.Embedding, nil
}

func dotProduct32(a, b []float32) float32 {
	n := len(a)
	if len(b) < n {
		n = len(b)
	}
	var sum float32
	for i := 0; i < n; i++ {
		sum += a[i] * b[i]
	}
	return sum
}

type scoredPhotoID struct {
	id    uuid.UUID
	score float32
}

// SemanticSearchPhotoIDs ranks indexed photos by Multilingual SigLIP cosine similarity + Thai context tag boost.
// Returns matching photo IDs ordered from highest semantic relevance to lowest.
func (s *VisionService) SemanticSearchPhotoIDs(ctx context.Context, query string, maxResults int) []uuid.UUID {
	trimmed := strings.TrimSpace(query)
	if trimmed == "" || s.serviceURL == "" {
		return nil
	}
	// Skip pure photo short code lookups (#IMG-xxxx) — let exact SQL search handle those
	upper := strings.ToUpper(trimmed)
	if strings.HasPrefix(upper, "#IMG-") || strings.HasPrefix(upper, "IMG-") {
		return nil
	}
	if maxResults <= 0 || maxResults > 240 {
		maxResults = 120
	}

	s.mu.RLock()
	vecs := s.vectors
	s.mu.RUnlock()
	if len(vecs) == 0 {
		return nil
	}

	qEmb, err := s.embedQueryText(ctx, trimmed)
	if err != nil || len(qEmb) == 0 {
		return nil
	}

	if len([]rune(trimmed)) > 100 {
		trimmed = string([]rune(trimmed)[:100])
	}
	tokens := strings.Fields(strings.ToLower(trimmed))
	if len(tokens) > 8 {
		tokens = tokens[:8]
	}
	scored := make([]scoredPhotoID, 0, len(vecs))
	var maxSim float32 = -1.0

	for _, item := range vecs {
		sim := dotProduct32(qEmb, item.Embedding)
		if sim > maxSim {
			maxSim = sim
		}
		bonus := float32(0)
		for _, tok := range tokens {
			if len([]rune(tok)) >= 2 && strings.Contains(item.TagsTextLower, tok) {
				bonus += 0.08
			}
		}
		if bonus > 0.24 {
			bonus = 0.24
		}
		scored = append(scored, scoredPhotoID{id: item.PhotoID, score: sim + bonus})
	}

	// Adaptive threshold for SigLIP multilingual cosine similarity:
	// SigLIP cosine similarities typically sit around 0.05..0.24; keep strong relative matches.
	if maxSim < 0.055 {
		return nil
	}
	minScore := maxSim * 0.72
	if minScore < 0.065 {
		minScore = 0.065
	}

	filtered := make([]scoredPhotoID, 0, maxResults)
	for _, sc := range scored {
		if sc.score >= minScore {
			filtered = append(filtered, sc)
		}
	}
	sort.Slice(filtered, func(i, j int) bool {
		return filtered[i].score > filtered[j].score
	})
	if len(filtered) > maxResults {
		filtered = filtered[:maxResults]
	}

	out := make([]uuid.UUID, len(filtered))
	for i, f := range filtered {
		out[i] = f.id
	}
	return out
}

func (s *VisionService) GetPublicStatus(ctx context.Context) (*domain.PublicVisionStatus, error) {
	_, ready := s.checkHealth(ctx)
	indexed, _, _, cats, err := s.repo.GetStats(ctx)
	if err != nil {
		return nil, err
	}
	if cats == nil {
		cats = []domain.VisionCategoryCount{}
	}
	return &domain.PublicVisionStatus{
		Ready:         ready && indexed > 0,
		IndexedPhotos: indexed,
		Categories:    cats,
	}, nil
}

func (s *VisionService) GetAdminOverview(ctx context.Context) (*domain.AdminVisionOverview, error) {
	h, ready := s.checkHealth(ctx)
	indexed, totalReady, failed, cats, err := s.repo.GetStats(ctx)
	if err != nil {
		return nil, err
	}
	if cats == nil {
		cats = []domain.VisionCategoryCount{}
	}
	rem := totalReady - indexed
	if rem < 0 {
		rem = 0
	}
	return &domain.AdminVisionOverview{
		Available:        h.Status != "",
		Ready:            ready,
		Model:            h.Model,
		Device:           h.Device,
		TaxonomySize:     h.TaxonomySize,
		IndexedPhotos:    indexed,
		TotalReadyPhotos: totalReady,
		RemainingPhotos:  rem,
		FailedPhotos:     failed,
		ErrorMessage:     h.Error,
		Categories:       cats,
	}, nil
}

func (s *VisionService) ListAdminPhotos(ctx context.Context, category, status, search string, limit, offset int) (*domain.AdminVisionPhotoList, error) {
	return s.repo.ListAdminPhotos(ctx, s.imgBaseURL, category, status, search, limit, offset)
}

func (s *VisionService) UpdateAdminPhotoContext(ctx context.Context, photoID uuid.UUID, primaryCategory string, tags []domain.VisionTag, sceneSummary string) error {
	if err := s.repo.UpdateManualContext(ctx, photoID, primaryCategory, tags, sceneSummary); err != nil {
		return err
	}
	return s.reloadCache(ctx)
}

func (s *VisionService) RescanPhotoNow(ctx context.Context, photoID uuid.UUID) (*domain.PhotoVisionRecord, error) {
	h, ready := s.checkHealth(ctx)
	if !ready {
		return nil, domain.NewError(http.StatusServiceUnavailable, "VISION_AI_UNAVAILABLE", "ระบบ AI วิเคราะห์ภาพกำลังโหลดโมเดล กรุณารอสักครู่", nil)
	}
	previewPath, err := s.repo.FindPreviewPathByPhotoID(ctx, photoID)
	if err != nil || previewPath == "" {
		return nil, domain.ErrNotFound
	}
	res, err := s.analyzePreviewPath(ctx, previewPath)
	if err != nil {
		_ = s.repo.MarkFailed(ctx, photoID, err.Error())
		return nil, domain.NewError(http.StatusBadGateway, "VISION_ANALYZE_FAILED", "วิเคราะห์ภาพไม่สำเร็จ: "+err.Error(), nil)
	}
	parts := make([]string, 0, len(res.Tags)+3)
	parts = append(parts, res.PrimaryCategory)
	for _, t := range res.Tags {
		parts = append(parts, t.Tag)
	}
	parts = append(parts, res.SceneSummary, res.DominantTone)

	rec := domain.PhotoVisionRecord{
		PhotoID:         photoID,
		ModelVersion:    h.Model,
		PrimaryCategory: res.PrimaryCategory,
		Tags:            res.Tags,
		TagsText:        strings.Join(parts, " "),
		SceneSummary:    res.SceneSummary,
		DominantTone:    res.DominantTone,
		Embedding:       res.Embedding,
		Status:          "indexed",
	}
	if err := s.repo.UpsertIndexed(ctx, rec); err != nil {
		return nil, err
	}
	_ = s.reloadCache(ctx)
	return &rec, nil
}

func (s *VisionService) TriggerRescanMissing(ctx context.Context) (int64, error) {
	resetCount, err := s.repo.ResetFailedForRescan(ctx)
	if err != nil {
		return 0, err
	}
	s.TriggerScanNow()
	return resetCount, nil
}

func (s *VisionService) GetAIUsageAnalytics(ctx context.Context, rangeKey string) (*domain.AIUsageAnalytics, error) {
	return s.repo.GetAIUsageAnalytics(ctx, rangeKey)
}

// SuggestEnglishSlugConcepts uses local Multilingual SigLIP to match a Thai/English event or album title
// against curated English-only slug concepts.
func (s *VisionService) SuggestEnglishSlugConcepts(ctx context.Context, title, kind string) ([]string, bool) {
	if s.serviceURL == "" || strings.TrimSpace(title) == "" {
		return nil, false
	}
	payload, _ := json.Marshal(map[string]string{
		"title": strings.TrimSpace(title),
		"kind":  strings.TrimSpace(kind),
	})
	reqCtx, cancel := context.WithTimeout(ctx, 4*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(reqCtx, http.MethodPost, s.serviceURL+"/vision/suggest-slug", bytes.NewReader(payload))
	if err != nil {
		return nil, false
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, false
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, false
	}
	var out struct {
		Concepts []string `json:"concepts"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 32*1024)).Decode(&out); err != nil {
		return nil, false
	}
	return out.Concepts, len(out.Concepts) > 0
}
