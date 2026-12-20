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
	"fmt"
	"math"
	"net/url"
	"regexp"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
)

var thaiGradePattern = regexp.MustCompile(`ม\.?\s*([1-6])`)

func parseThaiGrade(classRoom string, isLoggedIn bool) string {
	trimmed := strings.TrimSpace(classRoom)
	if trimmed != "" {
		if m := thaiGradePattern.FindStringSubmatch(trimmed); len(m) == 2 {
			return "ม." + m[1]
		}
		// Fallback numeric prefix like "4/8"
		if len(trimmed) >= 2 && trimmed[0] >= '1' && trimmed[0] <= '6' && (trimmed[1] == '/' || trimmed[1] == '.') {
			return "ม." + string(trimmed[0])
		}
		return "บุคลากร / อื่น ๆ"
	}
	if !isLoggedIn {
		return "ผู้เยี่ยมชม (ไม่ล็อกอิน)"
	}
	return "บุคลากร / ไม่ระบุชั้น"
}

func normalizeClassRoom(classRoom string) string {
	trimmed := strings.TrimSpace(classRoom)
	if trimmed == "" {
		return ""
	}
	return strings.ReplaceAll(trimmed, " ", "")
}

func normalizeDeviceLabel(dev string) string {
	switch strings.ToLower(strings.TrimSpace(dev)) {
	case "mobile":
		return "มือถือ (Mobile)"
	case "tablet":
		return "แท็บเล็ต (Tablet)"
	case "desktop":
		return "คอมพิวเตอร์ (Desktop)"
	default:
		return "ไม่ระบุอุปกรณ์"
	}
}

func (r *VisionRepo) GetAIUsageAnalytics(ctx context.Context, rangeKey string) (*domain.AIUsageAnalytics, error) {
	loc, err := time.LoadLocation("Asia/Bangkok")
	if err != nil {
		loc = time.FixedZone("ICT", 7*3600)
	}
	nowUTC := time.Now().UTC()
	nowLocal := nowUTC.In(loc)

	var sinceUTC time.Time
	var bucketStep time.Duration
	var bucketCount int
	var startLocal time.Time

	switch strings.ToLower(strings.TrimSpace(rangeKey)) {
	case "24h":
		rangeKey = "24h"
		sinceUTC = nowUTC.Add(-24 * time.Hour)
		bucketStep = time.Hour
		bucketCount = 24
		startLocal = nowLocal.Truncate(time.Hour).Add(-23 * time.Hour)
	case "30d":
		rangeKey = "30d"
		sinceUTC = nowUTC.Add(-30 * 24 * time.Hour)
		bucketStep = 24 * time.Hour
		bucketCount = 30
		y, m, d := nowLocal.Date()
		startLocal = time.Date(y, m, d, 0, 0, 0, 0, loc).AddDate(0, 0, -29)
	case "90d":
		rangeKey = "90d"
		sinceUTC = nowUTC.Add(-90 * 24 * time.Hour)
		bucketStep = 24 * time.Hour
		bucketCount = 90
		y, m, d := nowLocal.Date()
		startLocal = time.Date(y, m, d, 0, 0, 0, 0, loc).AddDate(0, 0, -89)
	default:
		rangeKey = "7d"
		sinceUTC = nowUTC.Add(-7 * 24 * time.Hour)
		bucketStep = 24 * time.Hour
		bucketCount = 7
		y, m, d := nowLocal.Date()
		startLocal = time.Date(y, m, d, 0, 0, 0, 0, loc).AddDate(0, 0, -6)
	}

	out := &domain.AIUsageAnalytics{
		Range:           rangeKey,
		GeneratedAt:     nowUTC,
		Timeline:        make([]domain.AIUsageTimelinePoint, bucketCount),
		HourlyFrequency: make([]domain.AIUsageHourBucket, 24),
		ByGrade:         []domain.AIUsageGradeBucket{},
		TopClassrooms:   []domain.AIUsageClassroomBucket{},
		TopQueries:      []domain.AIUsageQueryStat{},
		TopCategories:   []domain.AIUsageCategoryStat{},
		ByDevice:        []domain.AIUsageDeviceStat{},
	}

	// Pre-initialize 24-hour ICT buckets
	for h := 0; h < 24; h++ {
		out.HourlyFrequency[h] = domain.AIUsageHourBucket{
			Hour:  h,
			Label: fmt.Sprintf("%02d:00", h),
		}
	}

	// Pre-initialize continuous timeline buckets
	timelineUsers := make([]map[string]struct{}, bucketCount)
	for i := 0; i < bucketCount; i++ {
		var bt time.Time
		var lbl string
		if rangeKey == "24h" {
			bt = startLocal.Add(time.Duration(i) * bucketStep)
			lbl = bt.Format("15:00")
		} else {
			bt = startLocal.AddDate(0, 0, i)
			lbl = bt.Format("02/01")
		}
		out.Timeline[i] = domain.AIUsageTimelinePoint{
			Label:     lbl,
			BucketISO: bt.Format(time.RFC3339),
		}
		timelineUsers[i] = make(map[string]struct{})
	}

	// 1. All-time PDPA Face consent / profile / ban stats + consented breakdown by grade & classroom
	gradeConsented := make(map[string]int64)
	classConsented := make(map[string]int64)
	{
		const qConsented = `
			SELECT DISTINCT ON (c.user_id)
				c.user_id,
				COALESCE(NULLIF(TRIM(u.class_room), ''), NULLIF(TRIM(ss.class_room), ''), '') AS class_room
			FROM user_face_consents c
			JOIN users u ON u.id = c.user_id
			LEFT JOIN school_students ss ON ss.student_id = u.student_id
			WHERE c.revoked_at IS NULL
			ORDER BY c.user_id, c.accepted_at DESC`
		if rows, qErr := r.pool.Query(ctx, qConsented); qErr == nil {
			for rows.Next() {
				var uid uuid.UUID
				var cls string
				if sErr := rows.Scan(&uid, &cls); sErr == nil {
					out.Summary.TotalFaceConsented++
					g := parseThaiGrade(cls, true)
					gradeConsented[g]++
					if nc := normalizeClassRoom(cls); nc != "" {
						classConsented[nc]++
					}
				}
			}
			rows.Close()
		}
		_ = r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM user_face_profiles`).Scan(&out.Summary.TotalFaceProfiles)
		_ = r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM user_face_security WHERE is_permanently_banned = TRUE`).Scan(&out.Summary.TotalFaceBanned)
	}

	// 2. Fetch AI usage events from system_activity_logs joined with users & school_students
	const qEvents = `
		SELECT
			l.created_at,
			l.actor_user_id,
			l.visitor_key,
			l.path,
			l.query_string,
			l.latency_ms,
			l.device_type,
			COALESCE(NULLIF(TRIM(u.class_room), ''), NULLIF(TRIM(ss.class_room), ''), '') AS class_room
		FROM system_activity_logs l
		LEFT JOIN users u ON u.id = l.actor_user_id
		LEFT JOIN school_students ss ON ss.student_id = u.student_id
		WHERE l.created_at >= $1
		  AND l.status_code BETWEEN 200 AND 299
		  AND (
			l.path IN ('/api/v1/face/search', '/api/v1/face/my-photos', '/api/v1/face/profile', '/api/v1/face/consent')
			OR (l.path = '/api/v1/photos' AND (l.query_string LIKE '%q=%' OR l.query_string LIKE '%ai_category=%'))
		  )
		ORDER BY l.created_at ASC
		LIMIT 50000`

	rows, err := r.pool.Query(ctx, qEvents, sinceUTC)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	allUsers := make(map[string]struct{})
	faceUsers := make(map[string]struct{})
	visionUsers := make(map[string]struct{})

	type gradeAgg struct {
		users          map[string]struct{}
		faceUsers      map[string]struct{}
		visionUsers    map[string]struct{}
		faceSearches   int64
		visionSearches int64
	}
	gradeMap := make(map[string]*gradeAgg)
	getGrade := func(g string) *gradeAgg {
		ga, ok := gradeMap[g]
		if !ok {
			ga = &gradeAgg{
				users:       make(map[string]struct{}),
				faceUsers:   make(map[string]struct{}),
				visionUsers: make(map[string]struct{}),
			}
			gradeMap[g] = ga
		}
		return ga
	}

	type classAgg struct {
		grade          string
		users          map[string]struct{}
		faceSearches   int64
		visionSearches int64
	}
	classMap := make(map[string]*classAgg)
	getClass := func(cls, grade string) *classAgg {
		ca, ok := classMap[cls]
		if !ok {
			ca = &classAgg{
				grade: grade,
				users: make(map[string]struct{}),
			}
			classMap[cls] = ca
		}
		return ca
	}

	type termAgg struct {
		count int64
		users map[string]struct{}
	}
	queryMap := make(map[string]*termAgg)
	catMap := make(map[string]*termAgg)
	deviceMap := make(map[string]*termAgg)

	var faceLatSum float64
	var faceLatCount int64
	var visionLatSum float64
	var visionLatCount int64

	for rows.Next() {
		var (
			createdAt  time.Time
			actorUID   *uuid.UUID
			visitorKey string
			path       string
			qs         string
			latencyMs  float64
			deviceType string
			classRoom  string
		)
		if err := rows.Scan(&createdAt, &actorUID, &visitorKey, &path, &qs, &latencyMs, &deviceType, &classRoom); err != nil {
			continue
		}

		isFaceSearch := path == "/api/v1/face/search" || path == "/api/v1/face/my-photos" || path == "/api/v1/face/profile"
		isFaceConsent := path == "/api/v1/face/consent"
		var visionQ, visionCat string
		isVisionText := false
		isVisionCat := false

		if path == "/api/v1/photos" {
			vals, parseErr := url.ParseQuery(qs)
			if parseErr == nil {
				visionQ = strings.TrimSpace(vals.Get("q"))
				visionCat = strings.TrimSpace(vals.Get("ai_category"))
			}
			isVisionText = visionQ != ""
			isVisionCat = visionCat != ""
			if !isVisionText && !isVisionCat {
				continue
			}
		}

		isLoggedIn := actorUID != nil && *actorUID != uuid.Nil
		actorKey := ""
		if isLoggedIn {
			actorKey = "u:" + actorUID.String()
		} else if strings.TrimSpace(visitorKey) != "" {
			actorKey = "v:" + strings.TrimSpace(visitorKey)
		} else {
			actorKey = "anon"
		}

		grade := parseThaiGrade(classRoom, isLoggedIn)
		normClass := normalizeClassRoom(classRoom)
		ga := getGrade(grade)
		var ca *classAgg
		if normClass != "" {
			ca = getClass(normClass, grade)
		}

		allUsers[actorKey] = struct{}{}
		ga.users[actorKey] = struct{}{}
		if ca != nil {
			ca.users[actorKey] = struct{}{}
		}

		localTime := createdAt.In(loc)
		hour := localTime.Hour()

		// Find timeline bucket index
		bucketIdx := -1
		if rangeKey == "24h" {
			diff := int(localTime.Truncate(time.Hour).Sub(startLocal) / time.Hour)
			if diff >= 0 && diff < bucketCount {
				bucketIdx = diff
			}
		} else {
			y, m, d := localTime.Date()
			dayLocal := time.Date(y, m, d, 0, 0, 0, 0, loc)
			diff := int(math.Round(dayLocal.Sub(startLocal).Hours() / 24.0))
			if diff >= 0 && diff < bucketCount {
				bucketIdx = diff
			}
		}
		if bucketIdx >= 0 {
			timelineUsers[bucketIdx][actorKey] = struct{}{}
		}

		if isFaceConsent {
			faceUsers[actorKey] = struct{}{}
			ga.faceUsers[actorKey] = struct{}{}
			continue
		}

		if isFaceSearch {
			out.Summary.FaceSearches++
			faceUsers[actorKey] = struct{}{}
			ga.faceUsers[actorKey] = struct{}{}
			ga.faceSearches++
			if ca != nil {
				ca.faceSearches++
			}
			out.HourlyFrequency[hour].FaceSearches++
			out.HourlyFrequency[hour].Total++
			if bucketIdx >= 0 {
				out.Timeline[bucketIdx].FaceSearches++
			}
			if latencyMs > 0 {
				faceLatSum += latencyMs
				faceLatCount++
			}
		}

		if isVisionText || isVisionCat {
			visionUsers[actorKey] = struct{}{}
			ga.visionUsers[actorKey] = struct{}{}
			if isVisionText {
				out.Summary.VisionTextSearches++
				if bucketIdx >= 0 {
					out.Timeline[bucketIdx].VisionText++
				}
				qNorm := strings.ToLower(visionQ)
				if len([]rune(qNorm)) > 60 {
					qNorm = string([]rune(qNorm)[:60])
				}
				ta, ok := queryMap[qNorm]
				if !ok {
					ta = &termAgg{users: make(map[string]struct{})}
					queryMap[qNorm] = ta
				}
				ta.count++
				ta.users[actorKey] = struct{}{}
			}
			if isVisionCat {
				out.Summary.VisionCategoryFilters++
				if bucketIdx >= 0 {
					out.Timeline[bucketIdx].VisionCategory++
				}
				ta, ok := catMap[visionCat]
				if !ok {
					ta = &termAgg{users: make(map[string]struct{})}
					catMap[visionCat] = ta
				}
				ta.count++
				ta.users[actorKey] = struct{}{}
			}
			ga.visionSearches++
			if ca != nil {
				ca.visionSearches++
			}
			out.HourlyFrequency[hour].VisionSearches++
			out.HourlyFrequency[hour].Total++
			if latencyMs > 0 {
				visionLatSum += latencyMs
				visionLatCount++
			}
		}

		devLabel := normalizeDeviceLabel(deviceType)
		da, ok := deviceMap[devLabel]
		if !ok {
			da = &termAgg{users: make(map[string]struct{})}
			deviceMap[devLabel] = da
		}
		da.count++
		da.users[actorKey] = struct{}{}
	}

	// Fill unique users per timeline point
	for i := 0; i < bucketCount; i++ {
		out.Timeline[i].UniqueUsers = int64(len(timelineUsers[i]))
	}

	// Compute peak hour
	peakH := 0
	var peakC int64
	for h := 0; h < 24; h++ {
		if out.HourlyFrequency[h].Total > peakC {
			peakC = out.HourlyFrequency[h].Total
			peakH = h
		}
	}
	out.Summary.PeakHour = peakH
	out.Summary.PeakHourCount = peakC
	out.Summary.TotalUniqueUsers = int64(len(allUsers))
	out.Summary.FaceSearchUsers = int64(len(faceUsers))
	out.Summary.VisionSearchUsers = int64(len(visionUsers))
	out.Summary.TotalAISearches = out.Summary.FaceSearches + out.Summary.VisionTextSearches + out.Summary.VisionCategoryFilters
	if faceLatCount > 0 {
		out.Summary.FaceAvgLatencyMs = math.Round((faceLatSum/float64(faceLatCount))*10) / 10
	}
	if visionLatCount > 0 {
		out.Summary.VisionAvgLatencyMs = math.Round((visionLatSum/float64(visionLatCount))*10) / 10
	}

	// Build ordered grade breakdown (always include ม.1 - ม.6 so the chart is clean and comparable)
	gradeOrder := []string{
		"ม.1", "ม.2", "ม.3", "ม.4", "ม.5", "ม.6",
		"บุคลากร / ไม่ระบุชั้น",
		"บุคลากร / อื่น ๆ",
		"ผู้เยี่ยมชม (ไม่ล็อกอิน)",
	}
	for _, g := range gradeOrder {
		ga := gradeMap[g]
		cons := gradeConsented[g]
		isCoreGrade := strings.HasPrefix(g, "ม.")
		if !isCoreGrade && ga == nil && cons == 0 {
			continue
		}
		item := domain.AIUsageGradeBucket{
			Grade:          g,
			ConsentedUsers: cons,
		}
		if ga != nil {
			item.UniqueUsers = int64(len(ga.users))
			item.FaceUsers = int64(len(ga.faceUsers))
			item.VisionUsers = int64(len(ga.visionUsers))
			item.FaceSearches = ga.faceSearches
			item.VisionSearches = ga.visionSearches
			item.TotalUses = ga.faceSearches + ga.visionSearches
		}
		out.ByGrade = append(out.ByGrade, item)
	}

	// Include consented-only classrooms so classrooms with PDPA Face enrollments also appear
	for cls, cons := range classConsented {
		if _, exists := classMap[cls]; !exists && cons > 0 {
			getClass(cls, parseThaiGrade(cls, true))
		}
	}
	classList := make([]domain.AIUsageClassroomBucket, 0, len(classMap))
	for cls, ca := range classMap {
		classList = append(classList, domain.AIUsageClassroomBucket{
			ClassRoom:      cls,
			Grade:          ca.grade,
			UniqueUsers:    int64(len(ca.users)),
			ConsentedUsers: classConsented[cls],
			FaceSearches:   ca.faceSearches,
			VisionSearches: ca.visionSearches,
			TotalUses:      ca.faceSearches + ca.visionSearches,
		})
	}
	sort.Slice(classList, func(i, j int) bool {
		if classList[i].TotalUses != classList[j].TotalUses {
			return classList[i].TotalUses > classList[j].TotalUses
		}
		if classList[i].UniqueUsers != classList[j].UniqueUsers {
			return classList[i].UniqueUsers > classList[j].UniqueUsers
		}
		if classList[i].ConsentedUsers != classList[j].ConsentedUsers {
			return classList[i].ConsentedUsers > classList[j].ConsentedUsers
		}
		return classList[i].ClassRoom < classList[j].ClassRoom
	})
	if len(classList) > 50 {
		classList = classList[:50]
	}
	out.TopClassrooms = classList

	// Top Queries (up to 200 so Admin can show Top 20 + Expand All)
	qList := make([]domain.AIUsageQueryStat, 0, len(queryMap))
	for q, ta := range queryMap {
		qList = append(qList, domain.AIUsageQueryStat{
			Query:       q,
			Count:       ta.count,
			UniqueUsers: int64(len(ta.users)),
		})
	}
	sort.Slice(qList, func(i, j int) bool {
		if qList[i].Count != qList[j].Count {
			return qList[i].Count > qList[j].Count
		}
		return qList[i].Query < qList[j].Query
	})
	if len(qList) > 200 {
		qList = qList[:200]
	}
	out.TopQueries = qList

	// Top Categories (up to 100 so Admin can inspect all popular granular categories)
	cList := make([]domain.AIUsageCategoryStat, 0, len(catMap))
	for c, ta := range catMap {
		cList = append(cList, domain.AIUsageCategoryStat{
			Category:    c,
			Count:       ta.count,
			UniqueUsers: int64(len(ta.users)),
		})
	}
	sort.Slice(cList, func(i, j int) bool {
		if cList[i].Count != cList[j].Count {
			return cList[i].Count > cList[j].Count
		}
		return cList[i].Category < cList[j].Category
	})
	if len(cList) > 100 {
		cList = cList[:100]
	}
	out.TopCategories = cList

	// Device breakdown
	dList := make([]domain.AIUsageDeviceStat, 0, len(deviceMap))
	for d, ta := range deviceMap {
		dList = append(dList, domain.AIUsageDeviceStat{
			Device:      d,
			Count:       ta.count,
			UniqueUsers: int64(len(ta.users)),
		})
	}
	sort.Slice(dList, func(i, j int) bool {
		return dList[i].Count > dList[j].Count
	})
	out.ByDevice = dList

	return out, nil
}
