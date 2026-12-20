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
package domain

import (
	"time"

	"github.com/google/uuid"
)

type RewardTier string

const (
	RewardTierBronze  RewardTier = "bronze"
	RewardTierSilver  RewardTier = "silver"
	RewardTierGold    RewardTier = "gold"
	RewardTierDiamond RewardTier = "diamond"
	RewardTierMythic  RewardTier = "mythic"
)

type RewardDefinition struct {
	Code        string     `json:"code"`
	Title       string     `json:"title"`
	Description string     `json:"description"`
	Category    string     `json:"category"` // viewing | likes | saves | downloads | stories | ai
	Metric      string     `json:"metric"`
	Target      int64      `json:"target"`
	Tier        RewardTier `json:"tier"`
	Emoji       string     `json:"emoji"`
	Accent      string     `json:"accent"`
}

type UserRewardCounters struct {
	PhotosViewed     int64 `json:"photos_viewed"`
	PhotosLiked      int64 `json:"photos_liked"`
	PhotosSaved      int64 `json:"photos_saved"`
	PhotosDownloaded int64 `json:"photos_downloaded"`
	StoriesShared    int64 `json:"stories_shared"`
	AISearches       int64 `json:"ai_searches"`
	FaceSearches     int64 `json:"face_searches"`
}

type RewardBadgeProgress struct {
	RewardDefinition
	Unlocked     bool       `json:"unlocked"`
	Progress     int64      `json:"progress"`
	ProgressPct  int        `json:"progress_pct"`
	UnlockRank   int64      `json:"unlock_rank,omitempty"` // "คนที่เท่าไรที่ได้รางวัลนี้"
	UnlockedAt   *time.Time `json:"unlocked_at,omitempty"`
	TotalUnlocks int64      `json:"total_unlocks"`
	RarityPct    float64    `json:"rarity_pct"` // % of all users who earned this badge
	IsNew        bool       `json:"is_new,omitempty"`
}

type AdminUploadAwardRow struct {
	UserID          uuid.UUID `json:"user_id"`
	DisplayName     string    `json:"display_name"`
	Nickname        string    `json:"nickname,omitempty"`
	Department      string    `json:"department,omitempty"`
	AvatarURL       string    `json:"avatar_url,omitempty"`
	Role            string    `json:"role"`
	UploadedPhotos  int64     `json:"uploaded_photos"`
	TotalLikes      int64     `json:"total_likes"`
	TotalDownloads  int64     `json:"total_downloads"`
	TotalViews      int64     `json:"total_views"`
	EventsCovered   int64     `json:"events_covered"`
	AwardTitle      string    `json:"award_title"`
	AwardTier       RewardTier `json:"award_tier"`
	AwardEmoji      string    `json:"award_emoji"`
	Rank            int       `json:"rank"`
}

type UserRewardsResponse struct {
	TotalGalleryPhotos int64                 `json:"total_gallery_photos"`
	TotalUsers         int64                 `json:"total_users"`
	UnlockedCount      int                   `json:"unlocked_count"`
	TotalBadges        int                   `json:"total_badges"`
	Counters           UserRewardCounters    `json:"counters"`
	Badges             []RewardBadgeProgress `json:"badges"`
	NewlyUnlocked      []string              `json:"newly_unlocked"`
	MyAdminAward       *AdminUploadAwardRow  `json:"my_admin_award,omitempty"`
}

type PublicRewardsCatalog struct {
	TotalGalleryPhotos int64                 `json:"total_gallery_photos"`
	TotalUsers         int64                 `json:"total_users"`
	Badges             []RewardBadgeProgress `json:"badges"`
}

type AdminTopEarnerRow struct {
	UserID        uuid.UUID `json:"user_id"`
	DisplayName   string    `json:"display_name"`
	Email         string    `json:"email"`
	ClassRoom     string    `json:"class_room,omitempty"`
	UnlockedCount int       `json:"unlocked_count"`
	PhotosViewed  int64     `json:"photos_viewed"`
	PhotosLiked   int64     `json:"photos_liked"`
	PhotosSaved   int64     `json:"photos_saved"`
	Downloaded    int64     `json:"photos_downloaded"`
}

type AdminRewardsOverview struct {
	TotalUsers         int64                 `json:"total_users"`
	TotalActiveEarners int64                 `json:"total_active_earners"`
	TotalUnlocks       int64                 `json:"total_unlocks"`
	TotalGalleryPhotos int64                 `json:"total_gallery_photos"`
	BadgeStats         []RewardBadgeProgress `json:"badge_stats"`
	TopEarners         []AdminTopEarnerRow   `json:"top_earners"`
	UploaderAwards     []AdminUploadAwardRow `json:"uploader_awards"`
}

// BuildRewardDefinitions returns all 24 curated user achievements (with dynamic gallery total for "ดูครบทั้งคลัง").
func BuildRewardDefinitions(totalGalleryPhotos int64) []RewardDefinition {
	allTarget := totalGalleryPhotos
	if allTarget < 50000 {
		if allTarget < 1000 {
			allTarget = 1000
		}
	}
	return []RewardDefinition{
		// Viewing milestones (8 tiers: 100 -> 500 -> 1,000 -> 5,000 -> 10,000 -> 20,000 -> 50,000 -> All Gallery!)
		{Code: "view_100", Title: "นักสำรวจภาพหน้าใหม่", Description: "เปิดดูรูปภาพในคลังครบ 100 รูป", Category: "viewing", Metric: "photos_viewed", Target: 100, Tier: RewardTierBronze, Emoji: "👀", Accent: "#cd7f32"},
		{Code: "view_500", Title: "แฟนคลับแกลเลอรี่", Description: "เปิดดูรูปภาพครบ 500 รูป", Category: "viewing", Metric: "photos_viewed", Target: 500, Tier: RewardTierBronze, Emoji: "📸", Accent: "#f59e0b"},
		{Code: "view_1000", Title: "สายไถตัวจริง 1K", Description: "เปิดดูรูปภาพครบ 1,000 รูป", Category: "viewing", Metric: "photos_viewed", Target: 1000, Tier: RewardTierSilver, Emoji: "✨", Accent: "#94a3b8"},
		{Code: "view_5000", Title: "นักล่าความทรงจำ 5K", Description: "เปิดดูรูปภาพครบ 5,000 รูป", Category: "viewing", Metric: "photos_viewed", Target: 5000, Tier: RewardTierGold, Emoji: "🌟", Accent: "#eab308"},
		{Code: "view_10000", Title: "ตำนานสายไถ 10K", Description: "เปิดดูรูปภาพครบ 10,000 รูป", Category: "viewing", Metric: "photos_viewed", Target: 10000, Tier: RewardTierGold, Emoji: "🔥", Accent: "#f97316"},
		{Code: "view_20000", Title: "จักรพรรดิแกลเลอรี่ 20K", Description: "เปิดดูรูปภาพครบ 20,000 รูป", Category: "viewing", Metric: "photos_viewed", Target: 20000, Tier: RewardTierDiamond, Emoji: "💎", Accent: "#38bdf8"},
		{Code: "view_50000", Title: "มหาเทพคลังภาพ 50K+", Description: "เปิดดูรูปภาพครบ 50,000 รูปขึ้นไป", Category: "viewing", Metric: "photos_viewed", Target: 50000, Tier: RewardTierMythic, Emoji: "👑", Accent: "#a855f7"},
		{Code: "view_all_gallery", Title: "ผู้พิชิตครบทุกภาพในคลัง", Description: "เปิดดูรูปภาพครบเทียบเท่าจำนวนรูปทั้งหมดในแกลเลอรี่", Category: "viewing", Metric: "photos_viewed", Target: allTarget, Tier: RewardTierMythic, Emoji: "🏆", Accent: "#ec4899"},

		// Likes milestones (4 tiers)
		{Code: "like_10", Title: "มือวางหัวใจ", Description: "กดถูกใจรูปภาพครบ 10 รูป", Category: "likes", Metric: "photos_liked", Target: 10, Tier: RewardTierBronze, Emoji: "💗", Accent: "#f43f5e"},
		{Code: "like_50", Title: "ผู้แจกกำลังใจ", Description: "กดถูกใจรูปภาพครบ 50 รูป", Category: "likes", Metric: "photos_liked", Target: 50, Tier: RewardTierSilver, Emoji: "💖", Accent: "#ec4899"},
		{Code: "like_200", Title: "หัวใจสีชมพู 200+", Description: "กดถูกใจรูปภาพครบ 200 รูป", Category: "likes", Metric: "photos_liked", Target: 200, Tier: RewardTierGold, Emoji: "💝", Accent: "#e11d48"},
		{Code: "like_1000", Title: "ราชันย์แห่งหัวใจ 1K", Description: "กดถูกใจรูปภาพครบ 1,000 รูป", Category: "likes", Metric: "photos_liked", Target: 1000, Tier: RewardTierMythic, Emoji: "❤️‍🔥", Accent: "#be123c"},

		// Saves / Bookmarks milestones (3 tiers)
		{Code: "save_10", Title: "นักสะสมภาพโปรด", Description: "บันทึกรูปลงรายการโปรดครบ 10 รูป", Category: "saves", Metric: "photos_saved", Target: 10, Tier: RewardTierBronze, Emoji: "🔖", Accent: "#f59e0b"},
		{Code: "save_50", Title: "คลังความทรงจำส่วนตัว", Description: "บันทึกรูปลงรายการโปรดครบ 50 รูป", Category: "saves", Metric: "photos_saved", Target: 50, Tier: RewardTierGold, Emoji: "🗂️", Accent: "#d97706"},
		{Code: "save_200", Title: "ภัณฑารักษ์ระดับเพชร", Description: "บันทึกรูปลงรายการโปรดครบ 200 รูป", Category: "saves", Metric: "photos_saved", Target: 200, Tier: RewardTierDiamond, Emoji: "💠", Accent: "#0ea5e9"},

		// Downloads milestones (4 tiers)
		{Code: "dl_5", Title: "นักเก็บภาพต้นฉบับ", Description: "ดาวน์โหลดรูปความละเอียดเต็มครบ 5 รูป", Category: "downloads", Metric: "photos_downloaded", Target: 5, Tier: RewardTierBronze, Emoji: "⬇️", Accent: "#10b981"},
		{Code: "dl_30", Title: "สายเซฟตัวตึง", Description: "ดาวน์โหลดรูปความละเอียดเต็มครบ 30 รูป", Category: "downloads", Metric: "photos_downloaded", Target: 30, Tier: RewardTierSilver, Emoji: "📦", Accent: "#059669"},
		{Code: "dl_100", Title: "เจ้าพ่อไฟล์ต้นฉบับ 100+", Description: "ดาวน์โหลดรูปความละเอียดเต็มครบ 100 รูป", Category: "downloads", Metric: "photos_downloaded", Target: 100, Tier: RewardTierGold, Emoji: "⚡", Accent: "#14b8a6"},
		{Code: "dl_500", Title: "คลังเก็บความทรงจำ 500+", Description: "ดาวน์โหลดรูปความละเอียดเต็มครบ 500 รูป", Category: "downloads", Metric: "photos_downloaded", Target: 500, Tier: RewardTierDiamond, Emoji: "🚀", Accent: "#6366f1"},

		// IG Story Shares milestones (3 tiers)
		{Code: "story_1", Title: "สตอรี่แรกสุดปัง", Description: "สร้างหรือแชร์การ์ดลง IG Story ครั้งแรก", Category: "stories", Metric: "stories_shared", Target: 1, Tier: RewardTierBronze, Emoji: "📲", Accent: "#d946ef"},
		{Code: "story_10", Title: "ตัวแม่สายสตอรี่", Description: "แชร์ภาพหรือการ์ดลง IG Story ครบ 10 ครั้ง", Category: "stories", Metric: "stories_shared", Target: 10, Tier: RewardTierGold, Emoji: "🌈", Accent: "#c026d3"},
		{Code: "story_50", Title: "อินฟลูเอนเซอร์สภานักเรียน", Description: "แชร์ภาพหรือการ์ดลง IG Story ครบ 50 ครั้ง", Category: "stories", Metric: "stories_shared", Target: 50, Tier: RewardTierMythic, Emoji: "🎬", Accent: "#9333ea"},

		// AI Explorer milestones (2 tiers)
		{Code: "ai_10", Title: "นักค้นหาพลัง AI", Description: "ใช้งาน AI ค้นหาภาพหรือใบหน้าครบ 10 ครั้ง", Category: "ai", Metric: "ai_searches", Target: 10, Tier: RewardTierSilver, Emoji: "🤖", Accent: "#8b5cf6"},
		{Code: "ai_50", Title: "ปรมาจารย์ AI แกลเลอรี่", Description: "ใช้งาน AI ค้นหาภาพหรือใบหน้าครบ 50 ครั้ง", Category: "ai", Metric: "ai_searches", Target: 50, Tier: RewardTierDiamond, Emoji: "🧠", Accent: "#7c3aed"},
	}
}
