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
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/Choke7850/sc-gallery-oss/internal/config"
	"github.com/Choke7850/sc-gallery-oss/internal/database"
	"github.com/Choke7850/sc-gallery-oss/internal/imaging"
	"github.com/Choke7850/sc-gallery-oss/internal/logger"
	"github.com/Choke7850/sc-gallery-oss/internal/queue"
	"github.com/Choke7850/sc-gallery-oss/internal/repository"
	"github.com/Choke7850/sc-gallery-oss/internal/security"
	"github.com/Choke7850/sc-gallery-oss/internal/service"
	"github.com/Choke7850/sc-gallery-oss/internal/storage"
)

func main() {
	cfg, err := config.LoadWorker()
	if err != nil {
		fmt.Fprintf(os.Stderr, "FATAL worker config validation failed: %v\n", err)
		os.Exit(1)
	}

	log := logger.New(cfg.LogLevel)
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := database.NewPool(ctx, cfg.DatabaseURL(), 20)
	if err != nil {
		log.Error("worker failed connecting to postgresql", "error", err.Error())
		os.Exit(1)
	}
	defer pool.Close()

	if err := database.RunMigrations(ctx, pool, log); err != nil {
		log.Error("worker failed running migrations", "error", err.Error())
		os.Exit(1)
	}

	photoRepo := repository.NewPhotoRepo(pool)
	jobRepo := repository.NewJobRepo(pool)
	tieredFS := storage.NewTieredFS(cfg.MediaRoot, cfg.OriginalsRoot)
	vipsProc := imaging.NewVipsProcessor(2)
	gpuProc := imaging.NewGPUImageProcessor(vipsProc, 2, log)
	archiver := service.NewHDDArchiver(tieredFS, pool, log)
	pipeline := service.NewWorkerPipeline(cfg, photoRepo, jobRepo, tieredFS, gpuProc, log)
	pipeline.SetArchiver(archiver)
	go archiver.Start(ctx)

	// Internal health & telemetry endpoint on custom port 16104
	// Basic liveness is open for local Docker HEALTHCHECK; detailed GPU/cgroup metrics require internal HMAC auth.
	collector := newWorkerMetricsCollector()
	internalAuth := cfg.WorkerInternalAuthToken()
	mux := http.NewServeMux()
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
		if err := pool.Ping(r.Context()); err != nil {
			w.WriteHeader(http.StatusServiceUnavailable)
			_, _ = w.Write([]byte(`{"status":"db_unavailable"}`))
			return
		}
		w.Header().Set("Content-Type", "application/json")
		if !security.SecureEqual(strings.TrimSpace(r.Header.Get("X-Internal-Worker-Auth")), internalAuth) {
			_, _ = w.Write([]byte(`{"status":"ok"}`))
			return
		}
		counts, _ := jobRepo.Counts(r.Context())
		_ = json.NewEncoder(w).Encode(map[string]any{
			"status":  "ok",
			"jobs":    counts,
			"metrics": collector.Snapshot(),
		})
	})

	healthSrv := &http.Server{
		Addr:              fmt.Sprintf(":%d", cfg.WorkerHealthPort),
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       5 * time.Second,
		WriteTimeout:      10 * time.Second,
		IdleTimeout:       30 * time.Second,
	}
	go func() {
		log.Info("scphoto_worker health endpoint listening", "port", cfg.WorkerHealthPort)
		if err := healthSrv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Error("worker health server error", "error", err.Error())
		}
	}()

	runner := queue.NewRunner(cfg.WorkerConcurrency, cfg.WorkerStuckTimeout, jobRepo, pipeline, log)
	runner.Start(ctx)

	shutCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_ = healthSrv.Shutdown(shutCtx)
}

type workerMetrics struct {
	CPUPct       float64 `json:"cpu_pct"`
	MemUsedBytes uint64  `json:"mem_used_bytes"`
	MemMaxBytes  uint64  `json:"mem_max_bytes"`
	GPUAvailable bool    `json:"gpu_available"`
	GPUName      string  `json:"gpu_name"`
	GPUUtilPct   float64 `json:"gpu_util_pct"`
	GPUMemUsedMB int     `json:"gpu_mem_used_mb"`
	GPUMemTotMB  int     `json:"gpu_mem_total_mb"`
	GPUTempC     int     `json:"gpu_temp_c"`
}

type workerMetricsCollector struct {
	mu          sync.Mutex
	lastSample  time.Time
	prevCPUUsec uint64
	cached      workerMetrics
}

func newWorkerMetricsCollector() *workerMetricsCollector {
	return &workerMetricsCollector{}
}

func (c *workerMetricsCollector) Snapshot() workerMetrics {
	c.mu.Lock()
	defer c.mu.Unlock()
	now := time.Now()
	if !c.lastSample.IsZero() && now.Sub(c.lastSample) < 2*time.Second {
		return c.cached
	}

	m := workerMetrics{}
	// Cgroup CPU usage
	var curUsec uint64
	var quotaCores float64
	if raw, err := os.ReadFile("/sys/fs/cgroup/cpu.stat"); err == nil {
		for _, line := range strings.Split(string(raw), "\n") {
			f := strings.Fields(line)
			if len(f) >= 2 && f[0] == "usage_usec" {
				curUsec, _ = strconv.ParseUint(f[1], 10, 64)
				break
			}
		}
	}
	if raw, err := os.ReadFile("/sys/fs/cgroup/cpu.max"); err == nil {
		f := strings.Fields(string(raw))
		if len(f) >= 2 && f[0] != "max" {
			q, e1 := strconv.ParseFloat(f[0], 64)
			p, e2 := strconv.ParseFloat(f[1], 64)
			if e1 == nil && e2 == nil && p > 0 {
				quotaCores = q / p
			}
		}
	}
	if !c.lastSample.IsZero() && curUsec >= c.prevCPUUsec {
		dtUsec := float64(now.Sub(c.lastSample).Microseconds())
		if dtUsec > 0 {
			cores := quotaCores
			if cores <= 0 {
				cores = float64(runtime.NumCPU())
			}
			m.CPUPct = (float64(curUsec-c.prevCPUUsec) / (dtUsec * cores)) * 100.0
			if m.CPUPct > 100 {
				m.CPUPct = 100
			}
		}
	}
	c.prevCPUUsec = curUsec

	// Cgroup memory
	if raw, err := os.ReadFile("/sys/fs/cgroup/memory.current"); err == nil {
		m.MemUsedBytes, _ = strconv.ParseUint(strings.TrimSpace(string(raw)), 10, 64)
	}
	if raw, err := os.ReadFile("/sys/fs/cgroup/memory.max"); err == nil {
		s := strings.TrimSpace(string(raw))
		if s != "max" {
			m.MemMaxBytes, _ = strconv.ParseUint(s, 10, 64)
		}
	}

	// Fast pure-C NVML GPU probe first (<1ms, zero nvidia-smi overhead), falling back to nvidia-smi
	probedNVML := false
	if _, statErr := os.Stat("/usr/local/bin/scphoto-nvml-probe"); statErr == nil {
		ctx, cancel := context.WithTimeout(context.Background(), 800*time.Millisecond)
		out, err := exec.CommandContext(ctx, "/usr/local/bin/scphoto-nvml-probe").Output()
		cancel()
		if err == nil {
			var gp struct {
				Available bool    `json:"gpu_available"`
				Name      string  `json:"gpu_name"`
				UtilPct   float64 `json:"gpu_util_pct"`
				MemUsedMB int     `json:"gpu_mem_used_mb"`
				MemTotMB  int     `json:"gpu_mem_total_mb"`
				TempC     int     `json:"gpu_temp_c"`
			}
			if json.Unmarshal(out, &gp) == nil && gp.Available {
				m.GPUAvailable = true
				m.GPUName = gp.Name
				m.GPUUtilPct = gp.UtilPct
				m.GPUMemUsedMB = gp.MemUsedMB
				m.GPUMemTotMB = gp.MemTotMB
				m.GPUTempC = gp.TempC
				probedNVML = true
			}
		}
	}
	if !probedNVML {
		ctx, cancel := context.WithTimeout(context.Background(), 1200*time.Millisecond)
		out, err := exec.CommandContext(ctx, "nvidia-smi",
			"--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu",
			"--format=csv,noheader,nounits").Output()
		cancel()
		if err == nil {
			line := strings.TrimSpace(strings.Split(string(out), "\n")[0])
			parts := strings.Split(line, ",")
			if len(parts) >= 5 {
				m.GPUAvailable = true
				m.GPUName = strings.TrimSpace(parts[0])
				m.GPUUtilPct, _ = strconv.ParseFloat(strings.TrimSpace(parts[1]), 64)
				m.GPUMemUsedMB, _ = strconv.Atoi(strings.TrimSpace(parts[2]))
				m.GPUMemTotMB, _ = strconv.Atoi(strings.TrimSpace(parts[3]))
				m.GPUTempC, _ = strconv.Atoi(strings.TrimSpace(parts[4]))
			}
		}
	}

	c.lastSample = now
	c.cached = m
	return m
}
