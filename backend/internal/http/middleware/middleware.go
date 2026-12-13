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

package middleware

import (
	"context"
	"encoding/json"
	"log/slog"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"golang.org/x/time/rate"
	"github.com/Choke7850/sc-gallery-oss/internal/config"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/security"
	"github.com/Choke7850/sc-gallery-oss/internal/service"
)

type ctxKey string

const (
	ctxKeyRequestID ctxKey = "req_id"
	ctxKeyClientIP  ctxKey = "client_ip"
	ctxKeySession   ctxKey = "session"
	ctxKeyUser      ctxKey = "user"
)

func GetRequestID(ctx context.Context) string {
	if v, ok := ctx.Value(ctxKeyRequestID).(string); ok {
		return v
	}
	return ""
}

func GetClientIP(ctx context.Context) string {
	if v, ok := ctx.Value(ctxKeyClientIP).(string); ok {
		return v
	}
	return ""
}

func GetSession(ctx context.Context) *domain.Session {
	if v, ok := ctx.Value(ctxKeySession).(*domain.Session); ok {
		return v
	}
	return nil
}

func GetUser(ctx context.Context) *domain.User {
	if v, ok := ctx.Value(ctxKeyUser).(*domain.User); ok {
		return v
	}
	return nil
}

func RequestID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		rid := strings.TrimSpace(r.Header.Get("X-Request-ID"))
		if rid == "" || len(rid) > 64 {
			rid = uuid.NewString()
		}
		w.Header().Set("X-Request-ID", rid)
		ctx := context.WithValue(r.Context(), ctxKeyRequestID, rid)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func RealIP(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ip := strings.TrimSpace(r.Header.Get("CF-Connecting-IP"))
		if ip == "" {
			ip = strings.TrimSpace(r.Header.Get("X-Real-IP"))
		}
		if ip == "" {
			if host, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
				ip = host
			} else {
				ip = r.RemoteAddr
			}
		}
		ctx := context.WithValue(r.Context(), ctxKeyClientIP, ip)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

type statusRecorder struct {
	http.ResponseWriter
	status int
	bytes  int64
}

func (sr *statusRecorder) WriteHeader(code int) {
	sr.status = code
	sr.ResponseWriter.WriteHeader(code)
}

func (sr *statusRecorder) Write(b []byte) (int, error) {
	n, err := sr.ResponseWriter.Write(b)
	sr.bytes += int64(n)
	return n, err
}

func AccessLog(log *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
			next.ServeHTTP(rec, r)
			log.Info("http_request",
				"req_id", GetRequestID(r.Context()),
				"ip", GetClientIP(r.Context()),
				"host", r.Host,
				"method", r.Method,
				"path", r.URL.Path,
				"status", rec.status,
				"ms", time.Since(start).Milliseconds(),
			)
		})
	}
}

func Telemetry(tele *service.TelemetryService) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if tele == nil {
				next.ServeHTTP(w, r)
				return
			}
			start := time.Now()
			done := tele.TrackRequestBegin(GetClientIP(r.Context()), r.UserAgent(), r.Host, r.URL.Path, r.Method)
			rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
			next.ServeHTTP(rec, r)
			done(rec.status, time.Since(start))
		})
	}
}

// ActivityLog runs AFTER Authenticate so every HTTP movement is recorded with full user/admin identity,
// device/browser/OS fingerprint, status, latency, and bytes sent into the 90-day comprehensive log store.
func ActivityLog(tele *service.TelemetryService) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if tele == nil || tele.ActivityLogs() == nil {
				next.ServeHTTP(w, r)
				return
			}
			start := time.Now()
			rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
			next.ServeHTTP(rec, r)

			durMs := float64(time.Since(start).Microseconds()) / 1000.0
			clientIP := GetClientIP(r.Context())
			user := GetUser(r.Context())
			visitorKey := tele.VisitorKey(clientIP, r.UserAgent())
			tele.ActivityLogs().RecordHTTPRequest(
				user,
				visitorKey,
				clientIP,
				r.Method,
				r.URL.Path,
				r.URL.RawQuery,
				r.UserAgent(),
				r.Referer(),
				GetRequestID(r.Context()),
				rec.status,
				durMs,
				rec.bytes,
			)
		})
	}
}

func Recover(log *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			defer func() {
				if rec := recover(); rec != nil {
					log.Error("http_panic_recovered", "req_id", GetRequestID(r.Context()), "path", r.URL.Path, "panic", rec)
					writeMiddlewareErr(w, r, http.StatusInternalServerError, "INTERNAL_ERROR", "เกิดข้อผิดพลาดภายในระบบ")
				}
			}()
			next.ServeHTTP(w, r)
		})
	}
}

func CORS(cfg *config.Config) func(http.Handler) http.Handler {
	allowedOrigins := []string{
		"https://" + cfg.GalleryPublicHost,
		"https://" + cfg.GalleryAdminHost,
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			origin := strings.TrimSpace(r.Header.Get("Origin"))
			if origin != "" && security.SecureContainsFold(allowedOrigins, origin) {
				w.Header().Set("Access-Control-Allow-Origin", origin)
				w.Header().Set("Access-Control-Allow-Credentials", "true")
				w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
				w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token, X-Request-ID")
				w.Header().Set("Access-Control-Expose-Headers", "Content-Disposition")
				w.Header().Set("Vary", "Origin")
			}
			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func Authenticate(cfg *config.Config, authSvc *service.AuthService) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			cookie, err := r.Cookie(cfg.SessionCookieName)
			if err == nil && cookie.Value != "" {
				if sess, user, authErr := authSvc.AuthenticateSession(r.Context(), cookie.Value); authErr == nil && sess != nil && user != nil {
					ctx := context.WithValue(r.Context(), ctxKeySession, sess)
					ctx = context.WithValue(ctx, ctxKeyUser, user)
					next.ServeHTTP(w, r.WithContext(ctx))
					return
				}
			}
			next.ServeHTTP(w, r)
		})
	}
}

func RequireRole(minRole domain.UserRole) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			user := GetUser(r.Context())
			if user == nil {
				writeMiddlewareErr(w, r, domain.ErrUnauthorized.HTTPStatus, domain.ErrUnauthorized.Code, domain.ErrUnauthorized.Message)
				return
			}
			if user.Role.Rank() < minRole.Rank() {
				writeMiddlewareErr(w, r, domain.ErrForbidden.HTTPStatus, domain.ErrForbidden.Code, domain.ErrForbidden.Message)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func RequireSameOrigin(cfg *config.Config) func(http.Handler) http.Handler {
	allowedOrigins := []string{
		"https://" + cfg.GalleryPublicHost,
		"https://" + cfg.GalleryAdminHost,
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			switch r.Method {
			case http.MethodGet, http.MethodHead, http.MethodOptions:
				next.ServeHTTP(w, r)
				return
			}
			// Defense-in-depth against cross-site forged mutations (Sec-Fetch-Site + Origin)
			if secFetch := strings.TrimSpace(r.Header.Get("Sec-Fetch-Site")); secFetch != "" {
				if security.SecureEqualFold(secFetch, "cross-site") {
					writeMiddlewareErr(w, r, domain.ErrCSRFInvalid.HTTPStatus, domain.ErrCSRFInvalid.Code, domain.ErrCSRFInvalid.Message)
					return
				}
			}
			if origin := strings.TrimSpace(r.Header.Get("Origin")); origin != "" {
				if !security.SecureContainsFold(allowedOrigins, origin) {
					writeMiddlewareErr(w, r, domain.ErrCSRFInvalid.HTTPStatus, domain.ErrCSRFInvalid.Code, domain.ErrCSRFInvalid.Message)
					return
				}
			}
			next.ServeHTTP(w, r)
		})
	}
}

func RequireCSRF(authSvc *service.AuthService) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			switch r.Method {
			case http.MethodGet, http.MethodHead, http.MethodOptions:
				next.ServeHTTP(w, r)
				return
			}
			if secFetch := strings.TrimSpace(r.Header.Get("Sec-Fetch-Site")); secFetch != "" {
				if security.SecureEqualFold(secFetch, "cross-site") {
					writeMiddlewareErr(w, r, domain.ErrCSRFInvalid.HTTPStatus, domain.ErrCSRFInvalid.Code, domain.ErrCSRFInvalid.Message)
					return
				}
			}
			sess := GetSession(r.Context())
			headerToken := strings.TrimSpace(r.Header.Get("X-CSRF-Token"))
			if !authSvc.VerifyCSRF(sess, headerToken) {
				writeMiddlewareErr(w, r, domain.ErrCSRFInvalid.HTTPStatus, domain.ErrCSRFInvalid.Code, domain.ErrCSRFInvalid.Message)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// --- In-memory Token-Bucket Rate Limiter ---

type limiterEntry struct {
	lim      *rate.Limiter
	lastSeen time.Time
}

type RateLimiter struct {
	mu      sync.Mutex
	entries map[string]*limiterEntry
	limit   rate.Limit
	burst   int
	keyFn   func(*http.Request) string
}

func NewIPRateLimiter(r rate.Limit, burst int) *RateLimiter {
	rl := &RateLimiter{
		entries: make(map[string]*limiterEntry),
		limit:   r,
		burst:   burst,
		keyFn:   func(req *http.Request) string { return GetClientIP(req.Context()) },
	}
	go rl.cleanupLoop()
	return rl
}

func NewUserOrIPRateLimiter(r rate.Limit, burst int) *RateLimiter {
	rl := &RateLimiter{
		entries: make(map[string]*limiterEntry),
		limit:   r,
		burst:   burst,
		keyFn: func(req *http.Request) string {
			if u := GetUser(req.Context()); u != nil {
				return "u:" + u.ID.String()
			}
			return "ip:" + GetClientIP(req.Context())
		},
	}
	go rl.cleanupLoop()
	return rl
}

func (rl *RateLimiter) Middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		key := rl.keyFn(r)
		if !rl.allow(key) {
			w.Header().Set("Retry-After", "60")
			writeMiddlewareErr(w, r, domain.ErrRateLimited.HTTPStatus, domain.ErrRateLimited.Code, domain.ErrRateLimited.Message)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (rl *RateLimiter) allow(key string) bool {
	rl.mu.Lock()
	defer rl.mu.Unlock()
	ent, ok := rl.entries[key]
	if !ok {
		ent = &limiterEntry{lim: rate.NewLimiter(rl.limit, rl.burst)}
		rl.entries[key] = ent
	}
	ent.lastSeen = time.Now()
	return ent.lim.Allow()
}

func (rl *RateLimiter) cleanupLoop() {
	ticker := time.NewTicker(5 * time.Minute)
	defer ticker.Stop()
	for range ticker.C {
		cutoff := time.Now().Add(-15 * time.Minute)
		rl.mu.Lock()
		for k, v := range rl.entries {
			if v.lastSeen.Before(cutoff) {
				delete(rl.entries, k)
			}
		}
		rl.mu.Unlock()
	}
}

func writeMiddlewareErr(w http.ResponseWriter, r *http.Request, status int, code, msg string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"error": map[string]any{"code": code, "message": msg},
		"meta":  map[string]any{"request_id": GetRequestID(r.Context())},
	})
}
