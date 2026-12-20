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
	"math"
	"net/http"
	"os"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/google/uuid"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
)

type VisionService struct {
	repo          *repository.VisionRepo
	serviceURL    string
	internalToken string
	imgBaseURL    string
	httpClient    *http.Client
	log           *slog.Logger

	mu      sync.RWMutex
	vectors []repository.CachedVisionVector

	qCacheMu sync.Mutex
	qCache   map[string]cachedQueryEmbedding

	triggerCh       chan struct{}
	reindexRunning  atomic.Bool
	lastTaxonomyVer atomic.Value // string
}

type cachedQueryEmbedding struct {
	embedding []float32
	at        time.Time
}

type visionHealthPayload struct {
	Status          string `json:"status"`
	Ready           bool   `json:"ready"`
	Device          string `json:"device"`
	Model           string `json:"model"`
	EmbeddingDim    int    `json:"embedding_dim"`
	TaxonomyVersion string `json:"taxonomy_version"`
	TaxonomySize    int    `json:"taxonomy_size"`
	CuratedCount    int    `json:"curated_count"`
	DynamicCount    int    `json:"dynamic_count"`
	Error           string `json:"error"`
}

type visionAnalyzeResponse struct {
	PrimaryCategory   string             `json:"primary_category"`
	CategoryGroup     string             `json:"category_group"`
	IsAutoDiscovered  bool               `json:"is_auto_discovered"`
	PrimaryConfidence float32            `json:"primary_confidence"`
	TaxonomyVersion   string             `json:"taxonomy_version"`
	Tags              []domain.VisionTag `json:"tags"`
	SceneSummary      string             `json:"scene_summary"`
	DominantTone      string             `json:"dominant_tone"`
	Embedding         []float32          `json:"embedding"`
}

type visionAnalyzeBatchResult struct {
	PhotoID           string             `json:"photo_id"`
	PrimaryCategory   string             `json:"primary_category"`
	CategoryGroup     string             `json:"category_group"`
	IsAutoDiscovered  bool               `json:"is_auto_discovered"`
	PrimaryConfidence float32            `json:"primary_confidence"`
	TaxonomyVersion   string             `json:"taxonomy_version"`
	Tags              []domain.VisionTag `json:"tags"`
	TagsText          string             `json:"tags_text"`
	SceneSummary      string             `json:"scene_summary"`
	DominantTone      string             `json:"dominant_tone"`
	Embedding         []float32          `json:"embedding"`
}

type visionAnalyzeBatchResponse struct {
	Results         []visionAnalyzeBatchResult `json:"results"`
	Errors          []struct {
		PhotoID string `json:"photo_id"`
		Error   string `json:"error"`
	} `json:"errors"`
	TaxonomyVersion string `json:"taxonomy_version"`
}

type visionClassifyBatchResult struct {
	PhotoID           string             `json:"photo_id"`
	PrimaryCategory   string             `json:"primary_category"`
	CategoryGroup     string             `json:"category_group"`
	IsAutoDiscovered  bool               `json:"is_auto_discovered"`
	PrimaryConfidence float32            `json:"primary_confidence"`
	TaxonomyVersion   string             `json:"taxonomy_version"`
	Tags              []domain.VisionTag `json:"tags"`
	TagsText          string             `json:"tags_text"`
	SceneSummary      string             `json:"scene_summary"`
}

type visionClassifyBatchResponse struct {
	Results         []visionClassifyBatchResult `json:"results"`
	TaxonomyVersion string                      `json:"taxonomy_version"`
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
	svc := &VisionService{
		repo:          repo,
		serviceURL:    base,
		internalToken: strings.TrimSpace(os.Getenv("AI_INTERNAL_TOKEN")),
		imgBaseURL:    imgBase,
		httpClient:    &http.Client{Timeout: 90 * time.Second},
		log:           log,
		qCache:        make(map[string]cachedQueryEmbedding, 256),
		triggerCh:     make(chan struct{}, 4),
	}
	svc.lastTaxonomyVer.Store("v3_granular_300")
	return svc
}

func (s *VisionService) applyAuthHeader(req *http.Request) {
	if s.internalToken != "" {
		req.Header.Set("X-Internal-AI-Token", s.internalToken)
	}
}

func (s *VisionService) currentTaxonomyVersion() string {
	if v, ok := s.lastTaxonomyVer.Load().(string); ok && strings.TrimSpace(v) != "" {
		return v
	}
	return "v3_granular_300"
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

		ticker := time.NewTicker(8 * time.Second)
		defer ticker.Stop()

		for {
			s.runBackgroundCycle(ctx)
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
	cctx, cancel := context.WithTimeout(ctx, 4*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(cctx, http.MethodGet, s.serviceURL+"/vision/health", nil)
	if err != nil {
		return out, false
	}
	s.applyAuthHeader(req)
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
	if strings.TrimSpace(out.TaxonomyVersion) != "" {
		s.lastTaxonomyVer.Store(strings.TrimSpace(out.TaxonomyVersion))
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
	s.applyAuthHeader(req)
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

func (s *VisionService) analyzePreviewBatch(ctx context.Context, items []repository.UnindexedVisionPhoto) (*visionAnalyzeBatchResponse, error) {
	type reqItem struct {
		PhotoID string `json:"photo_id"`
		RelPath string `json:"rel_path"`
	}
	payload := struct {
		Items []reqItem `json:"items"`
	}{
		Items: make([]reqItem, len(items)),
	}
	for i, it := range items {
		payload.Items[i] = reqItem{PhotoID: it.PhotoID.String(), RelPath: it.PreviewPath}
	}
	bodyBytes, _ := json.Marshal(payload)
	cctx, cancel := context.WithTimeout(ctx, 75*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(cctx, http.MethodPost, s.serviceURL+"/vision/analyze-batch", bytes.NewReader(bodyBytes))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	s.applyAuthHeader(req)
	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return nil, fmt.Errorf("vision analyze-batch status %d: %s", resp.StatusCode, strings.TrimSpace(string(raw)))
	}
	var out visionAnalyzeBatchResponse
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (s *VisionService) classifyEmbeddingBatch(ctx context.Context, items []repository.OutdatedVisionEmbedding) (*visionClassifyBatchResponse, error) {
	type reqItem struct {
		PhotoID   string    `json:"photo_id"`
		Embedding []float32 `json:"embedding"`
	}
	payload := struct {
		Items []reqItem `json:"items"`
	}{
		Items: make([]reqItem, len(items)),
	}
	for i, it := range items {
		payload.Items[i] = reqItem{PhotoID: it.PhotoID.String(), Embedding: it.Embedding}
	}
	bodyBytes, _ := json.Marshal(payload)
	cctx, cancel := context.WithTimeout(ctx, 45*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(cctx, http.MethodPost, s.serviceURL+"/vision/classify-batch", bytes.NewReader(bodyBytes))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	s.applyAuthHeader(req)
	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return nil, fmt.Errorf("vision classify-batch status %d: %s", resp.StatusCode, strings.TrimSpace(string(raw)))
	}
	var out visionClassifyBatchResponse
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return nil, err
	}
	return &out, nil
}

// runBackgroundCycle executes two high-throughput phases:
//  1. Vectorized batch re-classification of outdated taxonomy rows (~5,000 photos/sec)
//  2. GPU FP16 batched image encoding & classification of unindexed photos (16 photos/batch)
func (s *VisionService) runBackgroundCycle(ctx context.Context) {
	health, ready := s.checkHealth(ctx)
	if !ready {
		return
	}

	taxVer := strings.TrimSpace(health.TaxonomyVersion)
	if taxVer == "" {
		taxVer = "v3_granular_300"
	}
	modelVer := strings.TrimSpace(health.Model)
	if modelVer == "" {
		modelVer = "siglip-base-256-multi"
	}

	// Phase A: Fast batch re-classification of existing embeddings on outdated taxonomy
	outdated, err := s.repo.FindOutdatedIndexedPhotos(ctx, taxVer, 300)
	if err != nil {
		s.log.Warn("vision_find_outdated_failed", "err", err)
	} else if len(outdated) > 0 {
		s.reindexRunning.Store(true)
		toneMap := make(map[uuid.UUID]string, len(outdated))
		for _, o := range outdated {
			toneMap[o.PhotoID] = o.DominantTone
		}
		res, err := s.classifyEmbeddingBatch(ctx, outdated)
		if err != nil {
			s.log.Warn("vision_classify_batch_failed", "err", err)
			s.reindexRunning.Store(false)
			return
		}
		updates := make([]repository.ReclassifiedVisionUpdate, 0, len(res.Results))
		for _, r := range res.Results {
			pid, parseErr := uuid.Parse(r.PhotoID)
			if parseErr != nil {
				continue
			}
			tagsText := strings.TrimSpace(r.TagsText)
			if tone := strings.TrimSpace(toneMap[pid]); tone != "" {
				tagsText = strings.TrimSpace(tagsText + " " + tone)
			}
			updates = append(updates, repository.ReclassifiedVisionUpdate{
				PhotoID:           pid,
				TaxonomyVersion:   taxVer,
				PrimaryCategory:   r.PrimaryCategory,
				CategoryGroup:     r.CategoryGroup,
				IsAutoDiscovered:  r.IsAutoDiscovered,
				PrimaryConfidence: r.PrimaryConfidence,
				Tags:              r.Tags,
				TagsText:          tagsText,
				SceneSummary:      r.SceneSummary,
			})
		}
		if err := s.repo.BulkUpdateReclassified(ctx, updates); err != nil {
			s.log.Warn("vision_bulk_reclassify_update_failed", "err", err)
		} else {
			s.log.Info("vision_batch_reclassified", "count", len(updates), "taxonomy", taxVer)
			// Check if we just finished the last outdated chunk; if so, refresh registry & in-memory cache
			if len(outdated) < 300 {
				_ = s.repo.SyncCategoryRegistry(ctx)
				_ = s.reloadCache(ctx)
			}
		}
		s.TriggerScanNow()
		return
	}

	// Phase B: High-throughput GPU FP16 batch indexing of unindexed photos
	pending, err := s.repo.FindUnindexedPhotos(ctx, 16)
	if err != nil {
		s.log.Warn("vision_find_unindexed_failed", "err", err)
		s.reindexRunning.Store(false)
		return
	}
	if len(pending) == 0 {
		if s.reindexRunning.Swap(false) {
			_ = s.repo.SyncCategoryRegistry(ctx)
			_ = s.reloadCache(ctx)
		}
		return
	}

	s.reindexRunning.Store(true)
	batchRes, err := s.analyzePreviewBatch(ctx, pending)
	if err != nil {
		s.log.Warn("vision_analyze_batch_failed", "err", err)
		s.reindexRunning.Store(false)
		return
	}

	for _, e := range batchRes.Errors {
		if pid, perr := uuid.Parse(e.PhotoID); perr == nil {
			_ = s.repo.MarkFailed(ctx, pid, e.Error)
		}
	}

	recs := make([]domain.PhotoVisionRecord, 0, len(batchRes.Results))
	for _, r := range batchRes.Results {
		pid, perr := uuid.Parse(r.PhotoID)
		if perr != nil || len(r.Embedding) < 256 {
			continue
		}
		tagsText := strings.TrimSpace(r.TagsText)
		if tagsText == "" {
			parts := make([]string, 0, len(r.Tags)+4)
			parts = append(parts, r.PrimaryCategory, r.CategoryGroup)
			for _, t := range r.Tags {
				parts = append(parts, t.Tag)
			}
			parts = append(parts, r.SceneSummary, r.DominantTone)
			tagsText = strings.Join(parts, " ")
		}
		recs = append(recs, domain.PhotoVisionRecord{
			PhotoID:           pid,
			ModelVersion:      modelVer,
			TaxonomyVersion:   taxVer,
			PrimaryCategory:   r.PrimaryCategory,
			CategoryGroup:     r.CategoryGroup,
			IsAutoDiscovered:  r.IsAutoDiscovered,
			PrimaryConfidence: r.PrimaryConfidence,
			Tags:              r.Tags,
			TagsText:          tagsText,
			SceneSummary:      r.SceneSummary,
			DominantTone:      r.DominantTone,
			Embedding:         r.Embedding,
		})
	}

	if err := s.repo.BulkUpsertIndexed(ctx, recs); err != nil {
		s.log.Warn("vision_bulk_upsert_failed", "err", err)
	} else if len(recs) > 0 {
		for _, rec := range recs {
			s.upsertCachedVector(repository.CachedVisionVector{
				PhotoID:         rec.PhotoID,
				PrimaryCategory: rec.PrimaryCategory,
				CategoryGroup:   rec.CategoryGroup,
				TagsTextLower:   strings.ToLower(rec.PrimaryCategory + " " + rec.CategoryGroup + " " + rec.TagsText),
				Embedding:       rec.Embedding,
			})
		}
		if len(pending) < 16 {
			_ = s.repo.SyncCategoryRegistry(ctx)
		}
	}

	if len(recs) > 0 || len(batchRes.Errors) > 0 {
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
	s.applyAuthHeader(req)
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
	id       uuid.UUID
	sim      float32
	score    float32
	lexMatch bool
}

// SemanticSearchPhotoIDs ranks indexed photos by Multilingual SigLIP cosine similarity +
// statistical z-score precision filtering + fine-grained Thai/English category & tag match boosts.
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
		maxResults = 150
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
	lowerQ := strings.ToLower(trimmed)
	tokens := strings.Fields(lowerQ)
	if len(tokens) > 8 {
		tokens = tokens[:8]
	}

	scored := make([]scoredPhotoID, len(vecs))
	var maxSim float32 = -1.0
	var sumSim float64
	var sumSq float64

	for i, item := range vecs {
		sim := dotProduct32(qEmb, item.Embedding)
		if sim > maxSim {
			maxSim = sim
		}
		sumSim += float64(sim)
		sumSq += float64(sim) * float64(sim)

		var bonus float32
		lexHit := false
		if len([]rune(lowerQ)) >= 2 {
			if strings.Contains(strings.ToLower(item.PrimaryCategory), lowerQ) {
				bonus += 0.14
				lexHit = true
			} else if strings.Contains(item.TagsTextLower, lowerQ) {
				bonus += 0.10
				lexHit = true
			}
		}
		if len(tokens) > 1 {
			matchedToks := 0
			for _, tok := range tokens {
				if len([]rune(tok)) >= 2 && strings.Contains(item.TagsTextLower, tok) {
					matchedToks++
					bonus += 0.055
				}
			}
			if matchedToks == len(tokens) {
				bonus += 0.06
				lexHit = true
			}
		}
		if bonus > 0.26 {
			bonus = 0.26
		}
		scored[i] = scoredPhotoID{id: item.PhotoID, sim: sim, score: sim + bonus, lexMatch: lexHit}
	}

	// Compute corpus similarity distribution (mean & stddev) for crisp precision thresholding
	n := float64(len(vecs))
	mean := sumSim / n
	variance := (sumSq / n) - (mean * mean)
	if variance < 0 {
		variance = 0
	}
	std := math.Sqrt(variance)

	// Require either a strong semantic match (above z-score + relative peak) or lexical+semantic hit
	if maxSim < 0.062 {
		// Fall back to lexical matches only if query had exact tag/category matches
		lexOnly := make([]scoredPhotoID, 0, maxResults)
		for _, sc := range scored {
			if sc.lexMatch {
				lexOnly = append(lexOnly, sc)
			}
		}
		if len(lexOnly) == 0 {
			return nil
		}
		sort.Slice(lexOnly, func(i, j int) bool { return lexOnly[i].score > lexOnly[j].score })
		if len(lexOnly) > maxResults {
			lexOnly = lexOnly[:maxResults]
		}
		out := make([]uuid.UUID, len(lexOnly))
		for i, f := range lexOnly {
			out[i] = f.id
		}
		return out
	}

	zCut := float32(mean + 1.85*std)
	relCut := maxSim * 0.78
	minSim := zCut
	if relCut > minSim {
		minSim = relCut
	}
	if minSim < 0.078 {
		minSim = 0.078
	}

	filtered := make([]scoredPhotoID, 0, maxResults)
	for _, sc := range scored {
		if sc.sim >= minSim || (sc.lexMatch && sc.score >= minSim) {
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
	indexed, _, _, _, cats, err := s.repo.GetStats(ctx, s.currentTaxonomyVersion())
	if err != nil {
		return nil, err
	}
	if cats == nil {
		cats = []domain.VisionCategoryCount{}
	}
	return &domain.PublicVisionStatus{
		Ready:           ready && indexed > 0,
		IndexedPhotos:   indexed,
		TotalCategories: len(cats),
		Categories:      cats,
	}, nil
}

func (s *VisionService) GetAdminOverview(ctx context.Context) (*domain.AdminVisionOverview, error) {
	h, ready := s.checkHealth(ctx)
	taxVer := strings.TrimSpace(h.TaxonomyVersion)
	if taxVer == "" {
		taxVer = s.currentTaxonomyVersion()
	}
	indexed, totalReady, failed, outdated, cats, err := s.repo.GetStats(ctx, taxVer)
	if err != nil {
		return nil, err
	}
	if cats == nil {
		cats = []domain.VisionCategoryCount{}
	}
	autoDiscovered := 0
	for _, c := range cats {
		if c.IsAutoDiscovered {
			autoDiscovered++
		}
	}
	rem := totalReady - indexed
	if rem < 0 {
		rem = 0
	}
	return &domain.AdminVisionOverview{
		Available:                h.Status != "",
		Ready:                    ready,
		Model:                    h.Model,
		Device:                   h.Device,
		TaxonomyVersion:          taxVer,
		TaxonomySize:             h.TaxonomySize,
		CuratedCount:             h.CuratedCount,
		DynamicCount:             h.DynamicCount,
		IndexedPhotos:            indexed,
		TotalReadyPhotos:         totalReady,
		RemainingPhotos:          rem,
		OutdatedPhotos:           outdated,
		FailedPhotos:             failed,
		ActiveCategoryCount:      len(cats),
		AutoDiscoveredCategories: autoDiscovered,
		ReindexRunning:           s.reindexRunning.Load() || outdated > 0 || rem > 0,
		ErrorMessage:             h.Error,
		Categories:               cats,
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
	parts := make([]string, 0, len(res.Tags)+4)
	parts = append(parts, res.PrimaryCategory, res.CategoryGroup)
	for _, t := range res.Tags {
		parts = append(parts, t.Tag)
	}
	parts = append(parts, res.SceneSummary, res.DominantTone)

	rec := domain.PhotoVisionRecord{
		PhotoID:           photoID,
		ModelVersion:      h.Model,
		TaxonomyVersion:   res.TaxonomyVersion,
		PrimaryCategory:   res.PrimaryCategory,
		CategoryGroup:     res.CategoryGroup,
		IsAutoDiscovered:  res.IsAutoDiscovered,
		PrimaryConfidence: res.PrimaryConfidence,
		Tags:              res.Tags,
		TagsText:          strings.Join(parts, " "),
		SceneSummary:      res.SceneSummary,
		DominantTone:      res.DominantTone,
		Embedding:         res.Embedding,
		Status:            "indexed",
	}
	if err := s.repo.UpsertIndexed(ctx, rec); err != nil {
		return nil, err
	}
	_ = s.repo.SyncCategoryRegistry(ctx)
	s.upsertCachedVector(repository.CachedVisionVector{
		PhotoID:         rec.PhotoID,
		PrimaryCategory: rec.PrimaryCategory,
		CategoryGroup:   rec.CategoryGroup,
		TagsTextLower:   strings.ToLower(rec.PrimaryCategory + " " + rec.CategoryGroup + " " + rec.TagsText),
		Embedding:       rec.Embedding,
	})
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

// TriggerReindexAll schedules a complete catalog re-categorization across every photo in the gallery.
func (s *VisionService) TriggerReindexAll(ctx context.Context, fullReembed bool) (int64, error) {
	affected, err := s.repo.MarkAllOutdatedForReindex(ctx, fullReembed)
	if err != nil {
		return 0, err
	}
	s.reindexRunning.Store(true)
	s.TriggerScanNow()
	return affected, nil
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
	s.applyAuthHeader(req)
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
