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
	"os"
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
	multiAngleConsistencyMin       = float32(0.28)
	defaultFaceSearchLimit         = 150
)

type UploadedFaceFile struct {
	Filename string
	Bytes    []byte
}

type userLockEntry struct {
	mu   sync.Mutex
	refs int
}

type FaceService struct {
	repo          *repository.FaceRepo
	serviceURL    string
	internalToken string
	imgBaseURL    string
	httpClient    *http.Client
	log           *slog.Logger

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
		repo:          repo,
		serviceURL:    base,
		internalToken: strings.TrimSpace(os.Getenv("AI_INTERNAL_TOKEN")),
		imgBaseURL:    imgBase,
		httpClient:    &http.Client{Timeout: 60 * time.Second},
		log:           log,
	}
}

func (s *FaceService) applyAuthHeader(req *http.Request) {
	if s.internalToken != "" {
		req.Header.Set("X-Internal-AI-Token", s.internalToken)
	}
}

func (s *FaceService) Start(ctx context.Context) {
	if s.serviceURL == "" {
		return
	}
	go func() {
		if err := s.reloadCache(ctx); err != nil {
			s.log.Warn("face_cache_initial_load_failed", "err", err)
		}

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
		s.applyAuthHeader(req)
		resp, err := s.httpClient.Do(req)
		if err != nil {
			s.log.Warn("face_index_request_failed", "photo_id", p.ID, "err", err)
			break
		}
		if resp.StatusCode == http.StatusNotFound {
			resp.Body.Close()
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

func (s *FaceService) GetDevModeSetting(ctx context.Context, actorEmail string) (*domain.FaceDevModeSetting, error) {
	if !domain.CanManageFaceDevMode(actorEmail) {
		return nil, domain.NewError(http.StatusForbidden, "FACE_DEV_MODE_FORBIDDEN", "เฉพาะผู้ดูแลระบบหลัก 2 อีเมลที่ได้รับอนุญาตเท่านั้นที่สามารถจัดการโหมดผู้พัฒนา AI ใบหน้าได้", nil)
	}
	enabled, updatedBy, updatedAt, err := s.repo.GetFaceDevMode(ctx)
	if err != nil {
		return nil, err
	}
	return &domain.FaceDevModeSetting{
		Enabled:   enabled,
		CanManage: true,
		UpdatedBy: updatedBy,
		UpdatedAt: updatedAt,
	}, nil
}

func (s *FaceService) SetDevModeSetting(ctx context.Context, actorEmail string, enabled bool) (*domain.FaceDevModeSetting, error) {
	if !domain.CanManageFaceDevMode(actorEmail) {
		return nil, domain.NewError(http.StatusForbidden, "FACE_DEV_MODE_FORBIDDEN", "เฉพาะผู้ดูแลระบบหลัก 2 อีเมลที่ได้รับอนุญาตเท่านั้นที่สามารถปรับโหมดผู้พัฒนา AI ใบหน้าได้", nil)
	}
	updatedAt, err := s.repo.SetFaceDevMode(ctx, enabled, actorEmail)
	if err != nil {
		return nil, err
	}
	s.log.Info("face_dev_mode_updated", "enabled", enabled, "actor", actorEmail)
	return &domain.FaceDevModeSetting{
		Enabled:   enabled,
		CanManage: true,
		UpdatedBy: actorEmail,
		UpdatedAt: updatedAt,
	}, nil
}

func (s *FaceService) GetStatus(ctx context.Context, user *domain.User) (*domain.FaceServiceStatus, error) {
	health, ready := s.checkHealth(ctx)
	indexed, total, totalFaces, err := s.repo.GetIndexingStats(ctx)
	if err != nil {
		return nil, err
	}

	devModeEnabled, _, _, _ := s.repo.GetFaceDevMode(ctx)
	isCouncil := user != nil && domain.IsCouncilFaceAccount(user.Email)
	devModeActive := isCouncil && devModeEnabled

	max7d := domain.FaceMaxChangesPer7Days
	max30d := domain.FaceMaxChangesPer30Days
	if devModeActive {
		max7d = domain.FaceDevMaxChangesPer7Days
		max30d = domain.FaceDevMaxChangesPer30Days
	}

	out := &domain.FaceServiceStatus{
		Available:        ready,
		Provider:         health.Provider,
		Model:            health.Model,
		IndexedPhotos:    indexed,
		TotalPhotos:      total,
		TotalFaces:       totalFaces,
		PolicyVersion:    domain.FacePolicyVersion,
		MaxStrikes:       domain.FaceMaxMismatchStrikes,
		MaxChanges7d:     max7d,
		MaxChanges30d:    max30d,
		IsCouncilAccount: isCouncil,
		DevModeEnabled:   devModeEnabled,
		DevModeActive:    devModeActive,
		FaceLockBypassed: isCouncil,
	}

	if user != nil {
		if consent, err := s.repo.GetActiveConsent(ctx, user.ID); err == nil && consent != nil && consent.BiometricConsented && consent.AgeConfirmed13Plus {
			if consent.PolicyVersion == domain.FacePolicyVersion {
				out.HasConsent = true
				t := consent.AcceptedAt
				out.ConsentAccepted = &t
			} else {
				out.NeedsReconsent = true
			}
		}
		if emb, _, anglesCnt, updatedAt, err := s.repo.GetUserProfileWithAngles(ctx, user.ID); err == nil && len(emb) == domain.FaceEmbeddingDim {
			out.HasSavedProfile = true
			out.SavedAngles = anglesCnt
			out.ProfileUpdated = updatedAt
		}
		if sec, err := s.repo.GetUserSecurity(ctx, user.ID); err == nil && sec != nil {
			out.IsBanned = sec.IsPermanentlyBanned && !isCouncil
			out.BanReason = sec.BanReason
			out.MismatchStrikes = sec.MismatchStrikes
		}
		if c7, c30, nextAt, err := s.repo.GetFaceQuotaUsageWithLimits(ctx, user.ID, max7d, max30d); err == nil {
			out.ChangesLast7d = c7
			out.ChangesLast30d = c30
			out.NextChangeAt = nextAt
		}
		if isCouncil {
			if profiles, err := s.repo.ListNamedProfiles(ctx, user.ID); err == nil {
				out.NamedProfiles = profiles
			}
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

func (s *FaceService) ListNamedProfiles(ctx context.Context, user *domain.User) ([]domain.NamedFaceProfile, error) {
	if user == nil || !domain.IsCouncilFaceAccount(user.Email) {
		return []domain.NamedFaceProfile{}, nil
	}
	return s.repo.ListNamedProfiles(ctx, user.ID)
}

func (s *FaceService) RenameNamedProfile(ctx context.Context, user *domain.User, profileID uuid.UUID, newLabel string) error {
	if user == nil || !domain.IsCouncilFaceAccount(user.Email) {
		return domain.ErrForbidden
	}
	if strings.TrimSpace(newLabel) == "" {
		return domain.NewError(http.StatusBadRequest, "LABEL_REQUIRED", "กรุณาระบุชื่อโปรไฟล์ใบหน้า", nil)
	}
	return s.repo.RenameNamedProfile(ctx, user.ID, profileID, newLabel)
}

func (s *FaceService) DeleteNamedProfile(ctx context.Context, user *domain.User, profileID uuid.UUID) error {
	if user == nil || !domain.IsCouncilFaceAccount(user.Email) {
		return domain.ErrForbidden
	}
	return s.repo.DeleteNamedProfile(ctx, user.ID, profileID)
}

type extractUploadMultiResponse struct {
	AnglesCount         int                         `json:"angles_count"`
	BestDetScore        float32                     `json:"best_det_score"`
	IntraConsistencyMin float32                     `json:"intra_consistency_min"`
	FusedEmbedding      []float32                   `json:"fused_embedding"`
	Angles              []domain.FaceAngleEmbedding `json:"angles"`
	Detail              string                      `json:"detail"`
}

// SearchBySelfieMulti handles 1 to 3 uploaded angle photos (front, left, right),
// enforces standard Face-Lock for normal accounts and Council Dev Mode rules for council@example.org.
func (s *FaceService) SearchBySelfieMulti(
	ctx context.Context,
	user *domain.User,
	files []UploadedFaceFile,
	profileName string,
	profileID *uuid.UUID,
	threshold float32,
	ip string,
) (*domain.FaceSearchResponse, error) {
	if len(files) == 0 {
		return nil, domain.NewError(http.StatusBadRequest, "MISSING_FILE", "กรุณาเลือกรูปภาพใบหน้าอย่างน้อย 1 รูป", nil)
	}
	if len(files) > 3 {
		return nil, domain.NewError(http.StatusBadRequest, "TOO_MANY_FILES", "อัปโหลดได้สูงสุด 3 มุม (หน้าตรง, ด้านซ้าย, ด้านขวา)", nil)
	}

	unlock := s.lockUser(user.ID)
	defer unlock()

	consent, err := s.repo.GetActiveConsent(ctx, user.ID)
	if err != nil {
		return nil, err
	}
	if consent == nil || !consent.BiometricConsented || !consent.AgeConfirmed13Plus || consent.PolicyVersion != domain.FacePolicyVersion {
		return nil, domain.NewError(http.StatusForbidden, "CONSENT_REQUIRED", "มีการอัปเดตนโยบายความปลอดภัย AI (v2) กรุณาอ่านและยืนยันเงื่อนไขใหม่ก่อนใช้งาน", nil)
	}

	isCouncil := domain.IsCouncilFaceAccount(user.Email)
	devModeEnabled, _, _, _ := s.repo.GetFaceDevMode(ctx)
	devModeActive := isCouncil && devModeEnabled

	sec, err := s.repo.GetUserSecurity(ctx, user.ID)
	if err != nil {
		return nil, err
	}
	if !isCouncil && sec.IsPermanentlyBanned {
		return nil, domain.NewError(http.StatusForbidden, "FACE_BANNED", "บัญชีนี้ถูกระงับสิทธิ์การใช้งานระบบ AI ค้นหาใบหน้าถาวร เนื่องจากตรวจพบการนำภาพใบหน้าบุคคลอื่นมาใช้งานเกินกำหนด (4 ครั้ง)", nil)
	}

	max7d := domain.FaceMaxChangesPer7Days
	max30d := domain.FaceMaxChangesPer30Days
	if devModeActive {
		max7d = domain.FaceDevMaxChangesPer7Days
		max30d = domain.FaceDevMaxChangesPer30Days
	}

	hasAnchor := len(sec.AnchorEmbedding) == domain.FaceEmbeddingDim
	priorEnroll, err := s.repo.HasPriorEnrollment(ctx, user.ID)
	if err != nil {
		return nil, err
	}
	// In Dev Mode ON, every new face upload counts against the 10/week & 30/month rate limits.
	// In Normal Mode, changes after initial enrollment count against 1/week & 2/month.
	checkQuota := devModeActive || hasAnchor || priorEnroll
	if checkQuota {
		c7, c30, nextAt, qErr := s.repo.GetFaceQuotaUsageWithLimits(ctx, user.ID, max7d, max30d)
		if qErr != nil {
			return nil, qErr
		}
		if c30 >= max30d {
			msg := fmt.Sprintf("คุณใช้โควตาเปลี่ยน/เพิ่มใบหน้าครบ %d ครั้งภายใน 30 วันแล้ว", max30d)
			if nextAt != nil {
				msg += fmt.Sprintf(" (ทำรายการได้อีกครั้งวันที่ %s)", nextAt.Format("02/01/2006 15:04"))
			}
			return nil, domain.NewError(http.StatusTooManyRequests, "FACE_MONTHLY_LIMIT", msg, nil)
		}
		if c7 >= max7d {
			msg := fmt.Sprintf("คุณใช้โควตาเปลี่ยน/เพิ่มใบหน้าครบ %d ครั้งในสัปดาห์นี้แล้ว", max7d)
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
	for i, f := range files {
		fname := strings.TrimSpace(f.Filename)
		if fname == "" {
			fname = fmt.Sprintf("angle_%d.jpg", i+1)
		}
		part, err := writer.CreateFormFile("files", fname)
		if err != nil {
			return nil, err
		}
		if _, err := part.Write(f.Bytes); err != nil {
			return nil, err
		}
	}
	_ = writer.Close()

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.serviceURL+"/extract-upload-multi", &body)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", writer.FormDataContentType())
	s.applyAuthHeader(req)
	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, domain.NewError(http.StatusServiceUnavailable, "FACE_SERVICE_UNAVAILABLE", "ไม่สามารถเชื่อมต่อหน่วยประมวลผล AI ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง", nil)
	}
	defer resp.Body.Close()

	rawResp, _ := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	var parsed extractUploadMultiResponse
	_ = json.Unmarshal(rawResp, &parsed)

	if resp.StatusCode == http.StatusUnprocessableEntity {
		msg := parsed.Detail
		if msg == "" {
			msg = "ไม่พบใบหน้าที่ชัดเจนในภาพ กรุณาใช้ภาพหน้าตรงและด้านข้างที่มีแสงเพียงพอ"
		}
		return nil, domain.NewError(http.StatusUnprocessableEntity, "NO_FACE_DETECTED", msg, nil)
	}
	if resp.StatusCode != http.StatusOK || len(parsed.FusedEmbedding) != domain.FaceEmbeddingDim {
		return nil, domain.NewError(http.StatusBadGateway, "FACE_EXTRACT_FAILED", fmt.Sprintf("วิเคราะห์ใบหน้าไม่สำเร็จ (HTTP %d)", resp.StatusCode), nil)
	}

	// Ensure all uploaded angles belong to the same person (strict for standard accounts; helpful sanity check)
	if len(parsed.Angles) >= 2 && parsed.IntraConsistencyMin < multiAngleConsistencyMin {
		return nil, domain.NewError(
			http.StatusUnprocessableEntity,
			"FACE_ANGLES_MISMATCH",
			"ภาพทั้งหลายมุมที่อัปโหลดดูเหมือนไม่ใช่บุคคลเดียวกัน กรุณาใช้ภาพหน้าตรง ด้านซ้าย และด้านขวาของคนเดียวกันครับ",
			nil,
		)
	}

	fusedVec := normalizeVec(parsed.FusedEmbedding)
	angleVecs := make([][]float32, 0, len(parsed.Angles)+1)
	angleVecs = append(angleVecs, fusedVec)
	for _, a := range parsed.Angles {
		if len(a.Embedding) == domain.FaceEmbeddingDim {
			angleVecs = append(angleVecs, normalizeVec(a.Embedding))
		}
	}

	// Anti-Stalking Identity Verification: strictly enforced for all accounts EXCEPT council@example.org
	var simToAnchor float32 = 1.0
	if !isCouncil && hasAnchor {
		// Compare best similarity across fused + front angle against anchor
		simToAnchor = dotProduct(fusedVec, sec.AnchorEmbedding)
		for _, av := range angleVecs[1:] {
			if s2 := dotProduct(av, sec.AnchorEmbedding); s2 > simToAnchor {
				simToAnchor = s2
			}
		}
		if simToAnchor < ownerFaceIdentityThreshold {
			strikes, banned, strikeErr := s.repo.RecordMismatchStrike(ctx, user.ID, simToAnchor, ip)
			if strikeErr != nil {
				s.log.Error("face_mismatch_strike_record_failed", "user_id", user.ID, "err", strikeErr)
			}
			s.log.Warn("face_identity_mismatch", "user_id", user.ID, "similarity", simToAnchor, "strikes", strikes, "banned", banned, "ip", ip)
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

	var savedProfileID, savedProfileLabel string
	if devModeActive {
		// Developer Mode ON for council@example.org: save as named multi-face profile!
		saved, err := s.repo.SaveNamedProfile(ctx, user.ID, profileID, profileName, fusedVec, parsed.Angles, parsed.BestDetScore, ip)
		if err != nil {
			return nil, err
		}
		savedProfileID = saved.ID.String()
		savedProfileLabel = saved.Label
	} else {
		// Standard users (with Face-Lock) OR council@example.org with Dev Mode OFF (no Face-Lock anchor)
		eventType := "enroll"
		if hasAnchor || (isCouncil && priorEnroll) {
			eventType = "update_ok"
		} else if priorEnroll {
			eventType = "reenroll"
		}
		setAnchor := !isCouncil && !hasAnchor
		if err := s.repo.UpsertAnchorAndProfile(ctx, user.ID, fusedVec, parsed.Angles, parsed.BestDetScore, setAnchor, eventType, ip, simToAnchor); err != nil {
			return nil, err
		}
	}

	res, err := s.searchEmbeddings(ctx, angleVecs, threshold, defaultFaceSearchLimit)
	if err != nil {
		return nil, err
	}
	res.ProfileSaved = true
	res.AnglesUsed = parsed.AnglesCount
	res.ProfileID = savedProfileID
	res.ProfileLabel = savedProfileLabel
	res.SearchMs = time.Since(started).Milliseconds()
	return res, nil
}

func (s *FaceService) SearchBySavedProfile(ctx context.Context, user *domain.User, profileID *uuid.UUID, threshold float32) (*domain.FaceSearchResponse, error) {
	consent, err := s.repo.GetActiveConsent(ctx, user.ID)
	if err != nil {
		return nil, err
	}
	if consent == nil || !consent.BiometricConsented || !consent.AgeConfirmed13Plus || consent.PolicyVersion != domain.FacePolicyVersion {
		return nil, domain.NewError(http.StatusForbidden, "CONSENT_REQUIRED", "มีการอัปเดตนโยบายความปลอดภัย AI (v2) กรุณาอ่านและยืนยันเงื่อนไขใหม่ก่อนใช้งาน", nil)
	}
	isCouncil := domain.IsCouncilFaceAccount(user.Email)
	sec, err := s.repo.GetUserSecurity(ctx, user.ID)
	if err != nil {
		return nil, err
	}
	if !isCouncil && sec != nil && sec.IsPermanentlyBanned {
		return nil, domain.NewError(http.StatusForbidden, "FACE_BANNED", "บัญชีนี้ถูกระงับสิทธิ์การใช้งานระบบ AI ค้นหาใบหน้าถาวร", nil)
	}

	started := time.Now()
	var queryVecs [][]float32
	var anglesUsed int
	var pID, pLabel string

	if profileID != nil && *profileID != uuid.Nil && isCouncil {
		named, err := s.repo.GetNamedProfile(ctx, user.ID, *profileID)
		if err != nil {
			return nil, err
		}
		if named == nil || len(named.Embedding) != domain.FaceEmbeddingDim {
			return nil, domain.NewError(http.StatusNotFound, "NAMED_PROFILE_NOT_FOUND", "ไม่พบโปรไฟล์ใบหน้าที่เลือก", nil)
		}
		queryVecs = append(queryVecs, normalizeVec(named.Embedding))
		for _, a := range named.AngleEmbeddings {
			if len(a.Embedding) == domain.FaceEmbeddingDim {
				queryVecs = append(queryVecs, normalizeVec(a.Embedding))
			}
		}
		anglesUsed = named.AnglesCount
		pID = named.ID.String()
		pLabel = named.Label
	} else {
		emb, angles, cnt, _, err := s.repo.GetUserProfileWithAngles(ctx, user.ID)
		if err != nil {
			return nil, err
		}
		if len(emb) != domain.FaceEmbeddingDim {
			return nil, domain.NewError(http.StatusNotFound, "NO_SAVED_PROFILE", "ยังไม่ได้ลงทะเบียนใบหน้า กรุณาอัปโหลดภาพใบหน้า (1-3 มุม) เพื่อเริ่มต้น", nil)
		}
		queryVecs = append(queryVecs, normalizeVec(emb))
		for _, a := range angles {
			if len(a.Embedding) == domain.FaceEmbeddingDim {
				queryVecs = append(queryVecs, normalizeVec(a.Embedding))
			}
		}
		anglesUsed = cnt
	}

	res, err := s.searchEmbeddings(ctx, queryVecs, threshold, defaultFaceSearchLimit)
	if err != nil {
		return nil, err
	}
	res.ProfileSaved = true
	res.AnglesUsed = anglesUsed
	res.ProfileID = pID
	res.ProfileLabel = pLabel
	res.SearchMs = time.Since(started).Milliseconds()
	return res, nil
}

// similarityToConfidencePct maps ArcFace cosine similarity into an intuitive probability % (0..99).
func similarityToConfidencePct(sim float32) int {
	if sim <= 0.30 {
		return int(math.Max(0, math.Round(float64(sim)*160)))
	}
	// Smooth monotonic mapping: 0.42 -> 73%, 0.50 -> 83%, 0.60 -> 91%, 0.70 -> 96%, 0.80+ -> 99%
	x := float64(sim-0.42) * 5.8
	prob := 0.73 + 0.26*(1.0/(1.0+math.Exp(-x))-0.5)*2.0
	if sim < 0.42 {
		prob = 0.55 + (float64(sim)-0.30)/(0.12)*0.18
	}
	pct := int(math.Round(prob * 100.0))
	if pct < 50 {
		pct = 50
	}
	if pct > 99 {
		pct = 99
	}
	return pct
}

// searchEmbeddings matches every gallery face against the fused centroid + all enrolled side/front angles.
func (s *FaceService) searchEmbeddings(ctx context.Context, queryVecs [][]float32, threshold float32, limit int) (*domain.FaceSearchResponse, error) {
	if threshold <= 0.25 || threshold > 0.85 {
		threshold = defaultFaceSimilarityThreshold
	}
	if limit <= 0 || limit > 240 {
		limit = defaultFaceSearchLimit
	}
	if len(queryVecs) == 0 {
		return &domain.FaceSearchResponse{Matches: []domain.FaceSearchMatch{}}, nil
	}

	s.mu.RLock()
	snapshot := s.faces
	s.mu.RUnlock()

	type bestHit struct {
		sim  float32
		face domain.PhotoFaceRecord
	}
	byPhoto := make(map[uuid.UUID]bestHit)

	fused := queryVecs[0]
	angles := queryVecs[1:]

	for _, rec := range snapshot {
		bestSim := dotProduct(fused, rec.Embedding)
		for _, av := range angles {
			if sAngle := dotProduct(av, rec.Embedding) * 0.97; sAngle > bestSim {
				bestSim = sAngle
			}
		}
		if bestSim < threshold {
			continue
		}
		if prev, ok := byPhoto[rec.PhotoID]; !ok || bestSim > prev.sim {
			byPhoto[rec.PhotoID] = bestHit{sim: bestSim, face: rec}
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
			Photo:         card,
			Similarity:    float32(math.Round(float64(h.sim)*1000) / 1000),
			ConfidencePct: similarityToConfidencePct(h.sim),
			BBoxX:         h.face.BBoxX,
			BBoxY:         h.face.BBoxY,
			BBoxW:         h.face.BBoxW,
			BBoxH:         h.face.BBoxH,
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
