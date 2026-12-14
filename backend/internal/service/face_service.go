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
	"mime/multipart"
	"net/http"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
)

const (
	defaultFaceSimilarityThreshold = float32(0.42)
	ownerFaceIdentityThreshold     = float32(0.35)
	defaultFaceSearchLimit         = 120
)

type userLockEntry struct {
	mu   sync.Mutex
	refs int
}

type FaceService struct {
	repo       *repository.FaceRepo
	serviceURL string
	imgBaseURL string
	httpClient *http.Client
	log        *slog.Logger

	mu    sync.RWMutex
	faces []domain.PhotoFaceRecord

	userLocksMu sync.Mutex
	userLocks   map[uuid.UUID]*userLockEntry
}

func (s *FaceService) lockUser(userID uuid.UUID) func() {
	s.userLocksMu.Lock()
	if s.userLocks == nil {
		s.userLocks = make(map[uuid.UUID]*userLockEntry)
	}
	entry, ok := s.userLocks[userID]
	if !ok {
		entry = &userLockEntry{}
		s.userLocks[userID] = entry
	}
	entry.refs++
	s.userLocksMu.Unlock()

	entry.mu.Lock()
	return func() {
		entry.mu.Unlock()
		s.userLocksMu.Lock()
		entry.refs--
		if entry.refs <= 0 {
			delete(s.userLocks, userID)
		}
		s.userLocksMu.Unlock()
	}
}

func NewFaceService(repo *repository.FaceRepo, serviceURL, imgHost string, log *slog.Logger) *FaceService {
	base := strings.TrimRight(strings.TrimSpace(serviceURL), "/")
	imgBase := strings.TrimRight(strings.TrimSpace(imgHost), "/")
	if imgBase != "" && !strings.HasPrefix(imgBase, "http://") && !strings.HasPrefix(imgBase, "https://") {
		imgBase = "https://" + imgBase
	}
	return &FaceService{
		repo:       repo,
		serviceURL: base,
		imgBaseURL: imgBase,
		httpClient: &http.Client{Timeout: 45 * time.Second},
		log:        log,
	}
}

func (s *FaceService) Start(ctx context.Context) {
	if s.serviceURL == "" {
		return
	}
	go func() {
		// Load existing indexed faces into memory
		if err := s.reloadCache(ctx); err != nil {
			s.log.Warn("face_cache_initial_load_failed", "err", err)
		}

		// Short delay so scphoto_face finishes preloading InsightFace on GPU
		select {
		case <-ctx.Done():
			return
		case <-time.After(10 * time.Second):
		}

		ticker := time.NewTicker(12 * time.Second)
		defer ticker.Stop()

		for {
			s.indexPendingBatch(ctx)
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
			}
		}
	}()
}

func (s *FaceService) EvictPhotos(ids ...uuid.UUID) {
	if len(ids) == 0 {
		return
	}
	removeSet := make(map[uuid.UUID]struct{}, len(ids))
	for _, id := range ids {
		removeSet[id] = struct{}{}
	}
	s.mu.Lock()
	kept := s.faces[:0]
	for _, rec := range s.faces {
		if _, drop := removeSet[rec.PhotoID]; !drop {
			kept = append(kept, rec)
		}
	}
	s.faces = kept
	s.mu.Unlock()
}

func (s *FaceService) reloadCache(ctx context.Context) error {
	all, err := s.repo.LoadAllActiveFaces(ctx)
	if err != nil {
		return err
	}
	s.mu.Lock()
	s.faces = all
	s.mu.Unlock()
	s.log.Info("face_index_loaded", "faces", len(all))
	return nil
}

type faceHealthPayload struct {
	Status   string `json:"status"`
	Ready    bool   `json:"ready"`
	Provider string `json:"provider"`
	Model    string `json:"model"`
}

func (s *FaceService) checkHealth(ctx context.Context) (faceHealthPayload, bool) {
	var out faceHealthPayload
	if s.serviceURL == "" {
		return out, false
	}
	cctx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(cctx, http.MethodGet, s.serviceURL+"/health", nil)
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

type extractPathResponse struct {
	Width  int `json:"width"`
	Height int `json:"height"`
	Faces  []struct {
		FaceIndex int16     `json:"face_index"`
		BBoxX     float32   `json:"bbox_x"`
		BBoxY     float32   `json:"bbox_y"`
		BBoxW     float32   `json:"bbox_w"`
		BBoxH     float32   `json:"bbox_h"`
		DetScore  float32   `json:"det_score"`
		Embedding []float32 `json:"embedding"`
	} `json:"faces"`
}

func (s *FaceService) indexPendingBatch(ctx context.Context) {
	_, ready := s.checkHealth(ctx)
	if !ready {
		return
	}
	pending, err := s.repo.ListUnindexedPhotos(ctx, 24)
	if err != nil || len(pending) == 0 {
		return
	}

	var newlyAdded []domain.PhotoFaceRecord
	indexedCount := 0

	for _, p := range pending {
		if ctx.Err() != nil {
			return
		}
		payload, _ := json.Marshal(map[string]string{"rel_path": p.PreviewRel})
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.serviceURL+"/extract-path", bytes.NewReader(payload))
		if err != nil {
			continue
		}
		req.Header.Set("Content-Type", "application/json")
		resp, err := s.httpClient.Do(req)
		if err != nil {
			s.log.Warn("face_index_request_failed", "photo_id", p.ID, "err", err)
			break
		}
		if resp.StatusCode == http.StatusNotFound {
			resp.Body.Close()
			// Mark as indexed with 0 faces so we don't retry missing previews forever
			_ = s.repo.SavePhotoFaces(ctx, p.ID, nil)
			continue
		}
		if resp.StatusCode != http.StatusOK {
			resp.Body.Close()
			continue
		}
		var parsed extractPathResponse
		err = json.NewDecoder(resp.Body).Decode(&parsed)
		resp.Body.Close()
		if err != nil {
			continue
		}

		records := make([]domain.PhotoFaceRecord, 0, len(parsed.Faces))
		for _, f := range parsed.Faces {
			if len(f.Embedding) != domain.FaceEmbeddingDim {
				continue
			}
			records = append(records, domain.PhotoFaceRecord{
				PhotoID:   p.ID,
				FaceIndex: f.FaceIndex,
				BBoxX:     f.BBoxX,
				BBoxY:     f.BBoxY,
				BBoxW:     f.BBoxW,
				BBoxH:     f.BBoxH,
				DetScore:  f.DetScore,
				Embedding: normalizeVec(f.Embedding),
			})
		}

		if err := s.repo.SavePhotoFaces(ctx, p.ID, records); err != nil {
			s.log.Warn("face_index_save_failed", "photo_id", p.ID, "err", err)
			continue
		}
		newlyAdded = append(newlyAdded, records...)
		indexedCount++
	}

	if len(newlyAdded) > 0 {
		s.mu.Lock()
		s.faces = append(s.faces, newlyAdded...)
		s.mu.Unlock()
	}
	if indexedCount > 0 {
		s.log.Info("face_index_batch_complete", "photos", indexedCount, "faces_detected", len(newlyAdded))
	}
}

func (s *FaceService) GetStatus(ctx context.Context, userID *uuid.UUID) (*domain.FaceServiceStatus, error) {
	health, ready := s.checkHealth(ctx)
	indexed, total, totalFaces, err := s.repo.GetIndexingStats(ctx)
	if err != nil {
		return nil, err
	}
	out := &domain.FaceServiceStatus{
		Available:     ready,
		Provider:      health.Provider,
		Model:         health.Model,
		IndexedPhotos: indexed,
		TotalPhotos:   total,
		TotalFaces:    totalFaces,
		PolicyVersion: domain.FacePolicyVersion,
		MaxStrikes:    domain.FaceMaxMismatchStrikes,
		MaxChanges7d:  domain.FaceMaxChangesPer7Days,
		MaxChanges30d: domain.FaceMaxChangesPer30Days,
	}
	if userID != nil {
		if consent, err := s.repo.GetActiveConsent(ctx, *userID); err == nil && consent != nil && consent.BiometricConsented && consent.AgeConfirmed13Plus {
			if consent.PolicyVersion == domain.FacePolicyVersion {
				out.HasConsent = true
				t := consent.AcceptedAt
				out.ConsentAccepted = &t
			} else {
				// User consented to an older policy version — require explicit re-consent
				out.NeedsReconsent = true
			}
		}
		if emb, updatedAt, err := s.repo.GetUserProfile(ctx, *userID); err == nil && len(emb) == domain.FaceEmbeddingDim {
			out.HasSavedProfile = true
			out.ProfileUpdated = updatedAt
		}
		if sec, err := s.repo.GetUserSecurity(ctx, *userID); err == nil && sec != nil {
			out.IsBanned = sec.IsPermanentlyBanned
			out.BanReason = sec.BanReason
			out.MismatchStrikes = sec.MismatchStrikes
		}
		if c7, c30, nextAt, err := s.repo.GetFaceQuotaUsage(ctx, *userID); err == nil {
			out.ChangesLast7d = c7
			out.ChangesLast30d = c30
			out.NextChangeAt = nextAt
		}
	}
	return out, nil
}

func (s *FaceService) RecordConsent(ctx context.Context, userID uuid.UUID, age13Plus, guardianAck, biometricOK bool, ip, ua string) (*domain.UserFaceConsent, error) {
	if !age13Plus || !guardianAck || !biometricOK {
		return nil, domain.NewError(http.StatusBadRequest, "CONSENT_INCOMPLETE", "กรุณายืนยันเงื่อนไขอายุและให้ความยินยอมด้านข้อมูลชีวภาพให้ครบถ้วนก่อนใช้งาน", nil)
	}
	return s.repo.RecordConsent(ctx, domain.UserFaceConsent{
		UserID:               userID,
		PolicyVersion:        domain.FacePolicyVersion,
		AgeConfirmed13Plus:   age13Plus,
		GuardianAcknowledged: guardianAck,
		BiometricConsented:   biometricOK,
		IPAddress:            ip,
		UserAgent:            ua,
	})
}

func (s *FaceService) RevokeAndDeleteProfile(ctx context.Context, userID uuid.UUID, ip string) error {
	unlock := s.lockUser(userID)
	defer unlock()
	return s.repo.RevokeConsentAndDeleteProfile(ctx, userID, ip)
}

func (s *FaceService) AdminUnban(ctx context.Context, userID uuid.UUID, ip string) error {
	return s.repo.AdminUnbanAndReset(ctx, userID, ip)
}

type extractUploadResponse struct {
	FacesFound int       `json:"faces_found"`
	DetScore   float32   `json:"det_score"`
	Embedding  []float32 `json:"embedding"`
	Detail     string    `json:"detail"`
}

func (s *FaceService) SearchBySelfie(ctx context.Context, userID uuid.UUID, filename string, imageBytes []byte, _ bool, threshold float32, ip string) (*domain.FaceSearchResponse, error) {
	// Serialize per-user biometric enrollment/update requests to eliminate TOCTOU race conditions
	unlock := s.lockUser(userID)
	defer unlock()

	consent, err := s.repo.GetActiveConsent(ctx, userID)
	if err != nil {
		return nil, err
	}
	if consent == nil || !consent.BiometricConsented || !consent.AgeConfirmed13Plus || consent.PolicyVersion != domain.FacePolicyVersion {
		return nil, domain.NewError(http.StatusForbidden, "CONSENT_REQUIRED", "มีการอัปเดตนโยบายความปลอดภัย AI (v2) กรุณาอ่านและยืนยันเงื่อนไขใหม่ก่อนใช้งาน", nil)
	}

	sec, err := s.repo.GetUserSecurity(ctx, userID)
	if err != nil {
		return nil, err
	}
	if sec.IsPermanentlyBanned {
		return nil, domain.NewError(http.StatusForbidden, "FACE_BANNED", "บัญชีนี้ถูกระงับสิทธิ์การใช้งานระบบ AI ค้นหาใบหน้าถาวร เนื่องจากตรวจพบการนำภาพใบหน้าบุคคลอื่นมาใช้งานเกินกำหนด (4 ครั้ง)", nil)
	}

	// Check weekly (1/7d) and monthly (2/30d) change quotas BEFORE allowing an update or re-enrollment (fail-closed)
	hasAnchor := len(sec.AnchorEmbedding) == domain.FaceEmbeddingDim
	priorEnroll, err := s.repo.HasPriorEnrollment(ctx, userID)
	if err != nil {
		return nil, err
	}
	isChange := hasAnchor || priorEnroll
	if isChange {
		c7, c30, nextAt, qErr := s.repo.GetFaceQuotaUsage(ctx, userID)
		if qErr != nil {
			return nil, qErr
		}
		if c30 >= domain.FaceMaxChangesPer30Days {
			msg := "คุณเปลี่ยนหรือลบและลงทะเบียนใบหน้าใหม่ครบโควตา 2 ครั้งภายใน 30 วันแล้ว"
			if nextAt != nil {
				msg += fmt.Sprintf(" (ทำรายการได้อีกครั้งวันที่ %s)", nextAt.Format("02/01/2006 15:04"))
			}
			return nil, domain.NewError(http.StatusTooManyRequests, "FACE_MONTHLY_LIMIT", msg, nil)
		}
		if c7 >= domain.FaceMaxChangesPer7Days {
			msg := "คุณเปลี่ยนหรือลบข้อมูลใบหน้าไปแล้วในสัปดาห์นี้ (จำกัดสัปดาห์ละ 1 ครั้ง)"
			if nextAt != nil {
				msg += fmt.Sprintf(" ทำรายการได้อีกครั้งวันที่ %s", nextAt.Format("02/01/2006 15:04"))
			}
			return nil, domain.NewError(http.StatusTooManyRequests, "FACE_WEEKLY_LIMIT", msg, nil)
		}
	}

	if s.serviceURL == "" {
		return nil, domain.NewError(http.StatusServiceUnavailable, "FACE_SERVICE_UNAVAILABLE", "ระบบ AI ค้นหาใบหน้ายังไม่พร้อมใช้งานในขณะนี้", nil)
	}

	started := time.Now()
	var body bytes.Buffer
	writer := multipart.NewWriter(&body)
	part, err := writer.CreateFormFile("file", filename)
	if err != nil {
		return nil, err
	}
	if _, err := part.Write(imageBytes); err != nil {
		return nil, err
	}
	_ = writer.Close()

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.serviceURL+"/extract-upload", &body)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", writer.FormDataContentType())
	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, domain.NewError(http.StatusServiceUnavailable, "FACE_SERVICE_UNAVAILABLE", "ไม่สามารถเชื่อมต่อหน่วยประมวลผล AI ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง", nil)
	}
	defer resp.Body.Close()

	rawResp, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	var parsed extractUploadResponse
	_ = json.Unmarshal(rawResp, &parsed)

	if resp.StatusCode == http.StatusUnprocessableEntity {
		msg := parsed.Detail
		if msg == "" {
			msg = "ไม่พบใบหน้าที่ชัดเจนในภาพ กรุณาใช้ภาพหน้าตรงที่มีแสงเพียงพอ"
		}
		return nil, domain.NewError(http.StatusUnprocessableEntity, "NO_FACE_DETECTED", msg, nil)
	}
	if resp.StatusCode != http.StatusOK || len(parsed.Embedding) != domain.FaceEmbeddingDim {
		return nil, domain.NewError(http.StatusBadGateway, "FACE_EXTRACT_FAILED", fmt.Sprintf("วิเคราะห์ใบหน้าไม่สำเร็จ (HTTP %d)", resp.StatusCode), nil)
	}

	queryVec := normalizeVec(parsed.Embedding)

	// Anti-Stalking Identity Verification: compare new photo against account's Anchor Face
	var simToAnchor float32 = 1.0
	if hasAnchor {
		simToAnchor = dotProduct(queryVec, sec.AnchorEmbedding)
		if simToAnchor < ownerFaceIdentityThreshold {
			strikes, banned, strikeErr := s.repo.RecordMismatchStrike(ctx, userID, simToAnchor, ip)
			if strikeErr != nil {
				s.log.Error("face_mismatch_strike_record_failed", "user_id", userID, "err", strikeErr)
			}
			s.log.Warn("face_identity_mismatch", "user_id", userID, "similarity", simToAnchor, "strikes", strikes, "banned", banned, "ip", ip)
			if banned {
				return nil, domain.NewError(
					http.StatusForbidden,
					"FACE_BANNED",
					"ตรวจพบการนำภาพใบหน้าบุคคลอื่นมาใช้งานครบ 4 ครั้ง บัญชีนี้ถูกระงับสิทธิ์ระบบ AI ค้นหาใบหน้าถาวรแล้ว",
					map[string]any{"strikes": strikes, "max_strikes": domain.FaceMaxMismatchStrikes, "banned": true},
				)
			}
			return nil, domain.NewError(
				http.StatusForbidden,
				"FACE_MISMATCH",
				fmt.Sprintf("ตรวจพบว่าภาพนี้ไม่ตรงกับใบหน้าเจ้าของบัญชี (เตือนครั้งที่ %d/%d) ห้ามนำภาพบุคคลอื่นมาใช้งาน หากเกิน %d ครั้งระบบจะแบนสิทธิ์ AI ถาวร", strikes, domain.FaceMaxMismatchStrikes, domain.FaceMaxMismatchStrikes),
				map[string]any{"strikes": strikes, "max_strikes": domain.FaceMaxMismatchStrikes, "banned": false},
			)
		}
	}

	// Face-Lock: Always lock/save verified owner face profile and record audit event
	eventType := "enroll"
	if hasAnchor {
		eventType = "update_ok"
	} else if priorEnroll {
		eventType = "reenroll"
	}
	if err := s.repo.UpsertAnchorAndProfile(ctx, userID, queryVec, parsed.DetScore, !hasAnchor, eventType, ip, simToAnchor); err != nil {
		return nil, err
	}

	res, err := s.searchEmbedding(ctx, queryVec, threshold, defaultFaceSearchLimit)
	if err != nil {
		return nil, err
	}
	res.ProfileSaved = true
	res.SearchMs = time.Since(started).Milliseconds()
	return res, nil
}

func (s *FaceService) SearchBySavedProfile(ctx context.Context, userID uuid.UUID, threshold float32) (*domain.FaceSearchResponse, error) {
	consent, err := s.repo.GetActiveConsent(ctx, userID)
	if err != nil {
		return nil, err
	}
	if consent == nil || !consent.BiometricConsented || !consent.AgeConfirmed13Plus || consent.PolicyVersion != domain.FacePolicyVersion {
		return nil, domain.NewError(http.StatusForbidden, "CONSENT_REQUIRED", "มีการอัปเดตนโยบายความปลอดภัย AI (v2) กรุณาอ่านและยืนยันเงื่อนไขใหม่ก่อนใช้งาน", nil)
	}
	sec, err := s.repo.GetUserSecurity(ctx, userID)
	if err != nil {
		return nil, err
	}
	if sec != nil && sec.IsPermanentlyBanned {
		return nil, domain.NewError(http.StatusForbidden, "FACE_BANNED", "บัญชีนี้ถูกระงับสิทธิ์การใช้งานระบบ AI ค้นหาใบหน้าถาวร", nil)
	}
	started := time.Now()
	emb, _, err := s.repo.GetUserProfile(ctx, userID)
	if err != nil {
		return nil, err
	}
	if len(emb) != domain.FaceEmbeddingDim {
		return nil, domain.NewError(http.StatusNotFound, "NO_SAVED_PROFILE", "ยังไม่ได้ลงทะเบียนใบหน้าเจ้าของบัญชี กรุณาอัปโหลดภาพหน้าตรงของตนเองเพื่อเริ่มต้น", nil)
	}
	res, err := s.searchEmbedding(ctx, emb, threshold, defaultFaceSearchLimit)
	if err != nil {
		return nil, err
	}
	res.ProfileSaved = true
	res.SearchMs = time.Since(started).Milliseconds()
	return res, nil
}

func (s *FaceService) searchEmbedding(ctx context.Context, queryVec []float32, threshold float32, limit int) (*domain.FaceSearchResponse, error) {
	if threshold <= 0.25 || threshold > 0.85 {
		threshold = defaultFaceSimilarityThreshold
	}
	if limit <= 0 || limit > 200 {
		limit = defaultFaceSearchLimit
	}

	s.mu.RLock()
	snapshot := s.faces
	s.mu.RUnlock()

	type bestHit struct {
		sim  float32
		face domain.PhotoFaceRecord
	}
	byPhoto := make(map[uuid.UUID]bestHit)

	for _, rec := range snapshot {
		sim := dotProduct(queryVec, rec.Embedding)
		if sim < threshold {
			continue
		}
		if prev, ok := byPhoto[rec.PhotoID]; !ok || sim > prev.sim {
			byPhoto[rec.PhotoID] = bestHit{sim: sim, face: rec}
		}
	}

	ranked := make([]bestHit, 0, len(byPhoto))
	for _, h := range byPhoto {
		ranked = append(ranked, h)
	}
	sort.Slice(ranked, func(i, j int) bool {
		return ranked[i].sim > ranked[j].sim
	})
	if len(ranked) > limit {
		ranked = ranked[:limit]
	}

	ids := make([]uuid.UUID, 0, len(ranked))
	for _, h := range ranked {
		ids = append(ids, h.face.PhotoID)
	}

	cards, err := s.repo.FetchPhotoCardsByIDs(ctx, ids, s.imgBaseURL)
	if err != nil {
		return nil, err
	}

	matches := make([]domain.FaceSearchMatch, 0, len(ranked))
	for _, h := range ranked {
		card, ok := cards[h.face.PhotoID]
		if !ok {
			continue
		}
		matches = append(matches, domain.FaceSearchMatch{
			Photo:      card,
			Similarity: float32(math.Round(float64(h.sim)*1000) / 1000),
			BBoxX:      h.face.BBoxX,
			BBoxY:      h.face.BBoxY,
			BBoxW:      h.face.BBoxW,
			BBoxH:      h.face.BBoxH,
		})
	}

	indexed, total, _, _ := s.repo.GetIndexingStats(ctx)
	return &domain.FaceSearchResponse{
		Matches:       matches,
		TotalMatches:  len(matches),
		IndexedPhotos: indexed,
		TotalPhotos:   total,
	}, nil
}

func normalizeVec(v []float32) []float32 {
	var sum float64
	for _, x := range v {
		sum += float64(x) * float64(x)
	}
	norm := float32(math.Sqrt(sum))
	out := make([]float32, len(v))
	if norm > 1e-8 {
		for i, x := range v {
			out[i] = x / norm
		}
		return out
	}
	copy(out, v)
	return out
}

func dotProduct(a, b []float32) float32 {
	if len(a) != len(b) {
		return 0
	}
	var sum float32
	for i := range a {
		sum += a[i] * b[i]
	}
	return sum
}
