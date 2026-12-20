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
package queue

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
)

type JobProcessor interface {
	ProcessJob(ctx context.Context, job *domain.ImageJob) error
}

type Runner struct {
	workerID       string
	concurrency    int
	activeLimit    atomic.Int32
	stuckTimeout   time.Duration
	trafficURL     string
	httpClient     *http.Client
	jobs           *repository.JobRepo
	processor      JobProcessor
	log            *slog.Logger
}

func NewRunner(concurrency int, stuckTimeout time.Duration, jobs *repository.JobRepo, processor JobProcessor, log *slog.Logger) *Runner {
	if concurrency < 1 {
		concurrency = 2
	}
	host, _ := os.Hostname()
	r := &Runner{
		workerID:     fmt.Sprintf("%s-%d", host, os.Getpid()),
		concurrency:  concurrency,
		stuckTimeout: stuckTimeout,
		trafficURL:   strings.TrimSpace(os.Getenv("API_TRAFFIC_URL")),
		httpClient:   &http.Client{Timeout: 900 * time.Millisecond},
		jobs:         jobs,
		processor:    processor,
		log:          log,
	}
	r.activeLimit.Store(int32(concurrency))
	return r
}

func (r *Runner) Start(ctx context.Context) {
	var wg sync.WaitGroup

	// Stuck-job reaper goroutine
	wg.Add(1)
	go func() {
		defer wg.Done()
		r.runReaper(ctx)
	}()

	// Adaptive backpressure monitor: throttles worker slots during live public gallery peaks (400+ users)
	if r.trafficURL != "" {
		wg.Add(1)
		go func() {
			defer wg.Done()
			r.runAdaptiveBackpressure(ctx)
		}()
	}

	// Worker pool goroutines
	for i := 0; i < r.concurrency; i++ {
		slot := i + 1
		wg.Add(1)
		go func() {
			defer wg.Done()
			r.runSlot(ctx, slot)
		}()
	}

	r.log.Info("worker queue started", "worker_id", r.workerID, "concurrency", r.concurrency, "stuck_timeout", r.stuckTimeout.String(), "adaptive_backpressure", r.trafficURL != "")
	<-ctx.Done()
	r.log.Info("worker queue draining in-flight jobs...")
	wg.Wait()
	r.log.Info("worker queue stopped cleanly")
}

func (r *Runner) runAdaptiveBackpressure(ctx context.Context) {
	ticker := time.NewTicker(3 * time.Second)
	defer ticker.Stop()
	lastLimit := int32(r.concurrency)
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			req, err := http.NewRequestWithContext(ctx, http.MethodGet, r.trafficURL, nil)
			if err != nil {
				continue
			}
			resp, err := r.httpClient.Do(req)
			if err != nil {
				continue
			}
			var payload struct {
				Data struct {
					Level string `json:"level"`
				} `json:"data"`
			}
			_ = json.NewDecoder(resp.Body).Decode(&payload)
			_ = resp.Body.Close()

			next := int32(r.concurrency)
			switch payload.Data.Level {
			case "congested":
				next = 1
			case "busy":
				half := int32(r.concurrency / 2)
				if half < 2 {
					half = 2
				}
				if half > int32(r.concurrency) {
					half = int32(r.concurrency)
				}
				next = half
			}
			if next != lastLimit {
				r.activeLimit.Store(next)
				lastLimit = next
				r.log.Info("worker_adaptive_concurrency_adjusted", "level", payload.Data.Level, "active_slots", next, "max_slots", r.concurrency)
			}
		}
	}
}

func (r *Runner) runReaper(ctx context.Context) {
	ticker := time.NewTicker(60 * time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			if n, err := r.jobs.RecoverStuckJobs(ctx, r.stuckTimeout); err != nil {
				r.log.Error("stuck job reaper error", "error", err.Error())
			} else if n > 0 {
				r.log.Warn("recovered stuck processing jobs", "count", n)
			}
		}
	}
}

func (r *Runner) runSlot(ctx context.Context, slot int) {
	slotID := fmt.Sprintf("%s#%d", r.workerID, slot)
	idleTimer := time.NewTimer(100 * time.Millisecond)
	defer idleTimer.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-idleTimer.C:
		}

		// Adaptive backpressure gate: yield gracefully when public traffic is congested
		if int32(slot) > r.activeLimit.Load() {
			idleTimer.Reset(1500 * time.Millisecond)
			continue
		}

		job, err := r.jobs.ClaimNext(ctx, slotID)
		if err != nil {
			r.log.Error("claim next job failed", "slot", slotID, "error", err.Error())
			idleTimer.Reset(2 * time.Second)
			continue
		}
		if job == nil {
			idleTimer.Reset(1200 * time.Millisecond)
			continue
		}

		jobCtx, cancelJob := context.WithTimeout(ctx, 4*time.Minute)

		// Keep locked_at fresh during large 45MP image processing; cancel jobCtx immediately if lease was lost!
		hbCtx, stopHB := context.WithCancel(jobCtx)
		go func(jobID int64, attempts int) {
			t := time.NewTicker(45 * time.Second)
			defer t.Stop()
			for {
				select {
				case <-hbCtx.Done():
					return
				case <-t.C:
					owned, hbErr := r.jobs.Heartbeat(hbCtx, jobID, slotID, attempts)
					if hbErr == nil && !owned {
						r.log.Warn("worker_job_lease_lost_aborting", "job_id", jobID, "slot", slotID, "attempts", attempts)
						cancelJob()
						return
					}
				}
			}
		}(job.ID, job.Attempts)

		err = r.safeProcessJob(jobCtx, job)
		stopHB()
		cancelJob()

		if err != nil {
			r.log.Error("job processor returned error", "job_id", job.ID, "error", err.Error())
		}
		// Immediately check for next queued job when busy
		idleTimer.Reset(25 * time.Millisecond)
	}
}

func (r *Runner) safeProcessJob(ctx context.Context, job *domain.ImageJob) (err error) {
	defer func() {
		if rec := recover(); rec != nil {
			r.log.Error("worker job panic recovered", "job_id", job.ID, "panic", fmt.Sprint(rec))
			_ = r.jobs.MarkRetryOrFailed(context.Background(), job.ID, job.LockedBy, job.Attempts, "unexpected image parser error", true)
			err = fmt.Errorf("panic recovered during job %d", job.ID)
		}
	}()
	return r.processor.ProcessJob(ctx, job)
}
