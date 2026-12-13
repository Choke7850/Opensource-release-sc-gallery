# `face-service/`

> **Overview:** Isolated internal Python FastAPI microservice powering AI Face Search via InsightFace (`buffalo_l`: SCRFD detection + ArcFace 512-d recognition) on ONNX Runtime with optional CUDA GPU acceleration and automatic CPU fallback. Selfie uploads are processed strictly in RAM and never written to disk.

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`app.py`](./app.py) | Python module (537 lines). Endpoints: `/health`, `/vision/health`, `/vision/taxonomy`. Key symbols: `get_analyzer`, `ExtractPathRequest`, `FaceDetectionOut`, `ExtractPathResponse`, `ExtractUploadResponse`, `VisionTagOut`, `VisionAnalyzePathResponse`, `VisionEmbedTextRequest`, `VisionEmbedTextResponse`, `health`. |
| [`requirements.txt`](./requirements.txt) | Project dependency/build manifest (18 lines). |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
