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
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/Choke7850/sc-gallery-oss/internal/config"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/integrations"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
	"github.com/Choke7850/sc-gallery-oss/internal/security"
)

type cachedAuthSession struct {
	sess      domain.Session
	user      domain.User
	expiresAt time.Time
}

type AuthService struct {
	cfg      *config.Config
	users    *repository.UserRepo
	sessions *repository.SessionRepo
	audits   *repository.AuditRepo
	google   *integrations.GoogleOAuthClient
	notifs   *NotificationService

	cacheMu      sync.RWMutex
	sessionCache map[string]cachedAuthSession
}

func NewAuthService(cfg *config.Config, users *repository.UserRepo, sessions *repository.SessionRepo, audits *repository.AuditRepo, google *integrations.GoogleOAuthClient, notifs *NotificationService) *AuthService {
	return &AuthService{
		cfg:          cfg,
		users:        users,
		sessions:     sessions,
		audits:       audits,
		google:       google,
		notifs:       notifs,
		sessionCache: make(map[string]cachedAuthSession),
	}
}

type oauthStatePayload struct {
	State       string `json:"st"`
	Nonce       string `json:"no"`
	Verifier    string `json:"vf"`
	RedirectURI string `json:"ru"`
	ReturnTo    string `json:"rt"`
	IssuedAt    int64  `json:"iat"`
}

func (s *AuthService) ResolveAllowedRedirectURI(reqHost string) (string, error) {
	hostOnly := strings.ToLower(strings.TrimSpace(reqHost))
	if idx := strings.IndexByte(hostOnly, ':'); idx > 0 {
		hostOnly = hostOnly[:idx]
	}
	if security.SecureEqualFold(hostOnly, s.cfg.GalleryPublicHost) {
		return "https://" + s.cfg.GalleryPublicHost + "/api/v1/auth/callback/google", nil
	}
	if security.SecureEqualFold(hostOnly, s.cfg.GalleryAdminHost) {
		return "https://" + s.cfg.GalleryAdminHost + "/api/v1/auth/callback/google", nil
	}
	if !security.SecureEqualFold(s.cfg.AppEnv, "production") && security.SecureEqualFold(hostOnly, "localhost") {
		return "http://localhost/api/v1/auth/callback/google", nil
	}
	return "", domain.NewError(http.StatusBadRequest, "INVALID_AUTH_HOST", "โดเมนต้นทางไม่ได้รับอนุญาตให้เข้าสู่ระบบ", nil)
}

func sanitizeReturnTo(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" || !strings.HasPrefix(trimmed, "/") || strings.HasPrefix(trimmed, "//") {
		return "/"
	}
	if strings.Contains(trimmed, "\\") {
		return "/"
	}
	for _, r := range trimmed {
		if r < 0x20 || r == 0x7f {
			return "/"
		}
	}
	parsed, err := url.Parse(trimmed)
	if err != nil || parsed.Scheme != "" || parsed.Host != "" || !strings.HasPrefix(parsed.Path, "/") {
		return "/"
	}
	return trimmed
}

func (s *AuthService) StartGoogleLogin(reqHost, returnTo string) (authURL, signedCookie string, err error) {
	redirectURI, err := s.ResolveAllowedRedirectURI(reqHost)
	if err != nil {
		return "", "", err
	}
	state, err := security.RandomToken(32)
	if err != nil {
		return "", "", err
	}
	nonce, err := security.RandomToken(32)
	if err != nil {
		return "", "", err
	}
	verifier, err := security.RandomToken(48)
	if err != nil {
		return "", "", err
	}

	payload := oauthStatePayload{
		State:       state,
		Nonce:       nonce,
		Verifier:    verifier,
		RedirectURI: redirectURI,
		ReturnTo:    sanitizeReturnTo(returnTo),
		IssuedAt:    time.Now().Unix(),
	}
	signedCookie, err = s.signOAuthPayload(payload)
	if err != nil {
		return "", "", err
	}
	challenge := security.PKCEChallengeS256(verifier)
	hostedDomain := ""
	if parsedURL, parseErr := url.Parse(redirectURI); parseErr == nil {
		if !security.SecureEqualFold(parsedURL.Hostname(), s.cfg.GalleryAdminHost) {
			hostedDomain = s.cfg.AllowedSchoolDomain
		}
	}
	authURL = s.google.BuildAuthURL(redirectURI, state, nonce, challenge, hostedDomain)
	return authURL, signedCookie, nil
}

type LoginOutcome struct {
	User         *domain.User
	SessionToken string
	CSRFToken    string
	ExpiresAt    time.Time
	ReturnTo     string
}

func extractNumericStudentID(addr string) string {
	at := strings.IndexByte(addr, '@')
	if at <= 0 {
		return ""
	}
	local := strings.TrimSpace(addr[:at])
	if local == "" {
		return ""
	}
	for _, r := range local {
		if r < '0' || r > '9' {
			return ""
		}
	}
	return repository.NormalizeStudentID(local)
}

func (s *AuthService) CompleteGoogleCallback(ctx context.Context, signedCookie, code, returnedState, ip, ua, reqID string) (*LoginOutcome, error) {
	if len(signedCookie) < 1 || len(code) < 1 || len(returnedState) < 1 {
		return nil, domain.NewError(http.StatusBadRequest, "OAUTH_INVALID_CALLBACK", "ข้อมูลการยืนยันตัวตนจาก Google ไม่ครบถ้วน", nil)
	}
	payload, err := s.verifyOAuthPayload(signedCookie)
	if err != nil {
		return nil, domain.NewError(http.StatusBadRequest, "OAUTH_STATE_INVALID", "เซสชันการเข้าสู่ระบบหมดอายุหรือไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง", nil)
	}
	if time.Since(time.Unix(payload.IssuedAt, 0)) > 10*time.Minute {
		return nil, domain.NewError(http.StatusBadRequest, "OAUTH_STATE_EXPIRED", "คำขอเข้าสู่ระบบหมดอายุ กรุณาลองใหม่", nil)
	}
	if !security.SecureEqual(payload.State, returnedState) {
		return nil, domain.NewError(http.StatusForbidden, "OAUTH_STATE_MISMATCH", "การตรวจสอบความปลอดภัย OAuth ไม่ผ่าน", nil)
	}
	// Server-side one-time OAuth state consumption prevents callback replay even across multiple API instances
	stateDigest := hex.EncodeToString(security.HashToken(s.cfg.SessionHMACKey, payload.State))
	firstUse, err := s.sessions.ConsumeOAuthStateOnce(ctx, stateDigest, time.Now().UTC().Add(15*time.Minute))
	if err != nil {
		return nil, err
	}
	if !firstUse {
		return nil, domain.NewError(http.StatusForbidden, "OAUTH_STATE_REPLAYED", "คำขอเข้าสู่ระบบนี้ถูกใช้งานไปแล้ว กรุณากดเข้าสู่ระบบใหม่อีกครั้ง", nil)
	}

	info, err := s.google.ExchangeAndVerify(ctx, code, payload.RedirectURI, payload.Verifier, payload.Nonce)
	if err != nil {
		return nil, domain.NewError(http.StatusUnauthorized, "OAUTH_EXCHANGE_FAILED", "ไม่สามารถยืนยันตัวตนกับ Google ได้", nil)
	}

	// Determine whether OAuth was initiated from Admin Portal or Public Gallery
	isAdminPortal := false
	if parsedURL, parseErr := url.Parse(payload.RedirectURI); parseErr == nil {
		isAdminPortal = security.SecureEqualFold(parsedURL.Hostname(), s.cfg.GalleryAdminHost)
	}

	// Constant-time school domain check
	isSchoolAccount := security.HasSecureDomainSuffix(info.Email, s.cfg.AllowedSchoolDomain) &&
		security.SecureEqualFold(info.HostedDomain, s.cfg.AllowedSchoolDomain)
	isInitialAdmin := security.SecureContainsFold(s.cfg.InitialAdminEmails, info.Email)

	existing, err := s.users.FindByEmail(ctx, info.Email)
	if err != nil {
		return nil, err
	}

	// Look up student roster & linked council record when logging in with <student_id>@example.edu
	var normStudentID string
	var rosterStudent *domain.SchoolStudent
	var councilByID *domain.User
	if isSchoolAccount {
		normStudentID = extractNumericStudentID(info.Email)
		if normStudentID != "" {
			rosterStudent, _ = s.users.FindSchoolStudent(ctx, normStudentID)
			councilByID, _ = s.users.FindHighestRoleByStudentID(ctx, normStudentID)
		}
	}

	var targetRole domain.UserRole
	var allowExternal bool
	allowed := false

	if !isAdminPortal {
		// STRICT PUBLIC PORTAL POLICY (gallery.example.org):
		// ONLY @example.edu school accounts are allowed on the public gallery.
		if !isSchoolAccount {
			_ = s.audits.Insert(ctx, nil, info.Email, "auth.login_denied_public_non_school", "user", info.Email,
				map[string]any{"hd": info.HostedDomain}, ip, reqID)
			return nil, domain.NewError(http.StatusForbidden, "PUBLIC_SCHOOL_EMAIL_ONLY",
				"หน้าแกลเลอรี่หลักอนุญาตให้เข้าสู่ระบบด้วยอีเมลโรงเรียน (@example.edu) เท่านั้น", nil)
		}

		allowed = true
		targetRole = domain.RoleStudent
		if isInitialAdmin {
			targetRole = domain.RoleSuperAdmin
		}
		if existing != nil && existing.Role.Rank() > targetRole.Rank() {
			targetRole = existing.Role
		}
		if councilByID != nil && councilByID.Role.Rank() > targetRole.Rank() {
			targetRole = councilByID.Role
		}
		allowExternal = false
	} else {
		// STRICT ADMIN PORTAL POLICY (admin.example.org):
		// Personal emails are allowed ONLY if pre-registered as active staff/council (or InitialAdmin).
		// Non-council students & unlisted accounts are denied.
		if isInitialAdmin {
			allowed = true
			targetRole = domain.RoleSuperAdmin
			allowExternal = !isSchoolAccount
		} else if existing != nil && existing.IsActive && existing.Role.Rank() >= domain.RolePhotographer.Rank() &&
			(existing.AllowExternalDomain || isSchoolAccount) {
			allowed = true
			targetRole = existing.Role
			allowExternal = existing.AllowExternalDomain
		} else if isSchoolAccount && councilByID != nil && councilByID.IsActive &&
			councilByID.Role.Rank() >= domain.RolePhotographer.Rank() {
			allowed = true
			targetRole = councilByID.Role
			allowExternal = false
		}

		if !allowed {
			_ = s.audits.Insert(ctx, nil, info.Email, "auth.login_denied_admin_portal", "user", info.Email,
				map[string]any{"hd": info.HostedDomain}, ip, reqID)
			return nil, domain.NewError(http.StatusForbidden, "ADMIN_ACCESS_DENIED",
				"บัญชีนี้ไม่มีสิทธิ์เข้าถึงระบบหลังบ้านสภานักเรียน กรุณาใช้อีเมลที่ลงทะเบียนไว้กับผู้ดูแลระบบ", nil)
		}
	}

	if existing != nil && !existing.IsActive {
		return nil, domain.NewError(http.StatusForbidden, "ACCOUNT_DISABLED", "บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อแอดมินสภานักเรียน", nil)
	}
	// Prevent account takeover on recycled emails: refuse login if an already-bound google_sub does not match
	if existing != nil && existing.GoogleSub != nil && strings.TrimSpace(*existing.GoogleSub) != "" &&
		!security.SecureEqual(strings.TrimSpace(*existing.GoogleSub), strings.TrimSpace(info.Sub)) {
		_ = s.audits.Insert(ctx, &existing.ID, info.Email, "auth.google_sub_mismatch", "user", existing.ID.String(),
			map[string]any{"reason": "bound_subject_mismatch"}, ip, reqID)
		return nil, domain.NewError(http.StatusForbidden, "ACCOUNT_IDENTITY_MISMATCH",
			"ข้อมูลยืนยันตัวตน Google ของอีเมลนี้ไม่ตรงกับบัญชีเดิมในระบบ กรุณาติดต่อผู้ดูแลระบบ เพื่อตรวจสอบ", nil)
	}

	// Build rich profile from council record + school student roster
	prof := repository.UserProfileInput{
		StudentID: normStudentID,
	}
	if councilByID != nil {
		prof.Nickname = councilByID.Nickname
		prof.ClassRoom = councilByID.ClassRoom
		prof.StudyPlan = councilByID.StudyPlan
		prof.Department = councilByID.Department
		prof.Position = councilByID.Position
		prof.InstagramHandle = councilByID.InstagramHandle
		prof.Bio = councilByID.Bio
		prof.IsPhotographer = councilByID.IsPhotographer
	}
	if rosterStudent != nil {
		if prof.StudentID == "" {
			prof.StudentID = rosterStudent.StudentID
		}
		if prof.ClassRoom == "" {
			prof.ClassRoom = rosterStudent.ClassRoom
		}
		if prof.StudyPlan == "" {
			prof.StudyPlan = rosterStudent.StudyPlan
		}
	}

	displayName := info.Name
	if rosterStudent != nil && rosterStudent.FullName != "" {
		displayName = rosterStudent.FullName
	} else if councilByID != nil && councilByID.DisplayName != "" {
		displayName = councilByID.DisplayName
	}
	if displayName == "" {
		displayName = strings.Split(info.Email, "@")[0]
	}

	user, err := s.users.UpsertGoogleUser(ctx, info.Email, info.Sub, displayName, info.Picture, targetRole, allowExternal, prof)
	if err != nil {
		return nil, err
	}
	user.IsMonitorAccount = s.cfg.IsMonitorEmail(user.Email)

	rawSession, err := security.RandomToken(32)
	if err != nil {
		return nil, err
	}
	rawCSRF, err := security.RandomToken(32)
	if err != nil {
		return nil, err
	}

	tokenHash := security.HashToken(s.cfg.SessionHMACKey, rawSession)
	csrfHash := security.HashToken(s.cfg.CSRFHMACKey, rawCSRF)
	expiresAt := time.Now().Add(s.cfg.SessionTTL)

	if _, err := s.sessions.Create(ctx, user.ID, tokenHash, csrfHash, ip, ua, expiresAt); err != nil {
		return nil, err
	}

	if ! user.IsMonitorAccount {
		_ = s.audits.Insert(ctx, &user.ID, user.Email, "auth.login_success", "user", user.ID.String(),
			map[string]any{"role": user.Role, "admin_portal": isAdminPortal, "student_id": user.StudentID}, ip, reqID)

		if s.notifs != nil {
			s.notifs.NotifyLogin(user, isAdminPortal, ip, ua)
		}
	}

	return &LoginOutcome{
		User:         user,
		SessionToken: rawSession,
		CSRFToken:    rawCSRF,
		ExpiresAt:    expiresAt,
		ReturnTo:     payload.ReturnTo,
	}, nil
}

func (s *AuthService) AuthenticateSession(ctx context.Context, rawSessionToken string) (*domain.Session, *domain.User, error) {
	if len(rawSessionToken) < 20 {
		return nil, nil, nil
	}
	expectedHash := security.HashToken(s.cfg.SessionHMACKey, rawSessionToken)
	cacheKey := hex.EncodeToString(expectedHash)
	now := time.Now()

	s.cacheMu.RLock()
	if ent, ok := s.sessionCache[cacheKey]; ok && now.Before(ent.expiresAt) && now.Before(ent.sess.ExpiresAt) {
		sessCopy := ent.sess
		userCopy := ent.user
		s.cacheMu.RUnlock()
		return &sessCopy, &userCopy, nil
	}
	s.cacheMu.RUnlock()

	sess, user, err := s.sessions.FindActiveWithUser(ctx, expectedHash)
	if err != nil || sess == nil || user == nil {
		return nil, nil, err
	}
	// Constant-time double verification against stored digest
	if !security.SecureEqualBytes(sess.TokenHash, expectedHash) {
		return nil, nil, nil
	}
	user.IsMonitorAccount = s.cfg.IsMonitorEmail(user.Email)

	ttl := 5 * time.Second
	if user.IsMonitorAccount {
		// Long-lived wall monitors verify session against PostgreSQL at most once per minute
		ttl = 60 * time.Second
	}
	s.cacheMu.Lock()
	if len(s.sessionCache) >= 2048 {
		for k, v := range s.sessionCache {
			if now.After(v.expiresAt) {
				delete(s.sessionCache, k)
			}
		}
		if len(s.sessionCache) >= 2048 {
			s.sessionCache = make(map[string]cachedAuthSession)
		}
	}
	s.sessionCache[cacheKey] = cachedAuthSession{
		sess:      *sess,
		user:      *user,
		expiresAt: now.Add(ttl),
	}
	s.cacheMu.Unlock()

	return sess, user, nil
}

func (s *AuthService) VerifyCSRF(sess *domain.Session, headerToken string) bool {
	if sess == nil || len(headerToken) < 20 {
		return false
	}
	candidateHash := security.HashToken(s.cfg.CSRFHMACKey, headerToken)
	return security.SecureEqualBytes(sess.CSRFSecretHash, candidateHash)
}

// InvalidateUserSessions immediately evicts all cached session snapshots for a user
// (called when an admin updates a user's role or deactivates an account).
func (s *AuthService) InvalidateUserSessions(userID uuid.UUID) {
	s.cacheMu.Lock()
	for k, v := range s.sessionCache {
		if v.user.ID == userID || v.sess.UserID == userID {
			delete(s.sessionCache, k)
		}
	}
	s.cacheMu.Unlock()
}

// RevokeUserSessions revokes all active DB sessions for a user and immediately evicts in-memory cache entries.
func (s *AuthService) RevokeUserSessions(ctx context.Context, userID uuid.UUID) error {
	s.InvalidateUserSessions(userID)
	return s.sessions.RevokeByUser(ctx, userID)
}

func (s *AuthService) Logout(ctx context.Context, sessionID uuid.UUID, actor *domain.User, ip, reqID string) error {
	s.cacheMu.Lock()
	for k, v := range s.sessionCache {
		if v.sess.ID == sessionID {
			delete(s.sessionCache, k)
		}
	}
	s.cacheMu.Unlock()

	if err := s.sessions.Revoke(ctx, sessionID); err != nil {
		return err
	}
	if actor != nil && !actor.IsMonitorAccount {
		_ = s.audits.Insert(ctx, &actor.ID, actor.Email, "auth.logout", "session", sessionID.String(), nil, ip, reqID)
	}
	return nil
}

func (s *AuthService) signOAuthPayload(p oauthStatePayload) (string, error) {
	raw, err := json.Marshal(p)
	if err != nil {
		return "", err
	}
	encoded := base64.RawURLEncoding.EncodeToString(raw)
	mac := hmac.New(sha256.New, s.cfg.SessionHMACKey)
	mac.Write([]byte(encoded))
	sig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return encoded + "." + sig, nil
}

func (s *AuthService) verifyOAuthPayload(signed string) (*oauthStatePayload, error) {
	parts := strings.Split(signed, ".")
	if len(parts) != 2 {
		return nil, fmt.Errorf("malformed state cookie")
	}
	mac := hmac.New(sha256.New, s.cfg.SessionHMACKey)
	mac.Write([]byte(parts[0]))
	expectedSig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	if !security.SecureEqual(parts[1], expectedSig) {
		return nil, fmt.Errorf("state cookie signature mismatch")
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return nil, err
	}
	var p oauthStatePayload
	if err := json.Unmarshal(raw, &p); err != nil {
		return nil, err
	}
	return &p, nil
}
