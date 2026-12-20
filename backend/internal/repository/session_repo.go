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
	"errors"
	"net/netip"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

type SessionRepo struct {
	pool *pgxpool.Pool
}

func NewSessionRepo(pool *pgxpool.Pool) *SessionRepo {
	return &SessionRepo{pool: pool}
}

func (r *SessionRepo) Create(ctx context.Context, userID uuid.UUID, tokenHash, csrfHash []byte, ip, ua string, expiresAt time.Time) (*domain.Session, error) {
	var ipParam any
	if addr, err := netip.ParseAddr(ip); err == nil {
		ipParam = addr
	}
	const q = `
		INSERT INTO sessions (user_id, token_hash, csrf_secret_hash, ip_address, user_agent, expires_at)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id, user_id, token_hash, csrf_secret_hash, COALESCE(host(ip_address), ''), user_agent, expires_at, revoked_at, created_at`
	var s domain.Session
	err := r.pool.QueryRow(ctx, q, userID, tokenHash, csrfHash, ipParam, ua, expiresAt).Scan(
		&s.ID, &s.UserID, &s.TokenHash, &s.CSRFSecretHash, &s.IPAddress, &s.UserAgent, &s.ExpiresAt, &s.RevokedAt, &s.CreatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &s, nil
}

func (r *SessionRepo) FindActiveWithUser(ctx context.Context, tokenHash []byte) (*domain.Session, *domain.User, error) {
	const q = `
		SELECT s.id, s.user_id, s.token_hash, s.csrf_secret_hash, COALESCE(host(s.ip_address), ''),
		       s.user_agent, s.expires_at, s.revoked_at, s.created_at,
		       u.id, u.email, u.google_sub, u.display_name, u.avatar_url, u.role,
		       u.allow_external_domain, u.is_active, u.last_login_at, u.created_at, u.updated_at
		FROM sessions s
		JOIN users u ON u.id = s.user_id
		WHERE s.token_hash = $1
		  AND s.revoked_at IS NULL
		  AND s.expires_at > NOW()
		  AND u.is_active = TRUE`
	var s domain.Session
	var u domain.User
	err := r.pool.QueryRow(ctx, q, tokenHash).Scan(
		&s.ID, &s.UserID, &s.TokenHash, &s.CSRFSecretHash, &s.IPAddress,
		&s.UserAgent, &s.ExpiresAt, &s.RevokedAt, &s.CreatedAt,
		&u.ID, &u.Email, &u.GoogleSub, &u.DisplayName, &u.AvatarURL, &u.Role,
		&u.AllowExternalDomain, &u.IsActive, &u.LastLoginAt, &u.CreatedAt, &u.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil, nil
	}
	if err != nil {
		return nil, nil, err
	}
	return &s, &u, nil
}

func (r *SessionRepo) Revoke(ctx context.Context, sessionID uuid.UUID) error {
	_, err := r.pool.Exec(ctx, `UPDATE sessions SET revoked_at = NOW() WHERE id = $1 AND revoked_at IS NULL`, sessionID)
	return err
}

func (r *SessionRepo) RevokeByUser(ctx context.Context, userID uuid.UUID) error {
	_, err := r.pool.Exec(ctx, `UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`, userID)
	return err
}

// ConsumeOAuthStateOnce atomically records an OAuth state digest as consumed (one-time use across all API instances).
// Returns true if this is the first consumption, or false if the state was already replayed.
func (r *SessionRepo) ConsumeOAuthStateOnce(ctx context.Context, stateHash string, expiresAt time.Time) (bool, error) {
	tag, err := r.pool.Exec(ctx, `
		INSERT INTO oauth_consumed_states (state_hash, expires_at)
		VALUES ($1, $2)
		ON CONFLICT (state_hash) DO NOTHING
	`, stateHash, expiresAt)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() == 1, nil
}

func (r *SessionRepo) PurgeExpired(ctx context.Context) (int64, error) {
	_, _ = r.pool.Exec(ctx, `DELETE FROM oauth_consumed_states WHERE expires_at < NOW()`)
	tag, err := r.pool.Exec(ctx, `DELETE FROM sessions WHERE expires_at < NOW() - INTERVAL '7 days' OR (revoked_at IS NOT NULL AND revoked_at < NOW() - INTERVAL '7 days')`)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}
