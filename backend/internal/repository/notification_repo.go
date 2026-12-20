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
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

type NotificationRepo struct {
	pool *pgxpool.Pool
}

func NewNotificationRepo(pool *pgxpool.Pool) *NotificationRepo {
	return &NotificationRepo{pool: pool}
}

type CreateNotificationInput struct {
	Audience             string
	TargetUserID         *uuid.UUID
	Kind                 string
	Severity             string
	Title                string
	Message              string
	ActorName            string
	PrimaryActionLabel   string
	PrimaryActionURL     string
	SecondaryActionLabel string
	SecondaryActionURL   string
	RefType              string
	RefID                string
}

func (r *NotificationRepo) Create(ctx context.Context, in CreateNotificationInput) (*domain.Notification, error) {
	sev := strings.TrimSpace(in.Severity)
	if len(sev) == 0 {
		sev = "info"
	}
	const q = `
		INSERT INTO notifications (
			audience, target_user_id, kind, severity, title, message, actor_name,
			primary_action_label, primary_action_url, secondary_action_label, secondary_action_url,
			ref_type, ref_id
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
		RETURNING id, audience, target_user_id, kind, severity, title, message, actor_name,
		          primary_action_label, primary_action_url, secondary_action_label, secondary_action_url,
		          ref_type, ref_id, created_at`
	var n domain.Notification
	err := r.pool.QueryRow(ctx, q,
		in.Audience, in.TargetUserID, in.Kind, sev,
		strings.TrimSpace(in.Title), strings.TrimSpace(in.Message), strings.TrimSpace(in.ActorName),
		strings.TrimSpace(in.PrimaryActionLabel), strings.TrimSpace(in.PrimaryActionURL),
		strings.TrimSpace(in.SecondaryActionLabel), strings.TrimSpace(in.SecondaryActionURL),
		strings.TrimSpace(in.RefType), strings.TrimSpace(in.RefID),
	).Scan(
		&n.ID, &n.Audience, &n.TargetUserID, &n.Kind, &n.Severity, &n.Title, &n.Message, &n.ActorName,
		&n.PrimaryActionLabel, &n.PrimaryActionURL, &n.SecondaryActionLabel, &n.SecondaryActionURL,
		&n.RefType, &n.RefID, &n.CreatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &n, nil
}

// ListForFeed returns recent notifications tailored to either the public gallery or admin portal.
func (r *NotificationRepo) ListForFeed(ctx context.Context, userID *uuid.UUID, includeAdmin bool, limit int) ([]domain.Notification, int64, error) {
	if limit <= 0 || limit > 60 {
		limit = 25
	}
	const q = `
		SELECT n.id, n.audience, n.target_user_id, n.kind, n.severity, n.title, n.message, n.actor_name,
		       n.primary_action_label, n.primary_action_url, n.secondary_action_label, n.secondary_action_url,
		       n.ref_type, n.ref_id,
		       CASE WHEN $1::uuid IS NOT NULL AND nr.user_id IS NOT NULL THEN TRUE ELSE FALSE END AS is_read,
		       n.created_at
		FROM notifications n
		LEFT JOIN notification_reads nr
		       ON nr.notification_id = n.id AND nr.user_id = $1::uuid
		WHERE (
			n.audience = 'all'
			OR ($2 = TRUE AND n.audience = 'admins')
			OR ($1::uuid IS NOT NULL AND n.audience = 'user' AND n.target_user_id = $1::uuid)
		)
		ORDER BY n.created_at DESC
		LIMIT $3`
	rows, err := r.pool.Query(ctx, q, userID, includeAdmin, limit)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	items := make([]domain.Notification, 0, limit)
	var unread int64
	for rows.Next() {
		var n domain.Notification
		if err := rows.Scan(
			&n.ID, &n.Audience, &n.TargetUserID, &n.Kind, &n.Severity, &n.Title, &n.Message, &n.ActorName,
			&n.PrimaryActionLabel, &n.PrimaryActionURL, &n.SecondaryActionLabel, &n.SecondaryActionURL,
			&n.RefType, &n.RefID, &n.IsRead, &n.CreatedAt,
		); err != nil {
			return nil, 0, err
		}
		if !n.IsRead {
			unread++
		}
		items = append(items, n)
	}
	return items, unread, rows.Err()
}

func (r *NotificationRepo) MarkRead(ctx context.Context, userID, notificationID uuid.UUID, includeAdmin bool) error {
	const q = `
		INSERT INTO notification_reads (notification_id, user_id)
		SELECT n.id, $2::uuid
		FROM notifications n
		WHERE n.id = $1::uuid
		  AND (
			n.audience = 'all'
			OR ($3 = TRUE AND n.audience = 'admins')
			OR (n.audience = 'user' AND n.target_user_id = $2::uuid)
		  )
		ON CONFLICT (notification_id, user_id) DO NOTHING`
	_, err := r.pool.Exec(ctx, q, notificationID, userID, includeAdmin)
	return err
}

func (r *NotificationRepo) MarkAllRead(ctx context.Context, userID uuid.UUID, includeAdmin bool) error {
	const q = `
		INSERT INTO notification_reads (notification_id, user_id)
		SELECT n.id, $1::uuid
		FROM notifications n
		WHERE (
			n.audience = 'all'
			OR ($2 = TRUE AND n.audience = 'admins')
			OR (n.audience = 'user' AND n.target_user_id = $1::uuid)
		)
		ON CONFLICT (notification_id, user_id) DO NOTHING`
	_, err := r.pool.Exec(ctx, q, userID, includeAdmin)
	return err
}

type UserNotificationPreferences struct {
	UserID             uuid.UUID `json:"user_id"`
	EmailEnabled       bool      `json:"email_enabled"`
	EmailUploads       bool      `json:"email_uploads"`
	EmailAnnouncements bool      `json:"email_announcements"`
	EmailAccount       bool      `json:"email_account"`
	BrowserEnabled     bool      `json:"browser_enabled"`
	UpdatedAt          time.Time `json:"updated_at"`
}

func (r *NotificationRepo) GetUserPreferences(ctx context.Context, userID uuid.UUID) (*UserNotificationPreferences, error) {
	const q = `
		SELECT user_id, email_enabled, email_uploads, email_announcements, email_account, browser_enabled, updated_at
		FROM user_notification_preferences
		WHERE user_id = $1`
	var p UserNotificationPreferences
	err := r.pool.QueryRow(ctx, q, userID).Scan(
		&p.UserID, &p.EmailEnabled, &p.EmailUploads, &p.EmailAnnouncements, &p.EmailAccount, &p.BrowserEnabled, &p.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return &UserNotificationPreferences{
			UserID:             userID,
			EmailEnabled:       true,
			EmailUploads:       true,
			EmailAnnouncements: true,
			EmailAccount:       true,
			BrowserEnabled:     true,
		}, nil
	}
	if err != nil {
		return nil, err
	}
	return &p, nil
}

func (r *NotificationRepo) UpsertUserPreferences(ctx context.Context, p *UserNotificationPreferences) (*UserNotificationPreferences, error) {
	const q = `
		INSERT INTO user_notification_preferences (
			user_id, email_enabled, email_uploads, email_announcements, email_account, browser_enabled, updated_at
		)
		VALUES ($1, $2, $3, $4, $5, $6, NOW())
		ON CONFLICT (user_id) DO UPDATE SET
			email_enabled       = EXCLUDED.email_enabled,
			email_uploads       = EXCLUDED.email_uploads,
			email_announcements = EXCLUDED.email_announcements,
			email_account       = EXCLUDED.email_account,
			browser_enabled     = EXCLUDED.browser_enabled,
			updated_at          = NOW()
		RETURNING user_id, email_enabled, email_uploads, email_announcements, email_account, browser_enabled, updated_at`
	var out UserNotificationPreferences
	err := r.pool.QueryRow(ctx, q,
		p.UserID, p.EmailEnabled, p.EmailUploads, p.EmailAnnouncements, p.EmailAccount, p.BrowserEnabled,
	).Scan(
		&out.UserID, &out.EmailEnabled, &out.EmailUploads, &out.EmailAnnouncements, &out.EmailAccount, &out.BrowserEnabled, &out.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &out, nil
}

// ListOptedInEmails returns deduplicated active user emails that explicitly opted into email notifications for a given topic.
func (r *NotificationRepo) ListOptedInEmails(ctx context.Context, topic string) ([]string, error) {
	var col string
	switch topic {
	case "uploads":
		col = "p.email_uploads"
	case "announcements":
		col = "p.email_announcements"
	default:
		return nil, nil
	}
	q := `
		SELECT DISTINCT LOWER(TRIM(u.email))
		FROM users u
		LEFT JOIN user_notification_preferences p ON p.user_id = u.id
		WHERE COALESCE(p.email_enabled, TRUE) = TRUE
		  AND COALESCE(` + col + `, TRUE) = TRUE
		  AND u.is_active = TRUE
		  AND TRIM(u.email) <> ''`
	rows, err := r.pool.Query(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]string, 0, 32)
	for rows.Next() {
		var em string
		if err := rows.Scan(&em); err == nil && em != "" {
			out = append(out, em)
		}
	}
	return out, rows.Err()
}
