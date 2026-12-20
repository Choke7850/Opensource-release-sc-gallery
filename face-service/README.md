# `face-service/`

> **Overview:** Isolated internal Python FastAPI microservice powering 3-Angle AI Face Search (`InsightFace buffalo_l`), 300+ category Multilingual SigLIP Vision AI (`google/siglip-base-patch16-256-multilingual` FP16 batching), and local ViT NSFW moderation (`Falconsai/nsfw_image_detection`) on CUDA GPU with automatic CPU fallback and constant-time `X-Internal-AI-Token` protection. Selfie uploads are processed strictly in RAM and never written to disk.

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`app.py`](./app.py) | FastAPI microservice endpoints: `/health`, `/vision/health`, `/vision/taxonomy`, `/vision/analyze-path`, `/vision/analyze-batch`, `/vision/classify-batch`, `/vision/embed-text`, `/vision/suggest-slug`, `/vision/moderate-submission`, `/extract-path`, `/extract-upload`, `/extract-upload-multi`. |
| [`vision_taxonomy.py`](./vision_taxonomy.py) | Granular `v3_granular_300` taxonomy defining 315 concepts (185 curated categories across 15 macro-groups + 120 open-vocabulary dynamic auto-discovered categories + 10 color/mood tags). |
| [`requirements.txt`](./requirements.txt) | Python dependency manifest. |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
