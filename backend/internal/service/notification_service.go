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
	"fmt"
	"log/slog"
	"net/url"
	"strconv"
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

type uploadDigestBucket struct {
	uploaderID       uuid.UUID
	uploaderName     string
	uploaderEmail    string
	photographerName string
	eventID          uuid.UUID
	albumID          uuid.UUID
	eventSlug        string
	eventTitle       string
	albumSlug        string
	albumTitle       string
	isPublished      bool
	shortCodes       []string
	filenames        []string
	totalBytes       int64
	count            int
	firstUploadedAt  time.Time
	lastUploadedAt   time.Time
	timer            *time.Timer
}

type NotificationService struct {
	cfg          *config.Config
	mailer       *integrations.SMTPMailer
	notifs       *repository.NotificationRepo
	users        *repository.UserRepo
	eventsAlbums *repository.EventAlbumRepo
	log          *slog.Logger
	loc          *time.Location

	mu      sync.Mutex
	buckets map[string]*uploadDigestBucket
	wg      sync.WaitGroup
	sem     chan struct{}
}

func NewNotificationService(
	cfg *config.Config,
	mailer *integrations.SMTPMailer,
	notifs *repository.NotificationRepo,
	users *repository.UserRepo,
	eventsAlbums *repository.EventAlbumRepo,
	log *slog.Logger,
) *NotificationService {
	loc, err := time.LoadLocation(cfg.AppTimezone)
	if err != nil {
		loc = time.FixedZone("ICT", 7*3600)
	}
	return &NotificationService{
		cfg:          cfg,
		mailer:       mailer,
		notifs:       notifs,
		users:        users,
		eventsAlbums: eventsAlbums,
		log:          log,
		loc:          loc,
		buckets:      make(map[string]*uploadDigestBucket),
		sem:          make(chan struct{}, 8),
	}
}

func (s *NotificationService) runAsync(fn func()) {
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		s.sem <- struct{}{}
		defer func() { <-s.sem }()
		fn()
	}()
}

func (s *NotificationService) publicURL(path string) string {
	return "https://" + s.cfg.GalleryPublicHost + path
}

func (s *NotificationService) adminURL(path string) string {
	return "https://" + s.cfg.GalleryAdminHost + path
}

func (s *NotificationService) nowThai() string {
	return time.Now().In(s.loc).Format("02/01/2006 15:04:05 น.")
}

func (s *NotificationService) centralEmail() string {
	if len(s.cfg.CouncilCentralEmail) > 0 {
		return s.cfg.CouncilCentralEmail
	}
	if len(s.cfg.InitialAdminEmails) > 0 {
		return s.cfg.InitialAdminEmails[0]
	}
	return ""
}

func (s *NotificationService) enqueueBccChunks(msg integrations.EmailMessage, bcc []string) {
	if len(bcc) == 0 {
		return
	}
	central := s.centralEmail()
	const batchSize = 50
	for i := 0; i < len(bcc); i += batchSize {
		end := i + batchSize
		if end > len(bcc) {
			end = len(bcc)
		}
		chunk := bcc[i:end]
		copyMsg := msg
		if len(central) > 0 {
			copyMsg.To = []string{central}
		} else {
			copyMsg.To = []string{chunk[0]}
		}
		copyMsg.Bcc = chunk
		s.mailer.Enqueue(copyMsg)
	}
}

func (s *NotificationService) collectAdminAndCouncilEmails(ctx context.Context) []string {
	out := make([]string, 0, 90)
	if central := s.centralEmail(); len(central) > 0 {
		out = append(out, central)
	}
	out = append(out, s.cfg.InitialAdminEmails...)
	if dbEmails, err := s.users.ListActiveAdminEmails(ctx, s.cfg.AllowedSchoolDomain); err == nil {
		out = append(out, dbEmails...)
	} else {
		s.log.Warn("failed_listing_admin_emails_for_notification", "error", err.Error())
	}
	return out
}

func roleLabelThai(role domain.UserRole) string {
	switch role {
	case domain.RoleSuperAdmin:
		return "แอดมินระดับสูง (Super Admin)"
	case domain.RoleAdmin:
		return "แอดมินสภา"
	case domain.RolePhotographer:
		return "ช่างภาพสภา"
	default:
		return "นักเรียน / สมาชิก"
	}
}

func takedownCategoryThai(cat string) string {
	switch strings.ToLower(strings.TrimSpace(cat)) {
	case "privacy":
		return "ขอปกป้องความเป็นส่วนตัว (PDPA)"
	case "inappropriate":
		return "เนื้อหาไม่เหมาะสม"
	case "wrong_credit":
		return "เครดิตช่างภาพไม่ถูกต้อง"
	default:
		return "เหตุผลอื่น ๆ"
	}
}

func summarizeUA(ua string) string {
	s := strings.TrimSpace(ua)
	if len(s) == 0 {
		return "ไม่ระบุอุปกรณ์"
	}
	if len(s) > 120 {
		return s[:120] + "..."
	}
	return s
}

func formatBytesHuman(b int64) string {
	if b >= 1024*1024*1024 {
		return fmt.Sprintf("%.2f GB", float64(b)/(1024*1024*1024))
	}
	if b >= 1024*1024 {
		return fmt.Sprintf("%.1f MB", float64(b)/(1024*1024))
	}
	if b >= 1024 {
		return fmt.Sprintf("%.0f KB", float64(b)/1024)
	}
	return fmt.Sprintf("%d B", b)
}

// NotifyLogin sends a security login alert email to the signed-in user (and central council on admin portal login).
func (s *NotificationService) NotifyLogin(user *domain.User, isAdminPortal bool, ip, ua string) {
	if user == nil || len(user.Email) == 0 {
		return
	}
	portalName := "แกลเลอรี่หลัก (gallery.example.org)"
	portalURL := s.publicURL("/")
	btnLabel := "เปิดหน้าแกลเลอรี่"
	if isAdminPortal {
		portalName = "พอร์ทัลหลังบ้านสภา (admin.example.org)"
		portalURL = s.adminURL("/admin")
		btnLabel = "เปิดระบบหลังบ้านสภา"
	}

	nowStr := s.nowThai()
	fields := []integrations.EmailField{
		{Label: "ชื่อผู้ใช้งาน", Value: user.DisplayName},
		{Label: "อีเมลบัญชี", Value: user.Email},
		{Label: "ระดับสิทธิ์", Value: roleLabelThai(user.Role)},
		{Label: "ช่องทางเข้าสู่ระบบ", Value: portalName},
		{Label: "เวลาที่เข้าสู่ระบบ", Value: nowStr},
		{Label: "IP Address", Value: ip},
		{Label: "เบราว์เซอร์/อุปกรณ์", Value: summarizeUA(ua)},
	}

	s.mailer.Enqueue(integrations.EmailMessage{
		To:       []string{user.Email},
		Subject:  fmt.Sprintf("[แจ้งเตือนเข้าสู่ระบบ] %s — %s", portalName, nowStr),
		Badge:    "แจ้งเตือนการเข้าสู่ระบบ",
		Accent:   "#7c3aed",
		Headline: "มีการเข้าสู่ระบบบัญชีของคุณ",
		Intro:    "ระบบคลังภาพกิจกรรมสภานักเรียนตรวจพบการเข้าสู่ระบบด้วยบัญชี Google ของคุณ หากเป็นการเข้าใช้งานของคุณเอง ไม่จำเป็นต้องดำเนินการใด ๆ",
		Fields:   fields,
		BodyNote: "หากคุณไม่ได้เป็นผู้เข้าสู่ระบบครั้งนี้ กรุณาติดต่อสภาฝ่าย IT ทันทีที่ @your_it_support_ig เพื่อเพิกถอนเซสชันและตรวจสอบความปลอดภัย",
		Buttons: []integrations.EmailButton{
			{Label: btnLabel, URL: portalURL, Primary: true},
		},
	})

	// Also notify central council inbox when staff/admins log in to the admin portal
	if isAdminPortal {
		central := s.centralEmail()
		if len(central) > 0 && !security.SecureEqualFold(central, user.Email) {
			s.mailer.Enqueue(integrations.EmailMessage{
				To:       []string{central},
				Subject:  fmt.Sprintf("[หลังบ้านสภา] %s เข้าสู่ระบบหลังบ้าน", user.DisplayName),
				Badge:    "บันทึกการเข้าสู่ระบบหลังบ้าน",
				Accent:   "#7c3aed",
				Headline: fmt.Sprintf("%s เข้าสู่ระบบหลังบ้านสภา", user.DisplayName),
				Intro:    "แจ้งเตือนเพื่อความปลอดภัยของสภานักเรียน เมื่อมีกรรมการสภาหรือช่างภาพเข้าสู่ระบบพอร์ทัลหลังบ้าน",
				Fields:   fields,
				Buttons: []integrations.EmailButton{
					{Label: "ตรวจสอบ Audit Logs", URL: s.adminURL("/admin/audit"), Primary: true},
				},
			})
		}
	}
}

// NotifyTakedownSubmitted alerts ALL active admins, super_admins, and the central council email
// (both via email + instant in-app admin notification with quick action buttons) AND confirms to the reporter.
func (s *NotificationService) NotifyTakedownSubmitted(report *domain.TakedownReport, photo *domain.PhotoRecord, actor *domain.User) {
	if report == nil || photo == nil || actor == nil {
		return
	}
	s.runAsync(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()

		manageURL := s.adminURL("/admin/takedowns?highlight=" + report.ID.String())
		photoURL := s.publicURL("/p/" + photo.ShortCode)
		catThai := takedownCategoryThai(report.ReasonCategory)
		nowStr := s.nowThai()

		// 1. Persist urgent in-app notification for ALL admins & super_admins
		msgText := fmt.Sprintf("ผู้แจ้ง: %s (%s) • หมวด: %s", actor.DisplayName, actor.Email, catThai)
		if len(report.ReasonDetail) > 0 {
			msgText += " • " + report.ReasonDetail
		}
		_, err := s.notifs.Create(ctx, repository.CreateNotificationInput{
			Audience:             "admins",
			Kind:                 "takedown_report",
			Severity:             "urgent",
			Title:                fmt.Sprintf("คำร้องแจ้งขอลบรูปใหม่ #%s", photo.ShortCode),
			Message:              msgText,
			ActorName:            actor.DisplayName,
			PrimaryActionLabel:   "จัดการคำร้องทันที",
			PrimaryActionURL:     "/admin/takedowns?highlight=" + report.ID.String(),
			SecondaryActionLabel: "ดูรูปภาพ",
			SecondaryActionURL:   photoURL,
			RefType:              "takedown_report",
			RefID:                report.ID.String(),
		})
		if err != nil {
			s.log.Warn("failed_inserting_takedown_notification", "error", err.Error())
		}

		// 2. Email central council + EVERY active admin & super_admin (personal & school emails, deduplicated via BCC)
		recipients := s.collectAdminAndCouncilEmails(ctx)
		central := s.centralEmail()
		toList := []string{}
		if len(central) > 0 {
			toList = append(toList, central)
		}
		s.mailer.Enqueue(integrations.EmailMessage{
			To:       toList,
			Bcc:      recipients,
			Subject:  fmt.Sprintf("[ด่วน PDPA] มีคำร้องแจ้งขอลบรูป #%s โดย %s", photo.ShortCode, actor.DisplayName),
			Badge:    "คำร้องแจ้งขอลบรูป (PDPA ด่วน)",
			Accent:   "#e11d48",
			Headline: fmt.Sprintf("มีรายงานแจ้งขอลบรูปภาพ #%s เข้ามาใหม่", photo.ShortCode),
			Intro:    "กรุณาตรวจสอบและดำเนินการพิจารณาคำร้องโดยเร็ว หากอนุมัติระบบจะซ่อนรูป ย้ายออกจาก SSD เข้า Quarantine และล้าง Cache อัตโนมัติทันที",
			Fields: []integrations.EmailField{
				{Label: "รหัสรูปภาพ", Value: "#" + photo.ShortCode},
				{Label: "กิจกรรม / อัลบั้ม", Value: fmt.Sprintf("%s (%s)", photo.EventTitle, photo.AlbumTitle)},
				{Label: "ผู้แจ้งคำร้อง", Value: fmt.Sprintf("%s (%s)", actor.DisplayName, actor.Email)},
				{Label: "หมวดเหตุผล", Value: catThai},
				{Label: "เวลาที่แจ้ง", Value: nowStr},
			},
			BodyNote: report.ReasonDetail,
			Buttons: []integrations.EmailButton{
				{Label: "เปิดดูและจัดการคำร้องทันที", URL: manageURL, Primary: true},
				{Label: "ดูรูปภาพต้นทาง", URL: photoURL, Primary: false},
			},
		})

		// 3. Confirmation email to the student reporter
		s.mailer.Enqueue(integrations.EmailMessage{
			To:       []string{actor.Email},
			Subject:  fmt.Sprintf("[ยืนยันรับคำร้อง] คำร้องขอลบรูป #%s อยู่ระหว่างรอตรวจสอบ", photo.ShortCode),
			Badge:    "ยืนยันการส่งคำร้อง PDPA",
			Accent:   "#7c3aed",
			Headline: fmt.Sprintf("สภานักเรียนได้รับคำร้องขอลบรูป #%s แล้ว", photo.ShortCode),
			Intro:    "ระบบได้แจ้งเตือนไปยังคณะกรรมการสภานักเรียนและผู้ดูแลระบบทุกคนเรียบร้อยแล้ว คุณสามารถติดตามสถานะคำร้องได้ตลอดเวลา",
			Fields: []integrations.EmailField{
				{Label: "รหัสรูปภาพ", Value: "#" + photo.ShortCode},
				{Label: "หมวดเหตุผล", Value: catThai},
				{Label: "เวลาที่ส่งคำร้อง", Value: nowStr},
			},
			Buttons: []integrations.EmailButton{
				{Label: "ติดตามสถานะคำร้องของฉัน", URL: s.publicURL("/my-reports"), Primary: true},
			},
		})
	})
}

// NotifyTakedownResolved emails the student reporter and creates a personal in-app alert when reviewed.
func (s *NotificationService) NotifyTakedownResolved(reporterUserID uuid.UUID, reporterEmail, photoShortCode string, approved bool, reviewNote, adminName string) {
	s.runAsync(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()

		statusText := "ปฏิเสธคำร้อง"
		severity := "warning"
		accent := "#d97706"
		headline := fmt.Sprintf("ผลการพิจารณาคำร้องรูป #%s: ไม่สามารถดำเนินการลบได้", photoShortCode)
		if approved {
			statusText = "อนุมัติและซ่อนรูปเรียบร้อยแล้ว"
			severity = "success"
			accent = "#059669"
			headline = fmt.Sprintf("อนุมัติคำร้องและซ่อนรูป #%s เรียบร้อยแล้ว", photoShortCode)
		}

		_, _ = s.notifs.Create(ctx, repository.CreateNotificationInput{
			Audience:           "user",
			TargetUserID:       &reporterUserID,
			Kind:               "takedown_resolved",
			Severity:           severity,
			Title:              fmt.Sprintf("อัปเดตคำร้องรูป #%s: %s", photoShortCode, statusText),
			Message:            strings.TrimSpace(reviewNote),
			ActorName:          adminName,
			PrimaryActionLabel: "ดูคำร้องของฉัน",
			PrimaryActionURL:   "/my-reports",
			RefType:            "takedown_report",
			RefID:              photoShortCode,
		})

		if len(reporterEmail) > 0 {
			s.mailer.Enqueue(integrations.EmailMessage{
				To:       []string{reporterEmail},
				Subject:  fmt.Sprintf("[แจ้งผลคำร้อง PDPA] รูป #%s — %s", photoShortCode, statusText),
				Badge:    "ผลการพิจารณาคำร้อง PDPA",
				Accent:   accent,
				Headline: headline,
				Intro:    "คณะกรรมการสภานักเรียนได้ดำเนินการตรวจสอบคำร้องขอลบรูปของคุณเรียบร้อยแล้ว",
				Fields: []integrations.EmailField{
					{Label: "รหัสรูปภาพ", Value: "#" + photoShortCode},
					{Label: "ผลการพิจารณา", Value: statusText},
					{Label: "ผู้พิจารณา", Value: adminName},
					{Label: "เวลาที่ดำเนินการ", Value: s.nowThai()},
				},
				BodyNote: reviewNote,
				Buttons: []integrations.EmailButton{
					{Label: "เปิดดูประวัติคำร้องของฉัน", URL: s.publicURL("/my-reports"), Primary: true},
				},
			})
		}
	})
}

// NotifyPhotoUploaded aggregates burst photo uploads per (uploader, event, album) over a 25-second window,
// then sends ONE clean summary email to the central council mailbox + ONE live in-app notification for everyone.
func (s *NotificationService) NotifyPhotoUploaded(
	actor *domain.User,
	photographerID, eventID, albumID uuid.UUID,
	shortCode, filename string,
	fileSize int64,
) {
	if actor == nil {
		return
	}
	s.runAsync(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
		defer cancel()

		eventSlug, eventTitle, albumSlug, albumTitle, isPublished, _ := s.eventsAlbums.FindEventAndAlbumNames(ctx, eventID, albumID)
		photoCredit := actor.DisplayName
		if photographerID != uuid.Nil && photographerID != actor.ID {
			if pUser, err := s.users.FindByID(ctx, photographerID); err == nil && pUser != nil && len(pUser.DisplayName) > 0 {
				photoCredit = pUser.DisplayName
			}
		}

		now := time.Now().UTC()
		key := actor.ID.String() + "|" + eventID.String() + "|" + albumID.String()

		s.mu.Lock()
		bucket, exists := s.buckets[key]
		if !exists {
			bucket = &uploadDigestBucket{
				uploaderID:       actor.ID,
				uploaderName:     actor.DisplayName,
				uploaderEmail:    actor.Email,
				photographerName: photoCredit,
				eventID:          eventID,
				albumID:          albumID,
				eventSlug:        eventSlug,
				eventTitle:       eventTitle,
				albumSlug:        albumSlug,
				albumTitle:       albumTitle,
				isPublished:      isPublished,
				shortCodes:       make([]string, 0, 10),
				filenames:        make([]string, 0, 10),
				firstUploadedAt:  now,
				lastUploadedAt:   now,
			}
			s.buckets[key] = bucket
		}
		bucket.lastUploadedAt = now
		bucket.count++
		bucket.totalBytes += fileSize
		if len(bucket.shortCodes) < 12 {
			bucket.shortCodes = append(bucket.shortCodes, "#"+shortCode)
		}
		if len(bucket.filenames) < 8 && len(strings.TrimSpace(filename)) > 0 {
			bucket.filenames = append(bucket.filenames, strings.TrimSpace(filename))
		}

		if bucket.count >= 50 {
			if bucket.timer != nil {
				bucket.timer.Stop()
			}
			delete(s.buckets, key)
			s.mu.Unlock()
			s.flushUploadBucket(bucket)
			return
		}

		if bucket.timer != nil {
			bucket.timer.Stop()
		}
		bucket.timer = time.AfterFunc(25*time.Second, func() {
			s.mu.Lock()
			b, ok := s.buckets[key]
			if ok {
				delete(s.buckets, key)
			}
			s.mu.Unlock()
			if ok && b != nil {
				s.flushUploadBucket(b)
			}
		})
		s.mu.Unlock()
	})
}

func (s *NotificationService) flushUploadBucket(b *uploadDigestBucket) {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	evTitle := b.eventTitle
	if len(evTitle) == 0 {
		evTitle = "กิจกรรมสภานักเรียน"
	}
	alTitle := b.albumTitle
	if len(alTitle) == 0 {
		alTitle = "อัลบั้มหลัก"
	}

	galleryPath := "/"
	q := url.Values{}
	if len(b.eventSlug) > 0 {
		q.Set("event", b.eventSlug)
	}
	if len(b.albumSlug) > 0 {
		q.Set("albums", b.albumSlug)
	}
	if b.uploaderID != uuid.Nil {
		q.Set("uploaded_by", b.uploaderID.String())
	}
	if !b.firstUploadedAt.IsZero() && !b.lastUploadedAt.IsZero() {
		q.Set("uploaded_from", strconv.FormatInt(b.firstUploadedAt.Unix()-15, 10))
		q.Set("uploaded_to", strconv.FormatInt(b.lastUploadedAt.Unix()+15, 10))
	}
	if len(b.photographerName) > 0 {
		q.Set("batch_label", b.photographerName)
	} else if len(b.uploaderName) > 0 {
		q.Set("batch_label", b.uploaderName)
	}
	q.Set("sort", string(domain.SortRecentlyUploaded))
	if encoded := q.Encode(); len(encoded) > 0 {
		galleryPath = "/?" + encoded
	}
	galleryURL := s.publicURL(galleryPath)
	manageURL := s.adminURL("/admin/photos")

	// 1. In-app live notification for ALL students/members (if published) — zero spam to student emails!
	audience := "all"
	if !b.isPublished {
		audience = "admins"
	}
	_, err := s.notifs.Create(ctx, repository.CreateNotificationInput{
		Audience:             audience,
		Kind:                 "photos_uploaded",
		Severity:             "success",
		Title:                fmt.Sprintf("อัปโหลดภาพใหม่เข้ามาแล้ว (+%d รูป)", b.count),
		Message:              fmt.Sprintf("เพิ่มภาพใหม่ %d รูป ในกิจกรรม %s (%s) โดย %s", b.count, evTitle, alTitle, b.photographerName),
		ActorName:            b.uploaderName,
		PrimaryActionLabel:   "เปิดดูภาพทันที",
		PrimaryActionURL:     galleryPath,
		SecondaryActionLabel: "จัดการรูปภาพ",
		SecondaryActionURL:   manageURL,
		RefType:              "event",
		RefID:                b.eventSlug,
	})
	if err != nil {
		s.log.Warn("failed_inserting_upload_notification", "error", err.Error())
	}

	// 1b. Event Drop Alert + Global Opted-In Upload Email Subscribers!
	if b.isPublished && b.eventID != uuid.Nil {
		bccEmails := make([]string, 0, 64)
		seenEmail := make(map[string]struct{}, 64)
		if central := strings.ToLower(strings.TrimSpace(s.centralEmail())); len(central) > 0 {
			seenEmail[central] = struct{}{}
		}

		subs, subErr := s.eventsAlbums.ClaimPendingDropAlertSubscribers(ctx, b.eventID)
		if subErr != nil {
			s.log.Warn("failed_claiming_event_drop_alerts", "error", subErr.Error())
		} else if len(subs) > 0 {
			for _, sub := range subs {
				uid := sub.UserID
				_, _ = s.notifs.Create(ctx, repository.CreateNotificationInput{
					Audience:           "user",
					TargetUserID:       &uid,
					Kind:               "event_drop",
					Severity:           "success",
					Title:              fmt.Sprintf("ภาพงาน %s ลงคลังแล้ว! (+%d รูป)", evTitle, b.count),
					Message:            fmt.Sprintf("อัลบั้ม %s เพิ่งอัปโหลดภาพใหม่ %d รูป โดย %s กดเปิดดูได้ทันที", alTitle, b.count, b.photographerName),
					ActorName:          b.photographerName,
					PrimaryActionLabel: "เปิดดูภาพทันที",
					PrimaryActionURL:   galleryPath,
					RefType:            "event",
					RefID:              b.eventSlug,
				})
				cleanMail := strings.ToLower(strings.TrimSpace(sub.Email))
				if len(cleanMail) > 0 {
					if _, dup := seenEmail[cleanMail]; !dup {
						seenEmail[cleanMail] = struct{}{}
						bccEmails = append(bccEmails, cleanMail)
					}
				}
			}
		}

		if optedIn, optErr := s.notifs.ListOptedInEmails(ctx, "uploads"); optErr == nil {
			for _, em := range optedIn {
				cleanMail := strings.ToLower(strings.TrimSpace(em))
				if len(cleanMail) > 0 {
					if _, dup := seenEmail[cleanMail]; !dup {
						seenEmail[cleanMail] = struct{}{}
						bccEmails = append(bccEmails, cleanMail)
					}
				}
			}
		}

		if len(bccEmails) > 0 {
			s.enqueueBccChunks(integrations.EmailMessage{
				Subject:  fmt.Sprintf("[ภาพลงคลังแล้ว] กิจกรรม %s (+%d รูปใหม่)", evTitle, b.count),
				Badge:    "แจ้งเตือนภาพกิจกรรมลงคลัง",
				Accent:   "#7c3aed",
				Headline: fmt.Sprintf("ภาพกิจกรรม %s ลงคลังพร้อมให้ชมแล้ว!", evTitle),
				Intro:    "ช่างภาพสภานักเรียนเพิ่งอัปโหลดภาพใหม่เข้าสู่คลังภาพเรียบร้อยแล้ว กดปุ่มด้านล่างเพื่อเปิดดูและดาวน์โหลดภาพความละเอียดต้นฉบับได้ทันที",
				Fields: []integrations.EmailField{
					{Label: "กิจกรรม", Value: evTitle},
					{Label: "อัลบั้มใหม่", Value: alTitle},
					{Label: "จำนวนภาพที่เพิ่มเข้ามา", Value: fmt.Sprintf("+%d รูป", b.count)},
					{Label: "ช่างภาพ", Value: b.photographerName},
					{Label: "เวลาอัปเดต", Value: s.nowThai()},
				},
				BodyNote: "คุณได้รับอีเมลนี้เนื่องจากเปิดรับการแจ้งเตือนทางอีเมลในเมนูการตั้งค่า (สามารถปิดได้ทุกเมื่อ)",
				Buttons: []integrations.EmailButton{
					{Label: "เปิดดูภาพชุดนี้ทันที", URL: galleryURL, Primary: true},
				},
			}, bccEmails)
		}
	}

	// 2. Summary email strictly to the central council email (council@example.org)
	central := s.centralEmail()
	if len(central) == 0 {
		return
	}
	codeSummary := strings.Join(b.shortCodes, ", ")
	if b.count > len(b.shortCodes) {
		codeSummary += fmt.Sprintf(" และอีก %d รูป", b.count-len(b.shortCodes))
	}
	fileNote := ""
	if len(b.filenames) > 0 {
		fileNote = "ไฟล์ตัวอย่างที่อัปโหลดเข้ามา:\n" + strings.Join(b.filenames, ", ")
		if b.count > len(b.filenames) {
			fileNote += fmt.Sprintf(" (+อีก %d ไฟล์)", b.count-len(b.filenames))
		}
	}
	s.mailer.Enqueue(integrations.EmailMessage{
		To:       []string{central},
		Subject:  fmt.Sprintf("[อัปโหลดภาพใหม่ +%d รูป] %s (%s) โดย %s", b.count, evTitle, alTitle, b.uploaderName),
		Badge:    "รายงานการอัปโหลดภาพใหม่",
		Accent:   "#7c3aed",
		Headline: fmt.Sprintf("มีการอัปโหลดภาพกิจกรรมใหม่ +%d รูป", b.count),
		Intro:    "แจ้งรายงานสรุปการอัปโหลดภาพเข้าสู่ระบบคลังภาพสภานักเรียน พร้อมลิงก์สำหรับเปิดดูหรือจัดการได้ทันที",
		Fields: []integrations.EmailField{
			{Label: "กิจกรรม (Event)", Value: evTitle},
			{Label: "อัลบั้ม (Album)", Value: alTitle},
			{Label: "จำนวนรูปที่อัปโหลด", Value: fmt.Sprintf("%d รูป (%s)", b.count, formatBytesHuman(b.totalBytes))},
			{Label: "ผู้อัปโหลด", Value: fmt.Sprintf("%s (%s)", b.uploaderName, b.uploaderEmail)},
			{Label: "เครดิตช่างภาพ", Value: b.photographerName},
			{Label: "รหัสรูปภาพ", Value: codeSummary},
			{Label: "เวลาสรุปรายการ", Value: s.nowThai()},
		},
		BodyNote: fileNote,
		Buttons: []integrations.EmailButton{
			{Label: "เปิดดูภาพในแกลเลอรี่ทันที", URL: galleryURL, Primary: true},
			{Label: "จัดการรูปภาพทันที", URL: manageURL, Primary: false},
		},
	})
}

// NotifyEventCreated notifies everyone in-app (when published) and emails the central council mailbox.
func (s *NotificationService) NotifyEventCreated(actor *domain.User, ev *domain.EventSummary) {
	if actor == nil || ev == nil {
		return
	}
	s.runAsync(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()

		galleryPath := "/?event=" + ev.Slug
		galleryURL := s.publicURL(galleryPath)
		manageURL := s.adminURL("/admin/events")

		if ev.IsPublished {
			_, _ = s.notifs.Create(ctx, repository.CreateNotificationInput{
				Audience:             "all",
				Kind:                 "event_created",
				Severity:             "info",
				Title:                fmt.Sprintf("เปิดคลังภาพกิจกรรมใหม่: %s", ev.Title),
				Message:              strings.TrimSpace(ev.Description),
				ActorName:            actor.DisplayName,
				PrimaryActionLabel:   "เปิดดูกิจกรรมทันที",
				PrimaryActionURL:     galleryPath,
				SecondaryActionLabel: "จัดการอีเวนต์",
				SecondaryActionURL:   manageURL,
				RefType:              "event",
				RefID:                ev.Slug,
			})
			if optedIn, optErr := s.notifs.ListOptedInEmails(ctx, "uploads"); optErr == nil && len(optedIn) > 0 {
				s.enqueueBccChunks(integrations.EmailMessage{
					Subject:  fmt.Sprintf("[เปิดคลังภาพกิจกรรมใหม่] %s", ev.Title),
					Badge:    "เปิดคลังภาพกิจกรรมใหม่",
					Accent:   "#7c3aed",
					Headline: fmt.Sprintf("เปิดคลังภาพกิจกรรมใหม่: %s", ev.Title),
					Intro:    "มีการเปิดคลังภาพกิจกรรมใหม่บนระบบคลังภาพสภานักเรียน โรงเรียนของคุณ (Your School)",
					Fields: []integrations.EmailField{
						{Label: "ชื่อกิจกรรม", Value: ev.Title},
						{Label: "วันที่จัดกิจกรรม", Value: ev.EventDate},
						{Label: "เวลาอัปเดต", Value: s.nowThai()},
					},
					BodyNote: ev.Description,
					Buttons: []integrations.EmailButton{
						{Label: "เปิดดูในแกลเลอรี่ทันที", URL: galleryURL, Primary: true},
					},
				}, optedIn)
			}
		}

		if central := s.centralEmail(); len(central) > 0 {
			visLabel := "เผยแพร่สาธารณะแล้ว"
			if !ev.IsPublished {
				visLabel = "แบบร่าง (ยังไม่เผยแพร่)"
			}
			s.mailer.Enqueue(integrations.EmailMessage{
				To:       []string{central},
				Subject:  fmt.Sprintf("[กิจกรรมใหม่] %s สร้างโดย %s", ev.Title, actor.DisplayName),
				Badge:    "สร้างกิจกรรม / คลังภาพใหม่",
				Accent:   "#7c3aed",
				Headline: fmt.Sprintf("สร้างกิจกรรมใหม่: %s", ev.Title),
				Intro:    "มีการสร้างอีเวนต์ใหม่ในระบบคลังภาพสภานักเรียน สามารถกดดูหรือจัดการได้ทันที",
				Fields: []integrations.EmailField{
					{Label: "ชื่อกิจกรรม", Value: ev.Title},
					{Label: "วันที่จัดกิจกรรม", Value: ev.EventDate},
					{Label: "สถานะการเผยแพร่", Value: visLabel},
					{Label: "ผู้สร้างรายการ", Value: fmt.Sprintf("%s (%s)", actor.DisplayName, actor.Email)},
					{Label: "เวลาที่สร้าง", Value: s.nowThai()},
				},
				BodyNote: ev.Description,
				Buttons: []integrations.EmailButton{
					{Label: "เปิดดูในแกลเลอรี่ทันที", URL: galleryURL, Primary: true},
					{Label: "จัดการอีเวนต์ทันที", URL: manageURL, Primary: false},
				},
			})
		}
	})
}

// NotifyAlbumCreated notifies everyone in-app (when published) and emails the central council mailbox.
func (s *NotificationService) NotifyAlbumCreated(actor *domain.User, eventID uuid.UUID, al *domain.AlbumSummary) {
	if actor == nil || al == nil {
		return
	}
	s.runAsync(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()

		eventSlug, eventTitle, eventPublished, _ := s.eventsAlbums.FindEventSummaryByID(ctx, eventID)
		if len(eventTitle) == 0 {
			eventTitle = "กิจกรรมสภานักเรียน"
		}
		galleryPath := "/"
		if len(eventSlug) > 0 {
			galleryPath = "/?event=" + eventSlug
		}
		galleryURL := s.publicURL(galleryPath)
		manageURL := s.adminURL("/admin/events")

		if al.IsPublished && eventPublished {
			_, _ = s.notifs.Create(ctx, repository.CreateNotificationInput{
				Audience:             "all",
				Kind:                 "album_created",
				Severity:             "info",
				Title:                fmt.Sprintf("เพิ่มอัลบั้มใหม่: %s", al.Title),
				Message:              fmt.Sprintf("อัลบั้มใหม่ในกิจกรรม %s", eventTitle),
				ActorName:            actor.DisplayName,
				PrimaryActionLabel:   "เปิดดูอัลบั้มทันที",
				PrimaryActionURL:     galleryPath,
				SecondaryActionLabel: "จัดการอัลบั้ม",
				SecondaryActionURL:   manageURL,
				RefType:              "album",
				RefID:                al.ID.String(),
			})
		}

		if central := s.centralEmail(); len(central) > 0 {
			s.mailer.Enqueue(integrations.EmailMessage{
				To:       []string{central},
				Subject:  fmt.Sprintf("[อัลบั้มใหม่] %s — %s", al.Title, eventTitle),
				Badge:    "เพิ่มอัลบั้มภาพใหม่",
				Accent:   "#7c3aed",
				Headline: fmt.Sprintf("สร้างอัลบั้มใหม่: %s", al.Title),
				Intro:    fmt.Sprintf("มีการเพิ่มอัลบั้มภาพใหม่ภายใต้กิจกรรม %s", eventTitle),
				Fields: []integrations.EmailField{
					{Label: "กิจกรรมหลัก", Value: eventTitle},
					{Label: "ชื่ออัลบั้มใหม่", Value: al.Title},
					{Label: "ผู้สร้างรายการ", Value: fmt.Sprintf("%s (%s)", actor.DisplayName, actor.Email)},
					{Label: "เวลาที่สร้าง", Value: s.nowThai()},
				},
				BodyNote: al.Description,
				Buttons: []integrations.EmailButton{
					{Label: "เปิดดูอัลบั้มทันที", URL: galleryURL, Primary: true},
					{Label: "จัดการอัลบั้มทันที", URL: manageURL, Primary: false},
				},
			})
		}
	})
}

// NotifyAnnouncementCreated notifies all students/members in-app and emails the central council mailbox.
func (s *NotificationService) NotifyAnnouncementCreated(actor *domain.User, ann *domain.Announcement) {
	if actor == nil || ann == nil {
		return
	}
	s.runAsync(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()

		sev := "info"
		accent := "#7c3aed"
		switch ann.Level {
		case domain.LevelWarning:
			sev = "warning"
			accent = "#d97706"
		case domain.LevelUrgent:
			sev = "urgent"
			accent = "#e11d48"
		}

		_, _ = s.notifs.Create(ctx, repository.CreateNotificationInput{
			Audience:             "all",
			Kind:                 "announcement",
			Severity:             sev,
			Title:                fmt.Sprintf("ประกาศใหม่: %s", ann.Title),
			Message:              ann.Content,
			ActorName:            actor.DisplayName,
			PrimaryActionLabel:   "เปิดดูหน้าแกลเลอรี่",
			PrimaryActionURL:     "/",
			SecondaryActionLabel: "จัดการประกาศ",
			SecondaryActionURL:   s.adminURL("/admin/announcements"),
			RefType:              "announcement",
			RefID:                ann.ID.String(),
		})

		if optedIn, optErr := s.notifs.ListOptedInEmails(ctx, "announcements"); optErr == nil && len(optedIn) > 0 {
			s.enqueueBccChunks(integrations.EmailMessage{
				Subject:  fmt.Sprintf("[ประกาศจากสภานักเรียน] %s", ann.Title),
				Badge:    "ประกาศข่าวสารใหม่",
				Accent:   accent,
				Headline: ann.Title,
				Intro:    "มีประกาศข่าวสารใหม่บนระบบคลังภาพกิจกรรมสภานักเรียน โรงเรียนของคุณ (Your School)",
				Fields: []integrations.EmailField{
					{Label: "หัวข้อประกาศ", Value: ann.Title},
					{Label: "เวลาที่ประกาศ", Value: s.nowThai()},
				},
				BodyNote: ann.Content,
				Buttons: []integrations.EmailButton{
					{Label: "เปิดดูหน้าแกลเลอรี่", URL: s.publicURL("/"), Primary: true},
				},
			}, optedIn)
		}

		if central := s.centralEmail(); len(central) > 0 {
			s.mailer.Enqueue(integrations.EmailMessage{
				To:       []string{central},
				Subject:  fmt.Sprintf("[ประกาศสภาใหม่] %s", ann.Title),
				Badge:    "ประกาศข่าวสารใหม่",
				Accent:   accent,
				Headline: ann.Title,
				Intro:    "มีการเผยแพร่ประกาศใหม่บนระบบคลังภาพกิจกรรมสภานักเรียน",
				Fields: []integrations.EmailField{
					{Label: "หัวข้อประกาศ", Value: ann.Title},
					{Label: "ระดับความสำคัญ", Value: string(ann.Level)},
					{Label: "ผู้ประกาศ", Value: fmt.Sprintf("%s (%s)", actor.DisplayName, actor.Email)},
					{Label: "เวลาที่ประกาศ", Value: s.nowThai()},
				},
				BodyNote: ann.Content,
				Buttons: []integrations.EmailButton{
					{Label: "เปิดดูหน้าแกลเลอรี่", URL: s.publicURL("/"), Primary: true},
					{Label: "จัดการประกาศทันที", URL: s.adminURL("/admin/announcements"), Primary: false},
				},
			})
		}
	})
}

// NotifyIssueReportSubmitted sends instant in-app notifications to all admins for manual, urgent, or auto-detected system issue reports.
// For urgent reports, it also dispatches an immediate email to council/admin recipients.
func (s *NotificationService) NotifyIssueReportSubmitted(rep *domain.IssueReport) {
	if rep == nil {
		return
	}
	s.runAsync(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()

		manageURL := s.adminURL("/admin/reports?highlight=" + rep.ID.String())
		severity := "warning"
		title := fmt.Sprintf("รายงานปัญหาใหม่ %s", rep.TicketCode)
		if rep.Source == domain.IssueSourceAuto {
			title = fmt.Sprintf("ตรวจพบข้อผิดพลาดอัตโนมัติ %s", rep.TicketCode)
		} else if rep.Urgency == domain.IssueUrgencyUrgent {
			severity = "urgent"
			title = fmt.Sprintf("[ด่วน] รายงานปัญหาเร่งด่วน %s", rep.TicketCode)
		}

		msg := fmt.Sprintf("%s • ผู้แจ้ง: %s", rep.Title, rep.ReporterName)
		if len(rep.Attachments) > 0 {
			msg += fmt.Sprintf(" • แนบไฟล์ %d รายการ", len(rep.Attachments))
		}
		if len([]rune(msg)) > 240 {
			msg = string([]rune(msg)[:240]) + "..."
		}

		_, err := s.notifs.Create(ctx, repository.CreateNotificationInput{
			Audience:           "admins",
			Kind:               "issue_report",
			Severity:           severity,
			Title:              title,
			Message:            msg,
			ActorName:          rep.ReporterName,
			PrimaryActionLabel: "เปิดดูรายงานปัญหา",
			PrimaryActionURL:   manageURL,
			RefType:            "issue_report",
			RefID:              rep.ID.String(),
		})
		if err != nil {
			s.log.Warn("failed_creating_issue_report_notification", "error", err.Error())
		}

		if rep.Urgency == domain.IssueUrgencyUrgent {
			recipients := s.collectAdminAndCouncilEmails(ctx)
			if len(recipients) > 0 {
				primaryTo := s.centralEmail()
				if primaryTo == "" {
					primaryTo = recipients[0]
				}
				s.mailer.Enqueue(integrations.EmailMessage{
					To:       []string{primaryTo},
					Bcc:      recipients,
					Subject:  fmt.Sprintf("[รายงานปัญหาด่วน %s] %s", rep.TicketCode, rep.Title),
					Badge:    "รายงานปัญหาด่วน (Urgent)",
					Accent:   "#e11d48",
					Headline: fmt.Sprintf("มีรายงานปัญหาด่วน %s", rep.TicketCode),
					Intro:    rep.Description,
					Fields: []integrations.EmailField{
						{Label: "หมายเลขเรื่อง", Value: rep.TicketCode},
						{Label: "หัวข้อ", Value: rep.Title},
						{Label: "ผู้แจ้ง", Value: rep.ReporterName},
						{Label: "อีเมลผู้แจ้ง", Value: rep.ReporterEmail},
						{Label: "หน้าเว็บที่พบปัญหา", Value: rep.PageURL},
						{Label: "ไฟล์แนบ", Value: fmt.Sprintf("%d ไฟล์", len(rep.Attachments))},
						{Label: "เวลาที่แจ้ง", Value: s.nowThai()},
					},
					Buttons: []integrations.EmailButton{
						{Label: "เปิดจัดการรายงานปัญหาทันที", URL: manageURL, Primary: true},
					},
				})
			}
		}
	})
}

// NotifyIssueReportUpdated notifies a logged-in reporter when an admin updates their issue report status.
func (s *NotificationService) NotifyIssueReportUpdated(rep *domain.IssueReport, adminName string) {
	if rep == nil || rep.ReporterUserID == nil {
		return
	}
	s.runAsync(func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()

		statusThai := "กำลังตรวจสอบ"
		sev := "info"
		switch rep.Status {
		case domain.IssueStatusResolved:
			statusThai = "แก้ไขเรียบร้อยแล้ว"
			sev = "success"
		case domain.IssueStatusDismissed:
			statusThai = "ปิดเรื่องแล้ว"
			sev = "info"
		}

		msg := fmt.Sprintf("เรื่อง %s (%s) ถูกอัปเดตสถานะเป็น: %s", rep.TicketCode, rep.Title, statusThai)
		if len(rep.AdminNote) > 0 {
			msg += " • หมายเหตุแอดมิน: " + rep.AdminNote
		}
		_, err := s.notifs.Create(ctx, repository.CreateNotificationInput{
			Audience:           "user",
			TargetUserID:       rep.ReporterUserID,
			Kind:               "issue_report_update",
			Severity:           sev,
			Title:              fmt.Sprintf("อัปเดตสถานะรายงานปัญหา %s", rep.TicketCode),
			Message:            msg,
			ActorName:          adminName,
			PrimaryActionLabel: "เปิดหน้ารายงานปัญหา",
			PrimaryActionURL:   s.publicURL("/report"),
			RefType:            "issue_report",
			RefID:              rep.ID.String(),
		})
		if err != nil {
			s.log.Warn("failed_creating_issue_update_notification", "error", err.Error())
		}
	})
}

// SendTestEmail synchronously tests Gmail SMTP delivery and reports exact errors to Super Admins.
func (s *NotificationService) SendTestEmail(targetEmail, actorName string) error {
	recipient := strings.ToLower(strings.TrimSpace(targetEmail))
	if len(recipient) == 0 {
		recipient = s.centralEmail()
	}
	if len(recipient) == 0 {
		return fmt.Errorf("ไม่พบอีเมลปลายทางสำหรับทดสอบ")
	}
	return s.mailer.SendSync(integrations.EmailMessage{
		To:       []string{recipient},
		Subject:  fmt.Sprintf("[ทดสอบระบบแจ้งเตือน] SC SC Photo Gallery — %s", s.nowThai()),
		Badge:    "ทดสอบระบบส่งอีเมลสำเร็จ",
		Accent:   "#059669",
		Headline: "ระบบแจ้งเตือนอีเมลทำงานปกติ",
		Intro:    "อีเมลฉบับนี้ถูกส่งจากระบบหลังบ้านคลังภาพกิจกรรมสภานักเรียน โรงเรียนของคุณ (Your School) เพื่อยืนยันการเชื่อมต่อ SMTP สำเร็จสมบูรณ์",
		Fields: []integrations.EmailField{
			{Label: "ผู้สั่งทดสอบ", Value: actorName},
			{Label: "อีเมลผู้ส่ง (SMTP)", Value: s.cfg.SMTPUsername},
			{Label: "อีเมลปลายทาง", Value: recipient},
			{Label: "เวลาที่ทดสอบ", Value: s.nowThai()},
		},
		Buttons: []integrations.EmailButton{
			{Label: "เปิดระบบหลังบ้านสภา", URL: s.adminURL("/admin"), Primary: true},
			{Label: "เปิดหน้าแกลเลอรี่", URL: s.publicURL("/"), Primary: false},
		},
	})
}

func (s *NotificationService) Shutdown() {
	s.mu.Lock()
	pending := make([]*uploadDigestBucket, 0, len(s.buckets))
	for k, b := range s.buckets {
		if b.timer != nil {
			b.timer.Stop()
		}
		pending = append(pending, b)
		delete(s.buckets, k)
	}
	s.mu.Unlock()

	for _, b := range pending {
		s.flushUploadBucket(b)
	}
	s.wg.Wait()
	s.mailer.Close()
}
