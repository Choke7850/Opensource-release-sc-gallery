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
	"math"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

type RewardsRepo struct {
	pool *pgxpool.Pool
}

func NewRewardsRepo(pool *pgxpool.Pool) *RewardsRepo {
	return &RewardsRepo{pool: pool}
}

func (r *RewardsRepo) getTotals(ctx context.Context) (totalGalleryPhotos, totalUsers int64) {
	_ = r.pool.QueryRow(ctx, `SELECT COUNT(*)::bigint FROM photos WHERE processing_status = 'ready' AND visibility = 'public'`).Scan(&totalGalleryPhotos)
	_ = r.pool.QueryRow(ctx, `SELECT GREATEST(COUNT(*), 1)::bigint FROM users WHERE is_active = TRUE`).Scan(&totalUsers)
	return
}

func (r *RewardsRepo) getGlobalBadgeUnlockCounts(ctx context.Context) map[string]int64 {
	counts := make(map[string]int64)
	rows, err := r.pool.Query(ctx, `SELECT badge_code, COUNT(*)::bigint FROM user_reward_unlocks GROUP BY badge_code`)
	if err != nil {
		return counts
	}
	defer rows.Close()
	for rows.Next() {
		var code string
		var cnt int64
		if rows.Scan(&code, &cnt) == nil {
			counts[code] = cnt
		}
	}
	return counts
}

func counterForMetric(c domain.UserRewardCounters, metric string) int64 {
	switch metric {
	case "photos_viewed":
		return c.PhotosViewed
	case "photos_liked":
		return c.PhotosLiked
	case "photos_saved":
		return c.PhotosSaved
	case "photos_downloaded":
		return c.PhotosDownloaded
	case "stories_shared":
		return c.StoriesShared
	case "ai_searches":
		return c.AISearches + c.FaceSearches
	default:
		return 0
	}
}

func computeRarityPct(unlocks, totalUsers int64) float64 {
	if totalUsers <= 0 || unlocks <= 0 {
		return 0
	}
	pct := (float64(unlocks) / float64(totalUsers)) * 100.0
	if pct > 100 {
		pct = 100
	}
	return math.Round(pct*10) / 10
}

// GetPublicCatalog returns all reward definitions with real global unlock counts & rarity percentages
// (so non-logged-in guests with 15-day cookie progress can compute exact rarity and preview badges).
func (r *RewardsRepo) GetPublicCatalog(ctx context.Context) (*domain.PublicRewardsCatalog, error) {
	totalGallery, totalUsers := r.getTotals(ctx)
	defs := domain.BuildRewardDefinitions(totalGallery)
	unlockCounts := r.getGlobalBadgeUnlockCounts(ctx)

	badges := make([]domain.RewardBadgeProgress, 0, len(defs))
	for _, d := range defs {
		cnt := unlockCounts[d.Code]
		badges = append(badges, domain.RewardBadgeProgress{
			RewardDefinition: d,
			TotalUnlocks:     cnt,
			RarityPct:        computeRarityPct(cnt, totalUsers),
		})
	}
	return &domain.PublicRewardsCatalog{
		TotalGalleryPhotos: totalGallery,
		TotalUsers:         totalUsers,
		Badges:             badges,
	}, nil
}

// SyncUserCounters merges incremental client/guest 15-day cookie activity into PostgreSQL safely
// and refreshes exact likes/favorites counts from the canonical tables.
func (r *RewardsRepo) SyncUserCounters(
	ctx context.Context,
	userID uuid.UUID,
	addViews, addDownloads, addStories, addAISearches, addFaceSearches int64,
) error {
	// Anti-cheat per-request bounds
	clamp := func(v, max int64) int64 {
		if v < 0 {
			return 0
		}
		if v > max {
			return max
		}
		return v
	}
	addViews = clamp(addViews, 300)
	addDownloads = clamp(addDownloads, 60)
	addStories = clamp(addStories, 20)
	addAISearches = clamp(addAISearches, 60)
	addFaceSearches = clamp(addFaceSearches, 20)

	const q = `
		INSERT INTO user_activity_counters (
			user_id, photos_viewed, photos_liked, photos_saved,
			photos_downloaded, stories_shared, ai_searches, face_searches, updated_at
		) VALUES (
			$1, $2,
			(SELECT COUNT(*) FROM photo_likes WHERE user_id = $1),
			(SELECT COUNT(*) FROM photo_favorites WHERE user_id = $1),
			$3, $4, $5, $6, NOW()
		)
		ON CONFLICT (user_id) DO UPDATE SET
			photos_viewed     = user_activity_counters.photos_viewed + EXCLUDED.photos_viewed,
			photos_liked      = GREATEST(user_activity_counters.photos_liked, (SELECT COUNT(*) FROM photo_likes WHERE user_id = $1)),
			photos_saved      = GREATEST(user_activity_counters.photos_saved, (SELECT COUNT(*) FROM photo_favorites WHERE user_id = $1)),
			photos_downloaded = user_activity_counters.photos_downloaded + EXCLUDED.photos_downloaded,
			stories_shared    = user_activity_counters.stories_shared + EXCLUDED.stories_shared,
			ai_searches       = user_activity_counters.ai_searches + EXCLUDED.ai_searches,
			face_searches     = user_activity_counters.face_searches + EXCLUDED.face_searches,
			updated_at        = NOW()`
	_, err := r.pool.Exec(ctx, q, userID, addViews, addDownloads, addStories, addAISearches, addFaceSearches)
	return err
}

// GetAndEvaluateUserRewards loads a logged-in user's counters, grants any newly reached badges
// with atomic unlock_rank ("คนที่เท่าไรที่ได้รางวัลนี้"), and returns their complete vault.
func (r *RewardsRepo) GetAndEvaluateUserRewards(ctx context.Context, userID uuid.UUID) (*domain.UserRewardsResponse, error) {
	// Ensure counters row exists and likes/favorites are up-to-date
	_ = r.SyncUserCounters(ctx, userID, 0, 0, 0, 0, 0)

	var c domain.UserRewardCounters
	err := r.pool.QueryRow(ctx, `
		SELECT photos_viewed, photos_liked, photos_saved, photos_downloaded, stories_shared, ai_searches, face_searches
		FROM user_activity_counters
		WHERE user_id = $1
	`, userID).Scan(
		&c.PhotosViewed, &c.PhotosLiked, &c.PhotosSaved,
		&c.PhotosDownloaded, &c.StoriesShared, &c.AISearches, &c.FaceSearches,
	)
	if err != nil {
		return nil, err
	}

	// Also boost views/downloads from verified activity logs if higher (historical activity before Phase 6)
	var logViews, logDLs, logAI int64
	_ = r.pool.QueryRow(ctx, `
		SELECT
			COUNT(*) FILTER (WHERE action IN ('photo_view', 'gallery_browse'))::bigint,
			COUNT(*) FILTER (WHERE action IN ('photo_download', 'zip_download'))::bigint,
			COUNT(*) FILTER (WHERE path IN ('/api/v1/face/search', '/api/v1/face/my-photos') OR (path = '/api/v1/photos' AND (query_string LIKE '%q=%' OR query_string LIKE '%ai_category=%')))::bigint
		FROM system_activity_logs
		WHERE actor_user_id = $1 AND status_code BETWEEN 200 AND 299
	`, userID).Scan(&logViews, &logDLs, &logAI)

	if logViews > c.PhotosViewed {
		c.PhotosViewed = logViews
	}
	if logDLs > c.PhotosDownloaded {
		c.PhotosDownloaded = logDLs
	}
	if logAI > c.AISearches {
		c.AISearches = logAI
	}

	totalGallery, totalUsers := r.getTotals(ctx)
	defs := domain.BuildRewardDefinitions(totalGallery)

	// Load existing unlocks for this user
	type unlockInfo struct {
		rank int64
		at   time.Time
	}
	existing := make(map[string]unlockInfo)
	rows, err := r.pool.Query(ctx, `SELECT badge_code, unlock_rank, unlocked_at FROM user_reward_unlocks WHERE user_id = $1`, userID)
	if err == nil {
		for rows.Next() {
			var code string
			var info unlockInfo
			if rows.Scan(&code, &info.rank, &info.at) == nil {
				existing[code] = info
			}
		}
		rows.Close()
	}

	// Grant any newly achieved badges atomically with sequential unlock_rank
	newlyUnlocked := make([]string, 0)
	for _, d := range defs {
		val := counterForMetric(c, d.Metric)
		if val >= d.Target {
			if _, ok := existing[d.Code]; !ok {
				var rank int64
				var at time.Time
				insErr := r.pool.QueryRow(ctx, `
					INSERT INTO user_reward_unlocks (user_id, badge_code, unlock_rank, unlocked_at)
					VALUES (
						$1, $2,
						COALESCE((SELECT MAX(unlock_rank) FROM user_reward_unlocks WHERE badge_code = $2), 0) + 1,
						NOW()
					)
					ON CONFLICT (user_id, badge_code) DO NOTHING
					RETURNING unlock_rank, unlocked_at
				`, userID, d.Code).Scan(&rank, &at)
				if insErr == nil && rank > 0 {
					existing[d.Code] = unlockInfo{rank: rank, at: at}
					newlyUnlocked = append(newlyUnlocked, d.Code)
				}
			}
		}
	}

	unlockCounts := r.getGlobalBadgeUnlockCounts(ctx)
	newSet := make(map[string]struct{}, len(newlyUnlocked))
	for _, code := range newlyUnlocked {
		newSet[code] = struct{}{}
	}

	badges := make([]domain.RewardBadgeProgress, 0, len(defs))
	unlockedCount := 0
	for _, d := range defs {
		prog := counterForMetric(c, d.Metric)
		pct := 0
		if d.Target > 0 {
			pct = int(math.Min(100, math.Round((float64(prog)/float64(d.Target))*100.0)))
		}
		info, unlocked := existing[d.Code]
		if unlocked {
			unlockedCount++
			pct = 100
		}
		_, isNew := newSet[d.Code]
		tot := unlockCounts[d.Code]
		var unlockedAt *time.Time
		if unlocked {
			t := info.at
			unlockedAt = &t
		}
		badges = append(badges, domain.RewardBadgeProgress{
			RewardDefinition: d,
			Unlocked:         unlocked,
			Progress:         prog,
			ProgressPct:      pct,
			UnlockRank:       info.rank,
			UnlockedAt:       unlockedAt,
			TotalUnlocks:     tot,
			RarityPct:        computeRarityPct(tot, totalUsers),
			IsNew:            isNew,
		})
	}

	// Also compute uploader award if this user is staff/photographer (matching both direct ID & linked school/admin account by name)
	var myAdminAward *domain.AdminUploadAwardRow
	uploaders, _ := r.GetUploaderAwards(ctx)
	for i := range uploaders {
		if uploaders[i].UserID == userID {
			cp := uploaders[i]
			myAdminAward = &cp
			break
		}
	}
	if myAdminAward == nil {
		var myName, myEmail string
		if r.pool.QueryRow(ctx, `SELECT display_name, email FROM users WHERE id = $1`, userID).Scan(&myName, &myEmail) == nil {
			baseMyName := normalizeThaiBaseName(myName)
			for i := range uploaders {
				if baseMyName != "" && normalizeThaiBaseName(uploaders[i].DisplayName) == baseMyName {
					cp := uploaders[i]
					myAdminAward = &cp
					break
				}
			}
		}
	}

	return &domain.UserRewardsResponse{
		TotalGalleryPhotos: totalGallery,
		TotalUsers:         totalUsers,
		UnlockedCount:      unlockedCount,
		TotalBadges:        len(defs),
		Counters:           c,
		Badges:             badges,
		NewlyUnlocked:      newlyUnlocked,
		MyAdminAward:       myAdminAward,
	}, nil
}

// normalizeThaiBaseName strips parenthesized nicknames like "(โชค)" and spaces so a staff member's
// @school.edu school account and @gmail.com admin account link cleanly into one unified uploader credit.
func normalizeThaiBaseName(s string) string {
	s = strings.TrimSpace(s)
	if idx := strings.Index(s, "("); idx >= 0 {
		s = strings.TrimSpace(s[:idx])
	}
	return strings.ToLower(strings.Join(strings.Fields(s), " "))
}

// GetUploaderAwards computes Admin & Photographer upload leaderboard (highest to lowest uploaders + fun special titles).
// Counts BOTH photographer_id (credit) AND uploaded_by (uploader) without double-counting the same photo,
// and deduplicates paired school/admin accounts belonging to the same person.
func (r *RewardsRepo) GetUploaderAwards(ctx context.Context) ([]domain.AdminUploadAwardRow, error) {
	const q = `
		SELECT
			u.id, u.display_name, COALESCE(u.nickname, ''), COALESCE(u.department, ''),
			COALESCE(u.avatar_url, ''), u.role::text,
			COUNT(DISTINCT p.id)::bigint AS uploaded_photos,
			COALESCE(SUM(p.like_count), 0)::bigint AS total_likes,
			COALESCE(SUM(p.download_count), 0)::bigint AS total_downloads,
			COALESCE(SUM(p.view_count), 0)::bigint AS total_views,
			COUNT(DISTINCT p.event_id)::bigint AS events_covered
		FROM users u
		LEFT JOIN photos p
			ON (p.photographer_id = u.id OR p.uploaded_by = u.id)
			AND p.processing_status = 'ready'
			AND p.visibility = 'public'
		WHERE u.role IN ('photographer', 'admin', 'super_admin') AND u.is_active = TRUE
		GROUP BY u.id, u.display_name, u.nickname, u.department, u.avatar_url, u.role
		ORDER BY uploaded_photos DESC, total_likes DESC, u.display_name ASC`
	rows, err := r.pool.Query(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	raw := make([]domain.AdminUploadAwardRow, 0, 32)
	for rows.Next() {
		var row domain.AdminUploadAwardRow
		if err := rows.Scan(
			&row.UserID, &row.DisplayName, &row.Nickname, &row.Department,
			&row.AvatarURL, &row.Role,
			&row.UploadedPhotos, &row.TotalLikes, &row.TotalDownloads, &row.TotalViews, &row.EventsCovered,
		); err != nil {
			return nil, err
		}
		raw = append(raw, row)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	// Deduplicate paired school (@school.edu) + admin (@gmail.com) accounts belonging to the same person
	// (the query is ordered by uploaded_photos DESC, so the primary account with uploads comes first).
	list := make([]domain.AdminUploadAwardRow, 0, len(raw))
	seenBase := make(map[string]int, len(raw))
	for _, row := range raw {
		base := normalizeThaiBaseName(row.DisplayName)
		if base != "" {
			if idx, exists := seenBase[base]; exists {
				// Merge any counts from secondary account into primary account
				list[idx].UploadedPhotos += row.UploadedPhotos
				list[idx].TotalLikes += row.TotalLikes
				list[idx].TotalDownloads += row.TotalDownloads
				list[idx].TotalViews += row.TotalViews
				if row.EventsCovered > list[idx].EventsCovered {
					list[idx].EventsCovered = row.EventsCovered
				}
				continue
			}
			seenBase[base] = len(list)
		}
		list = append(list, row)
	}

	// Assign ranks & awards (top uploader, runner-ups, crowd favorite, and lowest uploader fun badge!)
	var maxEng int64 = -1
	maxEngIdx := -1
	for i := range list {
		list[i].Rank = i + 1
		eng := list[i].TotalLikes + list[i].TotalDownloads*2
		if list[i].UploadedPhotos > 0 && eng > maxEng {
			maxEng = eng
			maxEngIdx = i
		}
	}

	for i := range list {
		switch {
		case i == 0 && list[i].UploadedPhotos > 0:
			list[i].AwardTitle = "ราชาแห่งการอัปโหลด (อันดับ 1)"
			list[i].AwardTier = domain.RewardTierMythic
			list[i].AwardEmoji = "👑"
		case i == 1 && list[i].UploadedPhotos > 0:
			list[i].AwardTitle = "มือโปรสายอัปโหลด (อันดับ 2)"
			list[i].AwardTier = domain.RewardTierDiamond
			list[i].AwardEmoji = "🥈"
		case i == 2 && list[i].UploadedPhotos > 0:
			list[i].AwardTitle = "ช่างภาพยอดเยี่ยม (อันดับ 3)"
			list[i].AwardTier = domain.RewardTierGold
			list[i].AwardEmoji = "🥉"
		case i == maxEngIdx && i > 0:
			list[i].AwardTitle = "ขวัญใจมหาชน (ยอดถูกใจ/โหลดสูงสุด)"
			list[i].AwardTier = domain.RewardTierGold
			list[i].AwardEmoji = "🔥"
		case i == len(list)-1 && len(list) >= 3:
			list[i].AwardTitle = "สายชิลล์อัปโหลดน้อยสุด (รอปล่อยของ!)"
			list[i].AwardTier = domain.RewardTierBronze
			list[i].AwardEmoji = "🌱"
		case list[i].UploadedPhotos > 0:
			list[i].AwardTitle = "ทีมช่างภาพพลังขับเคลื่อน"
			list[i].AwardTier = domain.RewardTierSilver
			list[i].AwardEmoji = "📷"
		default:
			list[i].AwardTitle = "ทีมงานสภา (ยังไม่ได้อัปโหลดรูป)"
			list[i].AwardTier = domain.RewardTierBronze
			list[i].AwardEmoji = "✨"
		}
	}
	return list, nil
}

// GetAdminRewardsOverview aggregates complete rewards & awards analytics for /admin/rewards.
func (r *RewardsRepo) GetAdminRewardsOverview(ctx context.Context) (*domain.AdminRewardsOverview, error) {
	totalGallery, totalUsers := r.getTotals(ctx)
	defs := domain.BuildRewardDefinitions(totalGallery)
	unlockCounts := r.getGlobalBadgeUnlockCounts(ctx)

	var totalActiveEarners, totalUnlocks int64
	_ = r.pool.QueryRow(ctx, `SELECT COUNT(DISTINCT user_id)::bigint, COUNT(*)::bigint FROM user_reward_unlocks`).Scan(&totalActiveEarners, &totalUnlocks)

	badgeStats := make([]domain.RewardBadgeProgress, 0, len(defs))
	for _, d := range defs {
		cnt := unlockCounts[d.Code]
		badgeStats = append(badgeStats, domain.RewardBadgeProgress{
			RewardDefinition: d,
			TotalUnlocks:     cnt,
			RarityPct:        computeRarityPct(cnt, totalUsers),
		})
	}

	topEarners := make([]domain.AdminTopEarnerRow, 0, 25)
	if rows, err := r.pool.Query(ctx, `
		SELECT
			u.id, u.display_name, u.email, COALESCE(u.class_room, ''),
			COUNT(r.id)::int AS unlocked_count,
			COALESCE(c.photos_viewed, 0)::bigint,
			COALESCE(c.photos_liked, 0)::bigint,
			COALESCE(c.photos_saved, 0)::bigint,
			COALESCE(c.photos_downloaded, 0)::bigint
		FROM users u
		LEFT JOIN user_reward_unlocks r ON r.user_id = u.id
		LEFT JOIN user_activity_counters c ON c.user_id = u.id
		WHERE u.is_active = TRUE AND (r.id IS NOT NULL OR COALESCE(c.photos_viewed, 0) > 0 OR COALESCE(c.photos_liked, 0) > 0)
		GROUP BY u.id, u.display_name, u.email, u.class_room, c.photos_viewed, c.photos_liked, c.photos_saved, c.photos_downloaded
		ORDER BY unlocked_count DESC, COALESCE(c.photos_viewed, 0) DESC, COALESCE(c.photos_liked, 0) DESC
		LIMIT 30
	`); err == nil {
		for rows.Next() {
			var row domain.AdminTopEarnerRow
			if rows.Scan(&row.UserID, &row.DisplayName, &row.Email, &row.ClassRoom, &row.UnlockedCount, &row.PhotosViewed, &row.PhotosLiked, &row.PhotosSaved, &row.Downloaded) == nil {
				topEarners = append(topEarners, row)
			}
		}
		rows.Close()
	}

	uploaders, _ := r.GetUploaderAwards(ctx)
	if uploaders == nil {
		uploaders = []domain.AdminUploadAwardRow{}
	}

	// Sort badgeStats by total_unlocks desc for quick admin readability
	sort.SliceStable(badgeStats, func(i, j int) bool {
		return badgeStats[i].TotalUnlocks > badgeStats[j].TotalUnlocks
	})

	return &domain.AdminRewardsOverview{
		TotalUsers:         totalUsers,
		TotalActiveEarners: totalActiveEarners,
		TotalUnlocks:       totalUnlocks,
		TotalGalleryPhotos: totalGallery,
		BadgeStats:         badgeStats,
		TopEarners:         topEarners,
		UploaderAwards:     uploaders,
	}, nil
}

// UpsertFeedAffinity records a weighted behavioral signal (view=1, like=4, save=5, download=6)
// for personalized "For You" feed ranking.
func (r *RewardsRepo) UpsertFeedAffinity(ctx context.Context, userID uuid.UUID, signals []struct {
	Dimension string
	Key       string
	Weight    float64
}) error {
	for _, s := range signals {
		dim := strings.TrimSpace(s.Dimension)
		key := strings.TrimSpace(s.Key)
		if key == "" || (dim != "category" && dim != "event" && dim != "photographer" && dim != "orientation") {
			continue
		}
		w := s.Weight
		if w <= 0 {
			w = 1
		}
		if w > 12 {
			w = 12
		}
		_, _ = r.pool.Exec(ctx, `
			INSERT INTO user_feed_affinity (user_id, dimension, key, score, updated_at)
			VALUES ($1, $2, $3, $4, NOW())
			ON CONFLICT (user_id, dimension, key) DO UPDATE SET
				score      = LEAST(500.0, user_feed_affinity.score * 0.96 + EXCLUDED.score),
				updated_at = NOW()
		`, userID, dim, key, w)
	}
	return nil
}
