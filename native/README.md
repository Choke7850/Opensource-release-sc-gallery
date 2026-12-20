# `native/` — C++17 CUDA GPU Processor & Pure-C NVML Probe (`v3.0.1.4-beta`)

Native low-level C/C++ binaries compiled into the `scphoto_worker` container to offload heavy image processing and hardware telemetry away from the CPU and Go garbage collector.

## Contents
- `gpu-worker/scphoto_gpu_proc.cu`: C++17 + CUDA 12.6 + nvJPEG + `libwebp` GPU image processor. Performs hardware JPEG decoding, EXIF orientation-aware CUDA area downscaling (`1920px` preview, `480px` thumb, `32×32` BlurHash RGB), decompression-bomb checks (`MAX_SAFE_SIDE = 20000`, `MAX_SAFE_PIXELS = 150M`), and stripped WebP output.
- `nvml-probe/scphoto_nvml_probe.c`: Pure-C zero-overhead NVIDIA Management Library (`libnvidia-ml.so.1`) probe (`<1 ms` execution) outputting GPU name, utilization %, VRAM used/total MiB, and temperature °C as JSON for `/admin` and `/admin/health`.
