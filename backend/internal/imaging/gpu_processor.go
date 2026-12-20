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
package imaging

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"image"
	"image/color"
	"log/slog"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"github.com/bbrks/go-blurhash"
)

// ImageProcessor abstracts GPU-accelerated CUDA processing and CPU libvips fallback.
type ImageProcessor interface {
	ProcessImage(ctx context.Context, srcAbs, thumbDstAbs, previewDstAbs string) (*ProcessResult, error)
}

// GPUImageProcessor invokes the compiled C++/CUDA nvJPEG engine (/usr/local/bin/scphoto-gpu-proc)
// on the NVIDIA NVIDIA CUDA GPU for high-speed JPEG decode + EXIF orient + GPU downsampling + WebP output,
// falling back seamlessly to libvips only for non-JPEG formats (HEIC/PNG/AVIF) or exotic JPEGs.
type GPUImageProcessor struct {
	binPath  string
	fallback *VipsProcessor
	gpuSem   chan struct{}
	log      *slog.Logger
}

func NewGPUImageProcessor(fallback *VipsProcessor, maxConcurrentGPU int, log *slog.Logger) *GPUImageProcessor {
	if maxConcurrentGPU < 1 {
		maxConcurrentGPU = 2
	}
	return &GPUImageProcessor{
		binPath:  "/usr/local/bin/scphoto-gpu-proc",
		fallback: fallback,
		gpuSem:   make(chan struct{}, maxConcurrentGPU),
		log:      log,
	}
}

type gpuProcOutput struct {
	Engine   string  `json:"engine"`
	Width    int     `json:"width"`
	Height   int     `json:"height"`
	BHW      int     `json:"bh_w"`
	BHH      int     `json:"bh_h"`
	GPUMs    float64 `json:"gpu_ms"`
	BHRGBB64 string  `json:"bh_rgb_b64"`
}

func (g *GPUImageProcessor) ProcessImage(ctx context.Context, srcAbs, thumbDstAbs, previewDstAbs string) (*ProcessResult, error) {
	if err := os.MkdirAll(filepath.Dir(thumbDstAbs), 0o755); err != nil {
		return nil, err
	}
	if err := os.MkdirAll(filepath.Dir(previewDstAbs), 0o755); err != nil {
		return nil, err
	}

	if _, statErr := os.Stat(g.binPath); statErr != nil {
		return g.fallback.ProcessImage(ctx, srcAbs, thumbDstAbs, previewDstAbs)
	}

	// Acquire bounded CUDA VRAM slot so worker never contends with scphoto_face on 6GB NVIDIA CUDA GPU
	select {
	case g.gpuSem <- struct{}{}:
		defer func() { <-g.gpuSem }()
	case <-ctx.Done():
		return nil, ctx.Err()
	}

	cmd := exec.CommandContext(ctx, g.binPath, srcAbs, thumbDstAbs, previewDstAbs)
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	err := cmd.Run()
	if err != nil {
		var exitErr *exec.ExitError
		// Exit code 3 = non-JPEG/exotic JPEG; 4..8 = transient GPU/VRAM issue -> transparent libvips fallback
		if errors.As(err, &exitErr) && (exitErr.ExitCode() == 3 || (exitErr.ExitCode() >= 4 && exitErr.ExitCode() <= 9)) {
			if g.log != nil && exitErr.ExitCode() != 3 {
				g.log.Warn("gpu_proc_fallback_to_vips", "exit_code", exitErr.ExitCode(), "stderr", strings.TrimSpace(stderr.String()))
			}
			return g.fallback.ProcessImage(ctx, srcAbs, thumbDstAbs, previewDstAbs)
		}
		if g.log != nil {
			g.log.Warn("gpu_proc_error_fallback_to_vips", "error", err.Error(), "stderr", strings.TrimSpace(stderr.String()))
		}
		return g.fallback.ProcessImage(ctx, srcAbs, thumbDstAbs, previewDstAbs)
	}

	var out gpuProcOutput
	if jErr := json.Unmarshal(bytes.TrimSpace(stdout.Bytes()), &out); jErr != nil || out.Width < 1 || out.Height < 1 {
		return g.fallback.ProcessImage(ctx, srcAbs, thumbDstAbs, previewDstAbs)
	}

	bh := encodeBlurHashFromRawRGB(out.BHRGBB64, out.BHW, out.BHH)
	if g.log != nil {
		g.log.Debug("gpu_image_processed", "engine", out.Engine, "w", out.Width, "h", out.Height, "gpu_ms", out.GPUMs)
	}
	return &ProcessResult{
		Width:    out.Width,
		Height:   out.Height,
		BlurHash: bh,
	}, nil
}

func encodeBlurHashFromRawRGB(b64 string, w, h int) string {
	const fallbackHash = "L6PZfSi_.AyE_3t7t7R**0o#DgR4"
	if len(b64) == 0 || w < 1 || h < 1 || w > 64 || h > 64 {
		return fallbackHash
	}
	raw, err := base64.StdEncoding.DecodeString(b64)
	if err != nil || len(raw) < w*h*3 {
		return fallbackHash
	}
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			idx := (y*w + x) * 3
			img.SetRGBA(x, y, color.RGBA{R: raw[idx], G: raw[idx+1], B: raw[idx+2], A: 255})
		}
	}
	hash, err := blurhash.Encode(4, 3, img)
	if err != nil || len(hash) == 0 {
		return fallbackHash
	}
	return hash
}
