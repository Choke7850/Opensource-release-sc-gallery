# Multi-stage non-root build for scphoto_worker
# Stage 1: Go Worker Binary
FROM golang:1.23-bookworm AS go-builder

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates tzdata && rm -rf /var/lib/apt/lists/*

ENV GOPROXY=https://proxy.golang.org,direct

WORKDIR /src
COPY backend/go.mod backend/go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download

COPY backend/ ./
RUN --mount=type=cache,target=/go/pkg/mod \
    CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /out/scphoto-worker ./cmd/worker

# Stage 2: C++17 CUDA (nvJPEG + Area Resize Kernel + libwebp) & Pure-C NVML Hardware Probe
FROM nvidia/cuda:12.6.3-devel-ubuntu24.04 AS cuda-builder

RUN apt-get update && apt-get install -y --no-install-recommends \
    libwebp-dev \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /native
COPY native/gpu-worker/scphoto_gpu_proc.cu native/gpu-worker/scphoto_nvml_probe.c ./
RUN mkdir -p /out \
    && nvcc -O3 -std=c++17 \
       -gencode arch=compute_86,code=sm_86 \
       -gencode arch=compute_75,code=sm_75 \
       -gencode arch=compute_86,code=compute_86 \
       scphoto_gpu_proc.cu -o /out/scphoto-gpu-proc -lnvjpeg -lwebp \
    && gcc -O3 -Wall scphoto_nvml_probe.c -o /out/scphoto-nvml-probe -ldl

# Stage 3: Lean CUDA Runtime + glibc (supports NVIDIA NVIDIA CUDA GPU nvJPEG, NVML & libvips fallback for HEIC/PNG)
FROM nvidia/cuda:12.6.3-runtime-ubuntu24.04

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
    libwebp7 \
    libvips-tools \
    libheif1 \
    ca-certificates \
    tzdata \
    wget \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd -g 10101 -r scphoto \
    && useradd -u 10101 -r -g scphoto -M -s /usr/sbin/nologin scphoto \
    && mkdir -p /srv/scphoto/media/staging /srv/scphoto/media/originals_cache \
                /srv/scphoto/media/thumb /srv/scphoto/media/preview \
                /srv/scphoto/media/quarantine /srv/scphoto/originals/photos \
    && chown -R 10101:10101 /srv/scphoto

# Copy libnvjpeg runtime shared libraries directly from cuda-builder
COPY --from=cuda-builder /usr/local/cuda/lib64/libnvjpeg.so* /usr/local/cuda/lib64/
RUN ldconfig

COPY --from=go-builder /out/scphoto-worker /usr/local/bin/scphoto-worker
COPY --from=cuda-builder /out/scphoto-gpu-proc /usr/local/bin/scphoto-gpu-proc
COPY --from=cuda-builder /out/scphoto-nvml-probe /usr/local/bin/scphoto-nvml-probe

USER 10101:10101
EXPOSE 16104

HEALTHCHECK --interval=20s --timeout=4s --start-period=15s --retries=3 \
    CMD wget -qO- http://127.0.0.1:16104/healthz >/dev/null 2>&1 || exit 1

ENTRYPOINT ["/usr/local/bin/scphoto-worker"]
