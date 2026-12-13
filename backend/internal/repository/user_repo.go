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

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

type UserRepo struct {
	pool *pgxpool.Pool
}

func NewUserRepo(pool *pgxpool.Pool) *UserRepo {
	return &UserRepo{pool: pool}
}

const userSelectCols = `
	id, email, google_sub, display_name, avatar_url, role,
	allow_external_domain, is_active,
	student_id, nickname, class_room, study_plan, department, position,
	instagram_handle, bio, is_photographer,
	last_login_at, created_at, updated_at`

func (r *UserRepo) FindByEmail(ctx context.Context, email string) (*domain.User, error) {
	q := `SELECT ` + userSelectCols + ` FROM users WHERE LOWER(email) = LOWER($1)`
	return scanUser(r.pool.QueryRow(ctx, q, strings.TrimSpace(email)))
}

func (r *UserRepo) FindByID(ctx context.Context, id uuid.UUID) (*domain.User, error) {
	q := `SELECT ` + userSelectCols + ` FROM users WHERE id = $1`
	return scanUser(r.pool.QueryRow(ctx, q, id))
}

// FindHighestRoleByStudentID finds an active council/staff record matching a normalized student ID.
func (r *UserRepo) FindHighestRoleByStudentID(ctx context.Context, normStudentID string) (*domain.User, error) {
	if normStudentID == "" {
		return nil, nil
	}
	q := `
		SELECT ` + userSelectCols + `
		FROM users
		WHERE student_id = $1 AND is_active = TRUE
		ORDER BY
			CASE role
				WHEN 'super_admin' THEN 4
				WHEN 'admin' THEN 3
				WHEN 'photographer' THEN 2
				ELSE 1
			END DESC,
			created_at ASC
		LIMIT 1`
	return scanUser(r.pool.QueryRow(ctx, q, normStudentID))
}

func (r *UserRepo) FindSchoolStudent(ctx context.Context, normStudentID string) (*domain.SchoolStudent, error) {
	if normStudentID == "" {
		return nil, nil
	}
	const q = `
		SELECT student_id, raw_student_id, full_name, class_room, study_plan, seat_no
		FROM school_students
		WHERE student_id = $1`
	var st domain.SchoolStudent
	err := r.pool.QueryRow(ctx, q, normStudentID).Scan(
		&st.StudentID, &st.RawStudentID, &st.FullName, &st.ClassRoom, &st.StudyPlan, &st.SeatNo,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &st, nil
}

type UserProfileInput struct {
	StudentID       string
	Nickname        string
	ClassRoom       string
	StudyPlan       string
	Department      string
	Position        string
	InstagramHandle string
	Bio             string
	IsPhotographer  bool
}

func (r *UserRepo) UpsertGoogleUser(
	ctx context.Context,
	email, googleSub, displayName, avatarURL string,
	role domain.UserRole,
	allowExternal bool,
	prof UserProfileInput,
) (*domain.User, error) {
	q := `
		INSERT INTO users (
			email, google_sub, display_name, avatar_url, role, allow_external_domain, is_active,
			student_id, nickname, class_room, study_plan, department, position, instagram_handle, bio, is_photographer,
			last_login_at
		)
		VALUES (
			LOWER($1), $2, $3, $4, $5, $6, TRUE,
			$7, $8, $9, $10, $11, $12, $13, $14, $15,
			NOW()
		)
		ON CONFLICT (LOWER(email)) DO UPDATE SET
			google_sub = COALESCE(NULLIF($2, ''), users.google_sub),
			display_name = CASE WHEN users.display_name = '' THEN $3 ELSE users.display_name END,
			avatar_url = CASE WHEN $4 <> '' THEN $4 ELSE users.avatar_url END,
			role = CASE
				WHEN $5 = 'super_admin'::user_role THEN 'super_admin'::user_role
				WHEN users.role = 'super_admin'::user_role THEN 'super_admin'::user_role
				WHEN $5 = 'admin'::user_role THEN 'admin'::user_role
				WHEN users.role = 'admin'::user_role THEN 'admin'::user_role
				WHEN $5 = 'photographer'::user_role THEN 'photographer'::user_role
				ELSE users.role
			END,
			allow_external_domain = (users.allow_external_domain OR $6),
			student_id = CASE WHEN users.student_id = '' THEN $7 ELSE users.student_id END,
			nickname = CASE WHEN users.nickname = '' THEN $8 ELSE users.nickname END,
			class_room = CASE WHEN users.class_room = '' THEN $9 ELSE users.class_room END,
			study_plan = CASE WHEN users.study_plan = '' THEN $10 ELSE users.study_plan END,
			department = CASE WHEN users.department = '' THEN $11 ELSE users.department END,
			position = CASE WHEN users.position = '' THEN $12 ELSE users.position END,
			instagram_handle = CASE WHEN users.instagram_handle = '' THEN $13 ELSE users.instagram_handle END,
			bio = CASE WHEN users.bio = '' THEN $14 ELSE users.bio END,
			is_photographer = (users.is_photographer OR $15),
			last_login_at = NOW(),
			updated_at = NOW()
		RETURNING ` + userSelectCols
	return scanUser(r.pool.QueryRow(ctx, q,
		strings.TrimSpace(email), googleSub, strings.TrimSpace(displayName), avatarURL, role, allowExternal,
		strings.TrimSpace(prof.StudentID), strings.TrimSpace(prof.Nickname), strings.TrimSpace(prof.ClassRoom),
		strings.TrimSpace(prof.StudyPlan), strings.TrimSpace(prof.Department), strings.TrimSpace(prof.Position),
		NormalizeInstagramHandle(prof.InstagramHandle), strings.TrimSpace(prof.Bio), prof.IsPhotographer,
	))
}

func (r *UserRepo) CreateInvited(
	ctx context.Context,
	email, displayName string,
	role domain.UserRole,
	allowExternal bool,
	prof UserProfileInput,
) (*domain.User, error) {
	q := `
		INSERT INTO users (
			email, display_name, role, allow_external_domain, is_active,
			student_id, nickname, class_room, study_plan, department, position, instagram_handle, bio, is_photographer
		)
		VALUES (
			LOWER($1), $2, $3, $4, TRUE,
			$5, $6, $7, $8, $9, $10, $11, $12, $13
		)
		ON CONFLICT (LOWER(email)) DO UPDATE SET
			display_name = CASE WHEN $2 <> '' THEN $2 ELSE users.display_name END,
			role = $3,
			allow_external_domain = $4,
			student_id = CASE WHEN $5 <> '' THEN $5 ELSE users.student_id END,
			nickname = CASE WHEN $6 <> '' THEN $6 ELSE users.nickname END,
			class_room = CASE WHEN $7 <> '' THEN $7 ELSE users.class_room END,
			study_plan = CASE WHEN $8 <> '' THEN $8 ELSE users.study_plan END,
			department = CASE WHEN $9 <> '' THEN $9 ELSE users.department END,
			position = CASE WHEN $10 <> '' THEN $10 ELSE users.position END,
			instagram_handle = CASE WHEN $11 <> '' THEN $11 ELSE users.instagram_handle END,
			bio = CASE WHEN $12 <> '' THEN $12 ELSE users.bio END,
			is_photographer = $13,
			is_active = TRUE,
			updated_at = NOW()
		RETURNING ` + userSelectCols
	return scanUser(r.pool.QueryRow(ctx, q,
		strings.TrimSpace(email), strings.TrimSpace(displayName), role, allowExternal,
		NormalizeStudentID(prof.StudentID), strings.TrimSpace(prof.Nickname), strings.TrimSpace(prof.ClassRoom),
		strings.TrimSpace(prof.StudyPlan), strings.TrimSpace(prof.Department), strings.TrimSpace(prof.Position),
		NormalizeInstagramHandle(prof.InstagramHandle), strings.TrimSpace(prof.Bio), prof.IsPhotographer,
	))
}

type UserAdminPatch struct {
	DisplayName         *string
	Role                *domain.UserRole
	AllowExternalDomain *bool
	IsActive            *bool
	StudentID           *string
	Nickname            *string
	ClassRoom           *string
	Department          *string
	Position            *string
	InstagramHandle     *string
	Bio                 *string
	IsPhotographer      *bool
}

func (r *UserRepo) UpdateAdmin(ctx context.Context, id uuid.UUID, p UserAdminPatch) (*domain.User, error) {
	var ig *string
	if p.InstagramHandle != nil {
		clean := NormalizeInstagramHandle(*p.InstagramHandle)
		ig = &clean
	}
	var sid *string
	if p.StudentID != nil {
		clean := NormalizeStudentID(*p.StudentID)
		sid = &clean
	}
	q := `
		UPDATE users SET
			display_name = COALESCE($2, display_name),
			role = COALESCE($3, role),
			allow_external_domain = COALESCE($4, allow_external_domain),
			is_active = COALESCE($5, is_active),
			student_id = COALESCE($6, student_id),
			nickname = COALESCE($7, nickname),
			class_room = COALESCE($8, class_room),
			department = COALESCE($9, department),
			position = COALESCE($10, position),
			instagram_handle = COALESCE($11, instagram_handle),
			bio = COALESCE($12, bio),
			is_photographer = COALESCE($13, is_photographer),
			updated_at = NOW()
		WHERE id = $1
		RETURNING ` + userSelectCols
	return scanUser(r.pool.QueryRow(ctx, q,
		id, p.DisplayName, p.Role, p.AllowExternalDomain, p.IsActive,
		sid, p.Nickname, p.ClassRoom, p.Department, p.Position, ig, p.Bio, p.IsPhotographer,
	))
}

func (r *UserRepo) List(ctx context.Context) ([]domain.User, error) {
	q := `
		SELECT ` + userSelectCols + `
		FROM users
		ORDER BY
			CASE role
				WHEN 'super_admin' THEN 4
				WHEN 'admin' THEN 3
				WHEN 'photographer' THEN 2
				ELSE 1
			END DESC,
			is_photographer DESC,
			department ASC,
			display_name ASC`
	rows, err := r.pool.Query(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.User, 0)
	for rows.Next() {
		u, err := scanUser(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, *u)
	}
	return out, rows.Err()
}

// ListActiveAdminEmails returns deduplicated email addresses for all active admin and super_admin accounts,
// including both their registered (personal or school) email and derived school email when student_id is present.
func (r *UserRepo) ListActiveAdminEmails(ctx context.Context, schoolDomain string) ([]string, error) {
	const q = `
		SELECT LOWER(TRIM(email)), TRIM(student_id)
		FROM users
		WHERE is_active = TRUE
		  AND role IN ('admin', 'super_admin')
		  AND TRIM(email) <> ''`
	rows, err := r.pool.Query(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	seen := make(map[string]struct{})
	out := make([]string, 0, 80)
	add := func(raw string) {
		clean := strings.ToLower(strings.TrimSpace(raw))
		if len(clean) < 3 || !strings.Contains(clean, "@") {
			return
		}
		if _, dup := seen[clean]; dup {
			return
		}
		seen[clean] = struct{}{}
		out = append(out, clean)
	}

	dom := strings.ToLower(strings.TrimSpace(schoolDomain))
	for rows.Next() {
		var addr, sid string
		if err := rows.Scan(&addr, &sid); err != nil {
			return nil, err
		}
		add(addr)
		if len(sid) > 0 && len(dom) > 0 {
			numeric := true
			for _, ch := range sid {
				if ch < '0' || ch > '9' {
					numeric = false
					break
				}
			}
			if numeric {
				add(sid + "@" + dom)
			}
		}
	}
	return out, rows.Err()
}

// ListSelectablePhotographers returns all active users who can be credited as photographer on upload.
func (r *UserRepo) ListSelectablePhotographers(ctx context.Context) ([]domain.PhotographerBrief, error) {
	const q = `
		SELECT u.id, u.display_name, u.nickname, u.department, u.instagram_handle, u.avatar_url,
		       (SELECT COUNT(*) FROM photos p WHERE p.photographer_id = u.id AND p.visibility <> 'deleted') AS photo_count
		FROM users u
		WHERE u.is_active = TRUE
		  AND (u.is_photographer = TRUE OR u.role IN ('photographer', 'admin', 'super_admin'))
		ORDER BY u.is_photographer DESC, photo_count DESC, u.display_name ASC`
	rows, err := r.pool.Query(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.PhotographerBrief, 0)
	for rows.Next() {
		var pb domain.PhotographerBrief
		if err := rows.Scan(&pb.ID, &pb.DisplayName, &pb.Nickname, &pb.Department, &pb.InstagramHandle, &pb.AvatarURL, &pb.PhotoCount); err != nil {
			return nil, err
		}
		out = append(out, pb)
	}
	return out, rows.Err()
}

func (r *UserRepo) ListPublicPhotographers(ctx context.Context, eventSlug string) ([]domain.PhotographerBrief, error) {
	const q = `
		SELECT u.id, u.display_name, u.nickname, u.department, u.instagram_handle, u.avatar_url, COUNT(p.id) AS photo_count
		FROM users u
		JOIN photos p ON p.photographer_id = u.id
		JOIN events e ON e.id = p.event_id
		WHERE p.processing_status = 'ready'
		  AND p.visibility = 'public'
		  AND e.is_published = TRUE
		  AND ($1 = '' OR e.slug = $1)
		GROUP BY u.id, u.display_name, u.nickname, u.department, u.instagram_handle, u.avatar_url
		ORDER BY photo_count DESC, u.display_name ASC`
	rows, err := r.pool.Query(ctx, q, strings.TrimSpace(eventSlug))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]domain.PhotographerBrief, 0)
	for rows.Next() {
		var pb domain.PhotographerBrief
		if err := rows.Scan(&pb.ID, &pb.DisplayName, &pb.Nickname, &pb.Department, &pb.InstagramHandle, &pb.AvatarURL, &pb.PhotoCount); err != nil {
			return nil, err
		}
		out = append(out, pb)
	}
	return out, rows.Err()
}

func NormalizeStudentID(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" {
		return ""
	}
	for _, r := range s {
		if r < '0' || r > '9' {
			return s
		}
	}
	trimmed := strings.TrimLeft(s, "0")
	if trimmed == "" {
		return "0"
	}
	return trimmed
}

func NormalizeInstagramHandle(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" || s == "-" {
		return ""
	}
	lower := strings.ToLower(s)
	for _, prefix := range []string{
		"https://www.instagram.com/",
		"http://www.instagram.com/",
		"https://instagram.com/",
		"http://instagram.com/",
		"www.instagram.com/",
		"instagram.com/",
	} {
		if strings.HasPrefix(lower, prefix) {
			s = s[len(prefix):]
			break
		}
	}
	if idx := strings.IndexAny(s, "?/#"); idx >= 0 {
		s = s[:idx]
	}
	s = strings.TrimPrefix(strings.TrimSpace(s), "@")
	if s == "" {
		return ""
	}
	return "@" + s
}

func scanUser(row pgx.Row) (*domain.User, error) {
	var u domain.User
	err := row.Scan(
		&u.ID, &u.Email, &u.GoogleSub, &u.DisplayName, &u.AvatarURL, &u.Role,
		&u.AllowExternalDomain, &u.IsActive,
		&u.StudentID, &u.Nickname, &u.ClassRoom, &u.StudyPlan, &u.Department, &u.Position,
		&u.InstagramHandle, &u.Bio, &u.IsPhotographer,
		&u.LastLoginAt, &u.CreatedAt, &u.UpdatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &u, nil
}
