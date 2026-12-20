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
	"archive/zip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/Choke7850/sc-gallery-oss/internal/config"
	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
	"github.com/Choke7850/sc-gallery-oss/internal/security"
	"github.com/Choke7850/sc-gallery-oss/internal/storage"
)

const (
	DefaultZIPChunkSize  = 32 * 1024 * 1024       // 32 MiB (safely under Cloudflare 100 MB & Nginx 95 MB limits)
	MinZIPChunkSize      = 4 * 1024 * 1024        // 4 MiB
	MaxZIPChunkSize      = 64 * 1024 * 1024       // 64 MiB
	MaxZIPEntries        = 10000
	MaxZIPTotalBytes     = 20 * 1024 * 1024 * 1024 // 20 GiB max single archive size
	MaxZIPExtractedBytes = 30 * 1024 * 1024 * 1024 // 30 GiB cumulative decompressed ceiling (anti-Zip-Bomb)
	MinSSDSafetyHeadroom = 512 * 1024 * 1024       // 512 MiB minimum free SSD buffer
)

type ZIPUploadService struct {
	cfg          *config.Config
	repo         *repository.ZIPUploadRepo
	eventsAlbums *repository.EventAlbumRepo
	audits       *repository.AuditRepo
	opsSvc       *UploadTakedownAdminService
	fs           *storage.TieredFS
	log          *slog.Logger

	mu       sync.Mutex
	activeOp map[uuid.UUID]bool
	stopCh   chan struct{}
	stopOnce sync.Once
}

func NewZIPUploadService(
	cfg *config.Config,
	repo *repository.ZIPUploadRepo,
	eventsAlbums *repository.EventAlbumRepo,
	audits *repository.AuditRepo,
	opsSvc *UploadTakedownAdminService,
	fs *storage.TieredFS,
	log *slog.Logger,
) *ZIPUploadService {
	svc := &ZIPUploadService{
		cfg:          cfg,
		repo:         repo,
		eventsAlbums: eventsAlbums,
		audits:       audits,
		opsSvc:       opsSvc,
		fs:           fs,
		log:          log,
		activeOp:     make(map[uuid.UUID]bool),
		stopCh:       make(chan struct{}),
	}
	go svc.cleanupLoop()
	return svc
}

func (s *ZIPUploadService) Shutdown() {
	s.stopOnce.Do(func() {
		close(s.stopCh)
	})
}

func (s *ZIPUploadService) cleanupLoop() {
	ticker := time.NewTicker(3 * time.Hour)
	defer ticker.Stop()
	for {
		select {
		case <-s.stopCh:
			return
		case <-ticker.C:
			ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
			staleIDs, err := s.repo.ListStaleUploading(ctx, 48*time.Hour)
			if err == nil {
				for _, id := range staleIDs {
					_ = s.repo.UpdateProgress(ctx, id, domain.ZIPStatusCancelled, 0, 0, 0, 0, "หมดเวลาอัปโหลดเกิน 48 ชั่วโมง (ล้างไฟล์ชั่วคราวอัตโนมัติ)", true)
					if dir, err := s.sessionDir(id); err == nil {
						_ = os.RemoveAll(dir)
					}
				}
			}
			cancel()
		}
	}
}

func (s *ZIPUploadService) sessionDir(id uuid.UUID) (string, error) {
	return security.SafeJoin(filepath.Join(s.fs.StagingDir(), "zip_sessions"), id.String())
}

func (s *ZIPUploadService) chunkPath(id uuid.UUID, index int) (string, error) {
	dir, err := s.sessionDir(id)
	if err != nil {
		return "", err
	}
	return security.SafeJoin(dir, fmt.Sprintf("chunk_%06d.part", index))
}

func expectedChunkSize(totalSize int64, chunkSize int, totalChunks int, index int) int64 {
	if index < totalChunks-1 {
		return int64(chunkSize)
	}
	rem := totalSize - int64(index)*int64(chunkSize)
	if rem < 0 {
		return 0
	}
	return rem
}

type InitZIPRequest struct {
	EventID         uuid.UUID
	AlbumID         uuid.UUID
	PhotographerID  uuid.UUID
	Filename        string
	FileFingerprint string
	TotalSize       int64
	ChunkSize       int
}

type InitZIPResponse struct {
	Session *domain.ZIPUploadSession `json:"session"`
	Resumed bool                     `json:"resumed"`
}

func (s *ZIPUploadService) InitSession(ctx context.Context, actor *domain.User, req InitZIPRequest) (*InitZIPResponse, error) {
	if actor == nil || actor.Role != domain.RoleSuperAdmin {
		return nil, domain.NewError(http.StatusForbidden, "SUPER_ADMIN_ONLY", "เฉพาะแอดมินระดับสูงเท่านั้นที่สามารถอัปโหลดไฟล์ .ZIP ได้", nil)
	}

	cleanName := filepath.Base(strings.TrimSpace(req.Filename))
	if len(cleanName) == 0 || !strings.HasSuffix(strings.ToLower(cleanName), ".zip") {
		return nil, domain.NewError(http.StatusBadRequest, "INVALID_ZIP_FILENAME", "กรุณาเลือกไฟล์นามสกุล .zip เท่านั้น", nil)
	}
	if req.TotalSize < 22 || req.TotalSize > MaxZIPTotalBytes {
		return nil, domain.NewError(http.StatusBadRequest, "INVALID_ZIP_SIZE", "ขนาดไฟล์ .ZIP ไม่ถูกต้องหรือเกินเพดานความปลอดภัย (สูงสุด 20 GB)", nil)
	}
	fp := strings.TrimSpace(req.FileFingerprint)
	if len(fp) < 8 || len(fp) > 128 {
		return nil, domain.NewError(http.StatusBadRequest, "INVALID_FINGERPRINT", "ข้อมูลระบุตัวตนไฟล์ไม่ถูกต้อง", nil)
	}

	chunkSize := req.ChunkSize
	if chunkSize <= 0 {
		chunkSize = DefaultZIPChunkSize
	}
	if chunkSize < MinZIPChunkSize {
		chunkSize = MinZIPChunkSize
	}
	if chunkSize > MaxZIPChunkSize {
		chunkSize = MaxZIPChunkSize
	}

	// Verify event & album exist
	okAlbum, err := s.eventsAlbums.AlbumBelongsToEvent(ctx, req.AlbumID, req.EventID)
	if err != nil {
		return nil, err
	}
	if !okAlbum {
		return nil, domain.NewError(http.StatusBadRequest, "INVALID_ALBUM", "อีเวนต์หรืออัลบั้มเป้าหมายไม่ถูกต้อง", nil)
	}

	photogID := req.PhotographerID
	if photogID == uuid.Nil {
		photogID = actor.ID
	}

	// Auto-resume existing unfinished upload for the exact same file fingerprint & total size
	existing, err := s.repo.FindActiveByFingerprint(ctx, actor.ID, fp, req.TotalSize)
	if err != nil {
		return nil, err
	}
	if existing != nil && existing.EventID == req.EventID && existing.AlbumID == req.AlbumID {
		// Reconcile chunks that actually exist on SSD
		verifiedChunks := make([]int, 0, len(existing.UploadedChunks))
		var verifiedBytes int64
		for _, idx := range existing.UploadedChunks {
			if idx < 0 || idx >= existing.TotalChunks {
				continue
			}
			p, err := s.chunkPath(existing.ID, idx)
			if err != nil {
				continue
			}
			fi, err := os.Stat(p)
			expLen := expectedChunkSize(existing.TotalSize, existing.ChunkSize, existing.TotalChunks, idx)
			if err == nil && fi.Size() == expLen {
				verifiedChunks = append(verifiedChunks, idx)
				verifiedBytes += expLen
			}
		}
		existing.UploadedChunks = verifiedChunks
		existing.UploadedBytes = verifiedBytes
		return &InitZIPResponse{Session: existing, Resumed: true}, nil
	}

	// Check SSD staging free space (require >= 2x archive size + 512 MB headroom for assembly + extraction; fail closed if stat fails)
	ssdUsage := storage.StatDiskUsage(s.fs.StagingDir())
	requiredBytes := uint64(req.TotalSize)*2 + MinSSDSafetyHeadroom
	if ssdUsage.TotalBytes == 0 || ssdUsage.FreeBytes < requiredBytes {
		return nil, domain.NewError(http.StatusInsufficientStorage, "SSD_SPACE_INSUFFICIENT",
			"พื้นที่ว่างบน SSD Staging ไม่เพียงพอสำหรับขนาดไฟล์ .ZIP นี้ กรุณาลบงานค้างหรือตรวจสอบพื้นที่ดิสก์", nil)
	}

	totalChunks := int((req.TotalSize + int64(chunkSize) - 1) / int64(chunkSize))
	if totalChunks < 1 || totalChunks > 20000 {
		return nil, domain.NewError(http.StatusBadRequest, "INVALID_CHUNK_COUNT", "จำนวนชิ้นส่วนไฟล์ไม่ถูกต้อง", nil)
	}

	created, err := s.repo.Create(ctx, &domain.ZIPUploadSession{
		UserID:          actor.ID,
		EventID:         req.EventID,
		AlbumID:         req.AlbumID,
		PhotographerID:  photogID,
		Filename:        cleanName,
		FileFingerprint: fp,
		TotalSize:       req.TotalSize,
		ChunkSize:       chunkSize,
		TotalChunks:     totalChunks,
	})
	if err != nil {
		return nil, err
	}

	dir, err := s.sessionDir(created.ID)
	if err != nil {
		return nil, err
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, fmt.Errorf("create zip session dir: %w", err)
	}

	return &InitZIPResponse{Session: created, Resumed: false}, nil
}

func (s *ZIPUploadService) UploadChunk(ctx context.Context, actor *domain.User, sessionID uuid.UUID, index int, body io.Reader, expectedSHA256 ...string) (*domain.ZIPUploadSession, error) {
	if actor == nil || actor.Role != domain.RoleSuperAdmin {
		return nil, domain.NewError(http.StatusForbidden, "SUPER_ADMIN_ONLY", "เฉพาะแอดมินระดับสูงเท่านั้น", nil)
	}

	sess, err := s.repo.FindByID(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	if sess == nil || sess.UserID != actor.ID {
		return nil, domain.ErrNotFound
	}
	if sess.Status != domain.ZIPStatusUploading {
		return nil, domain.NewError(http.StatusConflict, "ZIP_SESSION_NOT_UPLOADING", "เซสชันอัปโหลดนี้ไม่ได้อยู่ในสถานะรอรับชิ้นส่วน", nil)
	}
	if index < 0 || index >= sess.TotalChunks {
		return nil, domain.NewError(http.StatusBadRequest, "INVALID_CHUNK_INDEX", "ลำดับชิ้นส่วนไม่ถูกต้อง", nil)
	}

	expLen := expectedChunkSize(sess.TotalSize, sess.ChunkSize, sess.TotalChunks, index)
	partPath, err := s.chunkPath(sess.ID, index)
	if err != nil {
		return nil, err
	}
	if err := os.MkdirAll(filepath.Dir(partPath), 0o755); err != nil {
		return nil, fmt.Errorf("mkdir zip chunk dir: %w", err)
	}

	tmpPath := fmt.Sprintf("%s.%d.tmp", partPath, time.Now().UnixNano())
	f, err := os.OpenFile(tmpPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o640)
	if err != nil {
		return nil, fmt.Errorf("open zip chunk tmp: %w", err)
	}

	cleanupTmp := func() {
		_ = f.Close()
		_ = os.Remove(tmpPath)
	}

	chunkHasher := sha256.New()
	limited := io.TeeReader(io.LimitReader(body, expLen+1), chunkHasher)
	written, copyErr := io.CopyBuffer(f, limited, make([]byte, 512*1024))
	if copyErr != nil {
		cleanupTmp()
		return nil, domain.NewError(http.StatusBadRequest, "CHUNK_STREAM_INTERRUPTED", "การส่งชิ้นส่วนไฟล์สะดุด สามารถอัปโหลดต่อจากชิ้นเดิมได้ทันที", nil)
	}
	if written != expLen {
		cleanupTmp()
		return nil, domain.NewError(http.StatusBadRequest, "CHUNK_SIZE_MISMATCH",
			fmt.Sprintf("ขนาดชิ้นส่วน #%d ไม่ครบ (ได้รับ %d / คาดหวัง %d ไบต์)", index+1, written, expLen), nil)
	}
	actualHex := hex.EncodeToString(chunkHasher.Sum(nil))
	if len(expectedSHA256) > 0 {
		expHex := strings.ToLower(strings.TrimSpace(expectedSHA256[0]))
		if expHex != "" && !security.SecureEqual(actualHex, expHex) {
			cleanupTmp()
			return nil, domain.NewError(http.StatusBadRequest, "CHUNK_HASH_MISMATCH",
				fmt.Sprintf("แฮช SHA-256 ของชิ้นส่วน #%d ไม่ตรงกัน (ข้อมูลอาจเสียหายระหว่างส่ง)", index+1), nil)
		}
	}
	if err := f.Sync(); err != nil {
		cleanupTmp()
		return nil, fmt.Errorf("sync zip chunk: %w", err)
	}
	if err := f.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return nil, err
	}
	if err := os.Rename(tmpPath, partPath); err != nil {
		_ = os.Remove(tmpPath)
		return nil, fmt.Errorf("rename zip chunk: %w", err)
	}
	// Persist per-chunk SHA-256 sidecar so assembly verifies every chunk before building archive.zip
	_ = os.WriteFile(partPath+".sha256", []byte(actualHex), 0o640)

	return s.repo.RecordChunkUploaded(ctx, sess.ID, index, written)
}

func (s *ZIPUploadService) CompleteSession(ctx context.Context, actor *domain.User, sessionID uuid.UUID, clientIP, reqID string) (*domain.ZIPUploadSession, error) {
	if actor == nil || actor.Role != domain.RoleSuperAdmin {
		return nil, domain.NewError(http.StatusForbidden, "SUPER_ADMIN_ONLY", "เฉพาะแอดมินระดับสูงเท่านั้น", nil)
	}

	sess, err := s.repo.FindByID(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	if sess == nil || sess.UserID != actor.ID {
		return nil, domain.ErrNotFound
	}
	if sess.Status == domain.ZIPStatusAssembling || sess.Status == domain.ZIPStatusExtracting || sess.Status == domain.ZIPStatusCompleted {
		return sess, nil
	}
	if sess.Status != domain.ZIPStatusUploading {
		return nil, domain.NewError(http.StatusConflict, "ZIP_SESSION_INVALID", "ไม่สามารถดำเนินการต่อกับเซสชันนี้ได้", nil)
	}

	// Verify every single chunk exists with exact expected byte size on SSD
	missing := make([]int, 0)
	for i := 0; i < sess.TotalChunks; i++ {
		p, err := s.chunkPath(sess.ID, i)
		if err != nil {
			missing = append(missing, i)
			continue
		}
		fi, err := os.Stat(p)
		if err != nil || fi.Size() != expectedChunkSize(sess.TotalSize, sess.ChunkSize, sess.TotalChunks, i) {
			missing = append(missing, i)
		}
	}
	if len(missing) > 0 {
		return nil, domain.NewError(http.StatusBadRequest, "ZIP_CHUNKS_INCOMPLETE",
			fmt.Sprintf("ยังขาดชิ้นส่วนไฟล์อีก %d ชิ้น กรุณาอัปโหลดต่อให้ครบ", len(missing)),
			map[string]any{"missing_chunks": missing})
	}

	// Multi-instance safe atomic DB transition (UPDATE ... WHERE status = 'uploading')
	claimed, err := s.repo.ClaimForAssembly(ctx, sess.ID)
	if err != nil {
		return nil, err
	}
	if !claimed {
		// Another request or API replica already claimed this session for assembly
		latest, _ := s.repo.FindByID(ctx, sess.ID)
		if latest != nil {
			return latest, nil
		}
		return sess, nil
	}

	s.mu.Lock()
	s.activeOp[sess.ID] = true
	s.mu.Unlock()
	sess.Status = domain.ZIPStatusAssembling

	// Clone actor snapshot for async extraction goroutine
	actorCopy := *actor
	sessCopy := *sess
	go s.assembleAndExtractAsync(&actorCopy, &sessCopy, clientIP, reqID)

	return sess, nil
}

func (s *ZIPUploadService) assembleAndExtractAsync(actor *domain.User, sess *domain.ZIPUploadSession, clientIP, reqID string) {
	defer func() {
		s.mu.Lock()
		delete(s.activeOp, sess.ID)
		s.mu.Unlock()
	}()

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Hour)
	defer cancel()

	dir, err := s.sessionDir(sess.ID)
	if err != nil {
		_ = s.repo.UpdateProgress(ctx, sess.ID, domain.ZIPStatusFailed, 0, 0, 0, 0, "ไม่สามารถเข้าถึงโฟลเดอร์ชั่วคราวได้", true)
		return
	}
	defer func() {
		_ = os.RemoveAll(dir)
	}()

	archivePath, err := security.SafeJoin(dir, "archive.zip")
	if err != nil {
		_ = s.repo.UpdateProgress(ctx, sess.ID, domain.ZIPStatusFailed, 0, 0, 0, 0, "พาธไฟล์ชั่วคราวไม่ถูกต้อง", true)
		return
	}

	// Step 1: Assemble chunks sequentially into archive.zip and immediately delete each chunk after copying to keep SSD overhead minimal
	outFile, err := os.OpenFile(archivePath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o640)
	if err != nil {
		_ = s.repo.UpdateProgress(ctx, sess.ID, domain.ZIPStatusFailed, 0, 0, 0, 0, "ไม่สามารถสร้างไฟล์รวม .ZIP บนดิสก์ได้", true)
		return
	}

	buf := make([]byte, 1024*1024)
	for i := 0; i < sess.TotalChunks; i++ {
		cp, err := s.chunkPath(sess.ID, i)
		if err != nil {
			_ = outFile.Close()
			_ = s.repo.UpdateProgress(ctx, sess.ID, domain.ZIPStatusFailed, 0, 0, 0, 0, "ไม่พบชิ้นส่วนไฟล์ระหว่างรวมไฟล์", true)
			return
		}
		inFile, err := os.Open(cp)
		if err != nil {
			_ = outFile.Close()
			_ = s.repo.UpdateProgress(ctx, sess.ID, domain.ZIPStatusFailed, 0, 0, 0, 0, fmt.Sprintf("เปิดชิ้นส่วน #%d ไม่สำเร็จ", i+1), true)
			return
		}
		asmHasher := sha256.New()
		_, copyErr := io.CopyBuffer(outFile, io.TeeReader(inFile, asmHasher), buf)
		_ = inFile.Close()
		if copyErr != nil {
			_ = outFile.Close()
			_ = s.repo.UpdateProgress(ctx, sess.ID, domain.ZIPStatusFailed, 0, 0, 0, 0, "เกิดข้อผิดพลาดระหว่างรวมชิ้นส่วน .ZIP", true)
			return
		}
		// Verify chunk SHA-256 sidecar integrity during assembly
		if rawSidecar, sErr := os.ReadFile(cp + ".sha256"); sErr == nil {
			expSidecar := strings.TrimSpace(string(rawSidecar))
			gotSidecar := hex.EncodeToString(asmHasher.Sum(nil))
			if expSidecar != "" && !security.SecureEqual(gotSidecar, expSidecar) {
				_ = outFile.Close()
				_ = s.repo.UpdateProgress(ctx, sess.ID, domain.ZIPStatusFailed, 0, 0, 0, 0,
					fmt.Sprintf("ตรวจพบข้อมูลชิ้นส่วน #%d เสียหาย (SHA-256 ไม่ตรงกัน) กรุณาอัปโหลดใหม่", i+1), true)
				return
			}
		}
		_ = os.Remove(cp)
		_ = os.Remove(cp + ".sha256")
	}
	if err := outFile.Close(); err != nil {
		_ = s.repo.UpdateProgress(ctx, sess.ID, domain.ZIPStatusFailed, 0, 0, 0, 0, "ไม่สามารถปิดไฟล์รวม .ZIP ได้", true)
		return
	}

	// Step 2: Open ZIP archive and filter valid image entries safely (zero Zip-Slip, anti-Zip-Bomb)
	zr, err := zip.OpenReader(archivePath)
	if err != nil {
		_ = s.repo.UpdateProgress(ctx, sess.ID, domain.ZIPStatusFailed, 0, 0, 0, 0, "ไฟล์ .ZIP เสียหายหรือไม่ใช่รูปแบบ ZIP มาตรฐาน", true)
		return
	}
	defer zr.Close()

	if len(zr.File) > MaxZIPEntries {
		_ = s.repo.UpdateProgress(ctx, sess.ID, domain.ZIPStatusFailed, 0, 0, 0, 0,
			fmt.Sprintf("ไฟล์ .ZIP มีจำนวนรายการเกินเพดานความปลอดภัย (%d รายการ)", MaxZIPEntries), true)
		return
	}

	candidates := make([]*zip.File, 0, len(zr.File))
	skipped := 0
	var declaredTotal uint64
	for _, zf := range zr.File {
		if zf.FileInfo().IsDir() {
			continue
		}
		if isIgnoredZIPEntry(zf.Name) || !isSupportedImageExt(zf.Name) {
			skipped++
			continue
		}
		if zf.UncompressedSize64 > uint64(s.cfg.UploadMaxFileBytes) {
			skipped++
			continue
		}
		declaredTotal += zf.UncompressedSize64
		if declaredTotal > MaxZIPExtractedBytes {
			_ = s.repo.UpdateProgress(ctx, sess.ID, domain.ZIPStatusFailed, 0, 0, skipped, 0,
				"ขนาดไฟล์ที่แตกออกรวมเกินเพดานความปลอดภัย (ป้องกัน Zip-Bomb)", true)
			return
		}
		candidates = append(candidates, zf)
	}

	totalCandidates := len(candidates)
	_ = s.repo.UpdateProgress(ctx, sess.ID, domain.ZIPStatusExtracting, totalCandidates, 0, skipped, 0, "", false)

	if totalCandidates == 0 {
		_ = s.repo.UpdateProgress(ctx, sess.ID, domain.ZIPStatusCompleted, 0, 0, skipped, 0,
			"ไม่พบไฟล์รูปภาพ (JPEG/PNG/HEIC) ภายในไฟล์ .ZIP นี้", true)
		return
	}

	enqueued := 0
	failed := 0
	var actualExtracted uint64
	for idx, zf := range candidates {
		// Periodic SSD headroom check during large extractions
		if idx%50 == 0 {
			usage := storage.StatDiskUsage(s.fs.StagingDir())
			if usage.TotalBytes > 0 && usage.FreeBytes < MinSSDSafetyHeadroom {
				_ = s.repo.UpdateProgress(ctx, sess.ID, domain.ZIPStatusFailed, totalCandidates, enqueued, skipped, failed,
					"หยุดการแตกไฟล์เนื่องจากพื้นที่ว่างบน SSD Staging เหลือน้อยกว่า 512 MB", true)
				return
			}
		}
		rc, err := zf.Open()
		if err != nil {
			failed++
			continue
		}
		maxEntryRead := s.cfg.UploadMaxFileBytes + 1024
		remainingBudget := int64(MaxZIPExtractedBytes - actualExtracted)
		if remainingBudget <= 0 {
			_ = rc.Close()
			_ = s.repo.UpdateProgress(ctx, sess.ID, domain.ZIPStatusFailed, totalCandidates, enqueued, skipped, failed,
				"หยุดการแตกไฟล์เนื่องจากขนาดรวมเกินเพดานความปลอดภัย (ป้องกัน Zip-Bomb)", true)
			return
		}
		if remainingBudget < maxEntryRead {
			maxEntryRead = remainingBudget
		}
		// Verify ZIP entry CRC-32 integrity by reading the entry completely to EOF into a verified temp file
		// BEFORE enqueuing into the worker pipeline (archive/zip validates CRC-32 on EOF).
		entryTmpPath := filepath.Join(dir, fmt.Sprintf("entry_%05d.tmp", idx))
		entryOut, eErr := os.OpenFile(entryTmpPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o640)
		if eErr != nil {
			_ = rc.Close()
			failed++
			continue
		}
		writtenEntry, crcErr := io.CopyBuffer(entryOut, io.LimitReader(rc, maxEntryRead), buf)
		// Drain 1 extra byte to trigger archive/zip CRC-32 verification at true EOF
		var trail [1]byte
		if crcErr == nil {
			_, trailErr := rc.Read(trail[:])
			if trailErr != nil && !errors.Is(trailErr, io.EOF) {
				crcErr = trailErr
			}
		}
		_ = rc.Close()
		_ = entryOut.Close()
		actualExtracted += uint64(writtenEntry)

		if crcErr != nil {
			_ = os.Remove(entryTmpPath)
			if errors.Is(crcErr, zip.ErrChecksum) {
				s.log.Warn("zip_entry_crc_checksum_failed", "session_id", sess.ID.String(), "entry", zf.Name)
			}
			failed++
			continue
		}

		verifiedReader, rErr := os.Open(entryTmpPath)
		if rErr != nil {
			_ = os.Remove(entryTmpPath)
			failed++
			continue
		}
		baseName := filepath.Base(strings.ReplaceAll(zf.Name, "\\", "/"))
		_, upErr := s.opsSvc.ReceivePhotoUpload(
			ctx, actor, sess.EventID, sess.AlbumID, sess.PhotographerID,
			baseName, verifiedReader, clientIP, reqID,
		)
		_ = verifiedReader.Close()
		_ = os.Remove(entryTmpPath)

		if upErr != nil {
			if ae, ok := domain.AsAppError(upErr); ok && (ae.Code == "UNSUPPORTED_FILE_TYPE" || ae.Code == "UPLOAD_TOO_LARGE" || ae.Code == "INVALID_UPLOAD_FILE") {
				skipped++
			} else {
				failed++
			}
		} else {
			enqueued++
		}

		// Persist live progress every 3 photos so Admin UI updates smoothly
		if (idx+1)%3 == 0 || idx == totalCandidates-1 {
			_ = s.repo.UpdateProgress(ctx, sess.ID, domain.ZIPStatusExtracting, totalCandidates, enqueued, skipped, failed, "", false)
		}
	}

	_ = s.repo.UpdateProgress(ctx, sess.ID, domain.ZIPStatusCompleted, totalCandidates, enqueued, skipped, failed, "", true)
	_ = s.audits.Insert(ctx, &actor.ID, actor.Email, "upload.zip_import", "zip_session", sess.ID.String(), map[string]any{
		"filename":        sess.Filename,
		"total_size":      sess.TotalSize,
		"extracted_total": totalCandidates,
		"enqueued_count":  enqueued,
		"skipped_count":   skipped,
		"failed_count":    failed,
	}, clientIP, reqID)

	s.log.Info("zip_archive_extracted",
		"session_id", sess.ID.String(),
		"filename", sess.Filename,
		"enqueued", enqueued,
		"skipped", skipped,
		"failed", failed,
	)
}

func (s *ZIPUploadService) GetSession(ctx context.Context, actor *domain.User, sessionID uuid.UUID) (*domain.ZIPUploadSession, error) {
	if actor == nil || actor.Role != domain.RoleSuperAdmin {
		return nil, domain.NewError(http.StatusForbidden, "SUPER_ADMIN_ONLY", "เฉพาะแอดมินระดับสูงเท่านั้น", nil)
	}
	sess, err := s.repo.FindByID(ctx, sessionID)
	if err != nil {
		return nil, err
	}
	if sess == nil || sess.UserID != actor.ID {
		return nil, domain.ErrNotFound
	}
	return sess, nil
}

func (s *ZIPUploadService) ListSessions(ctx context.Context, actor *domain.User) ([]domain.ZIPUploadSession, error) {
	if actor == nil || actor.Role != domain.RoleSuperAdmin {
		return nil, domain.NewError(http.StatusForbidden, "SUPER_ADMIN_ONLY", "เฉพาะแอดมินระดับสูงเท่านั้น", nil)
	}
	return s.repo.ListByUser(ctx, actor.ID, 15)
}

func (s *ZIPUploadService) CancelSession(ctx context.Context, actor *domain.User, sessionID uuid.UUID) error {
	if actor == nil || actor.Role != domain.RoleSuperAdmin {
		return domain.NewError(http.StatusForbidden, "SUPER_ADMIN_ONLY", "เฉพาะแอดมินระดับสูงเท่านั้น", nil)
	}
	sess, err := s.repo.FindByID(ctx, sessionID)
	if err != nil {
		return err
	}
	if sess == nil || sess.UserID != actor.ID {
		return domain.ErrNotFound
	}
	if sess.Status == domain.ZIPStatusAssembling || sess.Status == domain.ZIPStatusExtracting {
		return domain.NewError(http.StatusConflict, "ZIP_BUSY", "ระบบกำลังแตกไฟล์ .ZIP อยู่ ไม่สามารถยกเลิกกลางคันได้", nil)
	}
	_ = s.repo.UpdateProgress(ctx, sess.ID, domain.ZIPStatusCancelled, sess.ExtractedTotal, sess.EnqueuedCount, sess.SkippedCount, sess.FailedCount, "ผู้ใช้ยกเลิกการอัปโหลด", true)
	if dir, err := s.sessionDir(sess.ID); err == nil {
		_ = os.RemoveAll(dir)
	}
	return nil
}

func isIgnoredZIPEntry(entryName string) bool {
	norm := strings.ReplaceAll(entryName, "\\", "/")
	parts := strings.Split(norm, "/")
	for _, p := range parts {
		if len(p) == 0 {
			continue
		}
		upper := strings.ToUpper(p)
		if upper == "__MACOSX" || strings.HasPrefix(p, "._") || p == ".DS_Store" || upper == "THUMBS.DB" || strings.HasPrefix(p, ".") {
			return true
		}
	}
	return false
}

func isSupportedImageExt(entryName string) bool {
	ext := strings.ToLower(filepath.Ext(entryName))
	switch ext {
	case ".jpg", ".jpeg", ".png", ".heic", ".heif":
		return true
	default:
		return false
	}
}

type countingReader struct {
	r io.Reader
	n int64
}

func (c *countingReader) Read(p []byte) (int, error) {
	n, err := c.r.Read(p)
	c.n += int64(n)
	return n, err
}
