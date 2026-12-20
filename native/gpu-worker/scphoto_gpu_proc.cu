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
// scphoto_gpu_proc.cu
// High-performance C++17 + CUDA + nvJPEG + libwebp GPU image pipeline for NVIDIA NVIDIA CUDA GPU.
// Performs hardware-accelerated JPEG decode -> GPU EXIF orientation transform ->
// GPU box/area-averaged super-sampling resize (1920px preview + 480px thumb + 32x32 BlurHash RGB)
// -> stripped WebP encoding, keeping CPU overhead minimal and VRAM tightly bounded (<150 MiB/job).

#include <cuda_runtime.h>
#include <nvjpeg.h>
#include <webp/encode.h>

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <string>
#include <vector>

static constexpr int MAX_SAFE_SIDE = 20000;
static constexpr int64_t MAX_SAFE_PIXELS = 150000000LL;

// ---------------------------------------------------------------------------
// Minimal EXIF Orientation parser (reads TIFF tag 0x0112 from JPEG APP1)
// ---------------------------------------------------------------------------
static uint16_t read_u16(const uint8_t* p, bool le) {
    return le ? (uint16_t)(p[0] | (p[1] << 8)) : (uint16_t)((p[0] << 8) | p[1]);
}

static uint32_t read_u32(const uint8_t* p, bool le) {
    return le ? ((uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24))
              : (((uint32_t)p[0] << 24) | ((uint32_t)p[1] << 16) | ((uint32_t)p[2] << 8) | (uint32_t)p[3]);
}

static int parse_jpeg_exif_orientation(const uint8_t* data, size_t len) {
    if (len < 12 || data[0] != 0xFF || data[1] != 0xD8) return 1;
    size_t pos = 2;
    while (pos + 4 <= len) {
        if (data[pos] != 0xFF) break;
        while (pos < len && data[pos] == 0xFF) pos++;
        if (pos >= len) break;
        uint8_t marker = data[pos++];
        if (marker == 0xD9 || marker == 0xDA) break; // EOI or SOS
        if (pos + 2 > len) break;
        uint16_t seg_len = (uint16_t)((data[pos] << 8) | data[pos + 1]);
        if (seg_len < 2 || pos + seg_len > len) break;

        if (marker == 0xE1 && seg_len >= 16) {
            const uint8_t* seg = data + pos + 2;
            size_t avail = seg_len - 2;
            if (avail >= 14 && std::memcmp(seg, "Exif\0\0", 6) == 0) {
                const uint8_t* tiff = seg + 6;
                size_t tiff_len = avail - 6;
                if (tiff_len < 8) return 1;
                bool le = (tiff[0] == 'I' && tiff[1] == 'I');
                bool be = (tiff[0] == 'M' && tiff[1] == 'M');
                if (!le && !be) return 1;
                if (read_u16(tiff + 2, le) != 42) return 1;
                uint32_t ifd_off = read_u32(tiff + 4, le);
                if (ifd_off + 2 > tiff_len) return 1;
                uint16_t entries = read_u16(tiff + ifd_off, le);
                size_t entry_pos = ifd_off + 2;
                for (uint16_t i = 0; i < entries && entry_pos + 12 <= tiff_len; ++i, entry_pos += 12) {
                    uint16_t tag = read_u16(tiff + entry_pos, le);
                    if (tag == 0x0112) {
                        uint16_t orient = read_u16(tiff + entry_pos + 8, le);
                        if (orient >= 1 && orient <= 8) return (int)orient;
                        return 1;
                    }
                }
            }
        }
        pos += seg_len;
    }
    return 1;
}

// ---------------------------------------------------------------------------
// CUDA Kernel: Orientation-aware high-quality Area/Bilinear Downscaler
// Maps each destination pixel (dx, dy) back through EXIF orientation into the
// raw source planar/interleaved RGB buffer and averages the covered source footprint.
// ---------------------------------------------------------------------------
__device__ __forceinline__ void map_oriented_to_raw(
    float ox, float oy, int ow, int oh, int orient, float& rx, float& ry
) {
    switch (orient) {
        case 2: rx = (ow - 1.0f) - ox; ry = oy; break;
        case 3: rx = (ow - 1.0f) - ox; ry = (oh - 1.0f) - oy; break;
        case 4: rx = ox; ry = (oh - 1.0f) - oy; break;
        case 5: rx = oy; ry = ox; break;
        case 6: rx = oy; ry = (ow - 1.0f) - ox; break;
        case 7: rx = (oh - 1.0f) - oy; ry = (ow - 1.0f) - ox; break;
        case 8: rx = (oh - 1.0f) - oy; ry = ox; break;
        default: rx = ox; ry = oy; break;
    }
}

__global__ void cuda_orient_resize_area_rgb_kernel(
    const uint8_t* __restrict__ src_rgb,
    int src_w,
    int src_h,
    int src_pitch,
    int orient,
    int oriented_w,
    int oriented_h,
    uint8_t* __restrict__ dst_rgb,
    int dst_w,
    int dst_h
) {
    int dx = blockIdx.x * blockDim.x + threadIdx.x;
    int dy = blockIdx.y * blockDim.y + threadIdx.y;
    if (dx >= dst_w || dy >= dst_h) return;

    float scale_x = (float)oriented_w / (float)dst_w;
    float scale_y = (float)oriented_h / (float)dst_h;

    // Area box bounds in oriented space
    float ox0 = dx * scale_x;
    float oy0 = dy * scale_y;
    float ox1 = (dx + 1) * scale_x;
    float oy1 = (dy + 1) * scale_y;

    // Clamp max samples per axis to 8 for ultra-fast bounded runtime on 45MP->32px
    int nx = (int)ceilf(scale_x);
    int ny = (int)ceilf(scale_y);
    if (nx < 1) nx = 1;
    if (ny < 1) ny = 1;
    if (nx > 8) nx = 8;
    if (ny > 8) ny = 8;

    float step_x = (ox1 - ox0) / (float)nx;
    float step_y = (oy1 - oy0) / (float)ny;

    float acc_r = 0.0f, acc_g = 0.0f, acc_b = 0.0f;
    int count = 0;

    for (int j = 0; j < ny; ++j) {
        float oy = oy0 + (j + 0.5f) * step_y;
        for (int i = 0; i < nx; ++i) {
            float ox = ox0 + (i + 0.5f) * step_x;
            float rx, ry;
            map_oriented_to_raw(ox, oy, oriented_w, oriented_h, orient, rx, ry);

            int ix = (int)floorf(rx);
            int iy = (int)floorf(ry);
            if (ix < 0) ix = 0;
            if (iy < 0) iy = 0;
            if (ix >= src_w) ix = src_w - 1;
            if (iy >= src_h) iy = src_h - 1;

            const uint8_t* px = src_rgb + (size_t)iy * src_pitch + (size_t)ix * 3;
            acc_r += px[0];
            acc_g += px[1];
            acc_b += px[2];
            count++;
        }
    }

    float inv = (count > 0) ? (1.0f / (float)count) : 1.0f;
    uint8_t* out = dst_rgb + ((size_t)dy * dst_w + dx) * 3;
    out[0] = (uint8_t)min(255.0f, max(0.0f, acc_r * inv + 0.5f));
    out[1] = (uint8_t)min(255.0f, max(0.0f, acc_g * inv + 0.5f));
    out[2] = (uint8_t)min(255.0f, max(0.0f, acc_b * inv + 0.5f));
}

static void compute_target_dims(int ow, int oh, int max_w, int max_h, int& tw, int& th) {
    if (ow <= max_w && oh <= max_h) {
        tw = ow;
        th = oh;
        return;
    }
    double rx = (double)max_w / (double)ow;
    double ry = (double)max_h / (double)oh;
    double r = std::min(rx, ry);
    tw = std::max(1, (int)std::llround(ow * r));
    th = std::max(1, (int)std::llround(oh * r));
}

static bool write_webp_atomic(const uint8_t* rgb, int w, int h, float quality, const std::string& dst_path) {
    uint8_t* webp_buf = nullptr;
    size_t webp_size = WebPEncodeRGB(rgb, w, h, w * 3, quality, &webp_buf);
    if (webp_size == 0 || !webp_buf) {
        return false;
    }
    std::string tmp_path = dst_path + ".gpu.part";
    std::ofstream ofs(tmp_path, std::ios::binary | std::ios::trunc);
    if (!ofs) {
        WebPFree(webp_buf);
        return false;
    }
    ofs.write(reinterpret_cast<const char*>(webp_buf), (std::streamsize)webp_size);
    ofs.flush();
    bool ok = ofs.good();
    ofs.close();
    WebPFree(webp_buf);
    if (!ok) {
        std::remove(tmp_path.c_str());
        return false;
    }
    if (std::rename(tmp_path.c_str(), dst_path.c_str()) != 0) {
        std::remove(tmp_path.c_str());
        return false;
    }
    return true;
}

static std::string base64_encode(const uint8_t* data, size_t len) {
    static const char tbl[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    std::string out;
    out.reserve(((len + 2) / 3) * 4);
    for (size_t i = 0; i < len; i += 3) {
        uint32_t v = ((uint32_t)data[i]) << 16;
        if (i + 1 < len) v |= ((uint32_t)data[i + 1]) << 8;
        if (i + 2 < len) v |= data[i + 2];
        out.push_back(tbl[(v >> 18) & 0x3F]);
        out.push_back(tbl[(v >> 12) & 0x3F]);
        out.push_back((i + 1 < len) ? tbl[(v >> 6) & 0x3F] : '=');
        out.push_back((i + 2 < len) ? tbl[v & 0x3F] : '=');
    }
    return out;
}

int main(int argc, char** argv) {
    if (argc < 4) {
        std::fprintf(stderr, "usage: %s <src_jpeg> <thumb_webp> <preview_webp>\n", argv[0]);
        return 2;
    }
    const std::string src_path = argv[1];
    const std::string thumb_path = argv[2];
    const std::string preview_path = argv[3];

    auto t0 = std::chrono::steady_clock::now();

    // 1. Read source file into host memory
    std::ifstream ifs(src_path, std::ios::binary | std::ios::ate);
    if (!ifs) {
        std::fprintf(stderr, "cannot open source file\n");
        return 10;
    }
    std::streamsize fsize = ifs.tellg();
    if (fsize <= 16 || fsize > 120 * 1024 * 1024) {
        std::fprintf(stderr, "invalid source file size\n");
        return 11;
    }
    ifs.seekg(0, std::ios::beg);
    std::vector<uint8_t> raw((size_t)fsize);
    if (!ifs.read(reinterpret_cast<char*>(raw.data()), fsize)) {
        std::fprintf(stderr, "failed reading source file\n");
        return 12;
    }
    ifs.close();

    // Only JPEG is handled directly by nvJPEG; exit code 3 signals Go to use libvips fallback
    if (raw[0] != 0xFF || raw[1] != 0xD8) {
        std::fprintf(stderr, "non-jpeg format\n");
        return 3;
    }

    int orient = parse_jpeg_exif_orientation(raw.data(), raw.size());

    // 2. Initialize CUDA & nvJPEG
    int dev_count = 0;
    if (cudaGetDeviceCount(&dev_count) != cudaSuccess || dev_count < 1) {
        std::fprintf(stderr, "no cuda gpu available\n");
        return 4;
    }
    cudaSetDevice(0);

    cudaStream_t stream = nullptr;
    if (cudaStreamCreate(&stream) != cudaSuccess) {
        std::fprintf(stderr, "cudaStreamCreate failed\n");
        return 5;
    }

    nvjpegHandle_t nv_handle = nullptr;
    nvjpegJpegState_t nv_state = nullptr;
    if (nvjpegCreateSimple(&nv_handle) != NVJPEG_STATUS_SUCCESS ||
        nvjpegJpegStateCreate(nv_handle, &nv_state) != NVJPEG_STATUS_SUCCESS) {
        if (nv_state) nvjpegJpegStateDestroy(nv_state);
        if (nv_handle) nvjpegDestroy(nv_handle);
        cudaStreamDestroy(stream);
        std::fprintf(stderr, "nvjpeg init failed\n");
        return 6;
    }

    int n_components = 0;
    nvjpegChromaSubsampling_t subsampling;
    int widths[NVJPEG_MAX_COMPONENT] = {0};
    int heights[NVJPEG_MAX_COMPONENT] = {0};

    if (nvjpegGetImageInfo(nv_handle, raw.data(), raw.size(), &n_components, &subsampling, widths, heights) != NVJPEG_STATUS_SUCCESS) {
        nvjpegJpegStateDestroy(nv_state);
        nvjpegDestroy(nv_handle);
        cudaStreamDestroy(stream);
        std::fprintf(stderr, "nvjpegGetImageInfo failed\n");
        return 3; // allow libvips fallback for exotic/CMYK JPEGs
    }

    int raw_w = widths[0];
    int raw_h = heights[0];
    if (raw_w < 1 || raw_h < 1 || raw_w > MAX_SAFE_SIDE || raw_h > MAX_SAFE_SIDE ||
        (int64_t)raw_w * (int64_t)raw_h > MAX_SAFE_PIXELS) {
        nvjpegJpegStateDestroy(nv_state);
        nvjpegDestroy(nv_handle);
        cudaStreamDestroy(stream);
        std::fprintf(stderr, "image dimensions exceed safe ceiling (%dx%d)\n", raw_w, raw_h);
        return 13;
    }

    // Allocate GPU buffer for interleaved RGB decoded image
    uint8_t* d_src = nullptr;
    size_t src_pitch = (size_t)raw_w * 3;
    if (cudaMalloc(&d_src, src_pitch * (size_t)raw_h) != cudaSuccess) {
        nvjpegJpegStateDestroy(nv_state);
        nvjpegDestroy(nv_handle);
        cudaStreamDestroy(stream);
        std::fprintf(stderr, "cudaMalloc src failed\n");
        return 7;
    }

    nvjpegImage_t nv_out;
    std::memset(&nv_out, 0, sizeof(nv_out));
    nv_out.channel[0] = d_src;
    nv_out.pitch[0] = src_pitch;

    if (nvjpegDecode(nv_handle, nv_state, raw.data(), raw.size(), NVJPEG_OUTPUT_RGBI, &nv_out, stream) != NVJPEG_STATUS_SUCCESS) {
        cudaFree(d_src);
        nvjpegJpegStateDestroy(nv_state);
        nvjpegDestroy(nv_handle);
        cudaStreamDestroy(stream);
        std::fprintf(stderr, "nvjpegDecode failed\n");
        return 3; // allow libvips fallback (e.g. progressive/CMYK/12-bit)
    }

    int oriented_w = (orient >= 5 && orient <= 8) ? raw_h : raw_w;
    int oriented_h = (orient >= 5 && orient <= 8) ? raw_w : raw_h;

    int prev_w = 0, prev_h = 0;
    int thumb_w = 0, thumb_h = 0;
    compute_target_dims(oriented_w, oriented_h, 1920, 16000, prev_w, prev_h);
    compute_target_dims(oriented_w, oriented_h, 480, 4800, thumb_w, thumb_h);
    int bh_w = 32;
    int bh_h = std::max(1, (int)std::llround(32.0 * (double)oriented_h / (double)oriented_w));
    if (bh_h > 64) bh_h = 64;

    uint8_t *d_prev = nullptr, *d_thumb = nullptr, *d_bh = nullptr;
    size_t prev_bytes = (size_t)prev_w * prev_h * 3;
    size_t thumb_bytes = (size_t)thumb_w * thumb_h * 3;
    size_t bh_bytes = (size_t)bh_w * bh_h * 3;

    bool alloc_ok = (cudaMalloc(&d_prev, prev_bytes) == cudaSuccess) &&
                    (cudaMalloc(&d_thumb, thumb_bytes) == cudaSuccess) &&
                    (cudaMalloc(&d_bh, bh_bytes) == cudaSuccess);
    if (!alloc_ok) {
        if (d_prev) cudaFree(d_prev);
        if (d_thumb) cudaFree(d_thumb);
        if (d_bh) cudaFree(d_bh);
        cudaFree(d_src);
        nvjpegJpegStateDestroy(nv_state);
        nvjpegDestroy(nv_handle);
        cudaStreamDestroy(stream);
        std::fprintf(stderr, "cudaMalloc outputs failed\n");
        return 8;
    }

    dim3 block(16, 16);
    dim3 grid_prev((prev_w + 15) / 16, (prev_h + 15) / 16);
    dim3 grid_thumb((thumb_w + 15) / 16, (thumb_h + 15) / 16);
    dim3 grid_bh((bh_w + 15) / 16, (bh_h + 15) / 16);

    cuda_orient_resize_area_rgb_kernel<<<grid_prev, block, 0, stream>>>(
        d_src, raw_w, raw_h, (int)src_pitch, orient, oriented_w, oriented_h, d_prev, prev_w, prev_h);
    cuda_orient_resize_area_rgb_kernel<<<grid_thumb, block, 0, stream>>>(
        d_src, raw_w, raw_h, (int)src_pitch, orient, oriented_w, oriented_h, d_thumb, thumb_w, thumb_h);
    cuda_orient_resize_area_rgb_kernel<<<grid_bh, block, 0, stream>>>(
        d_src, raw_w, raw_h, (int)src_pitch, orient, oriented_w, oriented_h, d_bh, bh_w, bh_h);

    std::vector<uint8_t> h_prev(prev_bytes);
    std::vector<uint8_t> h_thumb(thumb_bytes);
    std::vector<uint8_t> h_bh(bh_bytes);

    cudaMemcpyAsync(h_prev.data(), d_prev, prev_bytes, cudaMemcpyDeviceToHost, stream);
    cudaMemcpyAsync(h_thumb.data(), d_thumb, thumb_bytes, cudaMemcpyDeviceToHost, stream);
    cudaMemcpyAsync(h_bh.data(), d_bh, bh_bytes, cudaMemcpyDeviceToHost, stream);

    cudaError_t sync_err = cudaStreamSynchronize(stream);

    // Release ALL GPU VRAM immediately before WebP file writes
    cudaFree(d_bh);
    cudaFree(d_thumb);
    cudaFree(d_prev);
    cudaFree(d_src);
    nvjpegJpegStateDestroy(nv_state);
    nvjpegDestroy(nv_handle);
    cudaStreamDestroy(stream);

    if (sync_err != cudaSuccess) {
        std::fprintf(stderr, "cuda sync failed: %s\n", cudaGetErrorString(sync_err));
        return 9;
    }

    if (!write_webp_atomic(h_thumb.data(), thumb_w, thumb_h, 78.0f, thumb_path)) {
        std::fprintf(stderr, "write thumb webp failed\n");
        return 14;
    }
    if (!write_webp_atomic(h_prev.data(), prev_w, prev_h, 84.0f, preview_path)) {
        std::remove(thumb_path.c_str());
        std::fprintf(stderr, "write preview webp failed\n");
        return 15;
    }

    auto t1 = std::chrono::steady_clock::now();
    double elapsed_ms = std::chrono::duration<double, std::milli>(t1 - t0).count();
    std::string bh_b64 = base64_encode(h_bh.data(), h_bh.size());

    std::printf(
        "{\"engine\":\"cuda_nvjpeg\",\"width\":%d,\"height\":%d,\"bh_w\":%d,\"bh_h\":%d,\"gpu_ms\":%.2f,\"bh_rgb_b64\":\"%s\"}\n",
        oriented_w, oriented_h, bh_w, bh_h, elapsed_ms, bh_b64.c_str()
    );
    return 0;
}
