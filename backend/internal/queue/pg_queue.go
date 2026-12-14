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
	"fmt"
	"log/slog"
	"os"
	"sync"
	"time"

	"github.com/Choke7850/sc-gallery-oss/internal/domain"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
)

type JobProcessor interface {
	ProcessJob(ctx context.Context, job *domain.ImageJob) error
}

type Runner struct {
	workerID     string
	concurrency  int
	stuckTimeout time.Duration
	jobs         *repository.JobRepo
	processor    JobProcessor
	log          *slog.Logger
}

func NewRunner(concurrency int, stuckTimeout time.Duration, jobs *repository.JobRepo, processor JobProcessor, log *slog.Logger) *Runner {
	host, _ := os.Hostname()
	return &Runner{
		workerID:     fmt.Sprintf("%s-%d", host, os.Getpid()),
		concurrency:  concurrency,
		stuckTimeout: stuckTimeout,
		jobs:         jobs,
		processor:    processor,
		log:          log,
	}
}

func (r *Runner) Start(ctx context.Context) {
	var wg sync.WaitGroup

	// Stuck-job reaper goroutine
	wg.Add(1)
	go func() {
		defer wg.Done()
		r.runReaper(ctx)
	}()

	// Worker pool goroutines
	for i := 0; i < r.concurrency; i++ {
		slot := i + 1
		wg.Add(1)
		go func() {
			defer wg.Done()
			r.runSlot(ctx, slot)
		}()
	}

	r.log.Info("worker queue started", "worker_id", r.workerID, "concurrency", r.concurrency, "stuck_timeout", r.stuckTimeout.String())
	<-ctx.Done()
	r.log.Info("worker queue draining in-flight jobs...")
	wg.Wait()
	r.log.Info("worker queue stopped cleanly")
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

		// Keep locked_at fresh during large 45MP image processing
		hbCtx, stopHB := context.WithCancel(ctx)
		go func(jobID int64) {
			t := time.NewTicker(45 * time.Second)
			defer t.Stop()
			for {
				select {
				case <-hbCtx.Done():
					return
				case <-t.C:
					_ = r.jobs.Heartbeat(hbCtx, jobID, slotID)
				}
			}
		}(job.ID)

		jobCtx, cancelJob := context.WithTimeout(ctx, 4*time.Minute)
		err = r.safeProcessJob(jobCtx, job)
		cancelJob()
		stopHB()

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
			_ = r.jobs.MarkRetryOrFailed(context.Background(), job.ID, "unexpected image parser error", true)
			err = fmt.Errorf("panic recovered during job %d", job.ID)
		}
	}()
	return r.processor.ProcessJob(ctx, job)
}
