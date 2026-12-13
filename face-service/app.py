# ==============================================================================
# SC Gallery Open-Source / Source-Available Edition
# Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) - ToolsCenter
# License: PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)
# Repository: https://github.com/Choke7850/Opensource-release-sc-gallery
# Commercial Licensing & Inquiries:
#   Email: choke16614@gmail.com | toolscenter.co@gmail.com
#   Web: https://www.toolscenter.co | https://www.toolscenter.site
#   Fastwork: https://fastwork.com/user/tool
#   Instagram: https://www.instagram.com/choke7850 | https://www.instagram.com/toolscenter.site
#   GitHub: https://github.com/Choke7850
# ==============================================================================

import io
import logging
import os
import threading
from typing import List, Optional

import cv2
import numpy as np
import onnxruntime as ort
from fastapi import FastAPI, File, HTTPException, UploadFile
from insightface.app import FaceAnalysis
from PIL import Image, ImageOps
from pydantic import BaseModel

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("scphoto_face")

PREVIEW_ROOT = os.path.realpath(os.environ.get("PREVIEW_ROOT", "/srv/scphoto/media/preview"))
MODEL_NAME = os.environ.get("FACE_MODEL_NAME", "buffalo_l")
MAX_UPLOAD_BYTES = 15 * 1024 * 1024  # 15 MiB cap for selfie uploads
MIN_DET_SCORE = float(os.environ.get("FACE_MIN_DET_SCORE", "0.52"))

app = FastAPI(title="SC Photo AI Face Service", docs_url=None, redoc_url=None, openapi_url=None)

_analyzer: Optional[FaceAnalysis] = None
_active_provider: str = "initializing"
_model_lock = threading.Lock()


def get_analyzer() -> FaceAnalysis:
    global _analyzer, _active_provider
    if _analyzer is not None:
        return _analyzer
    with _model_lock:
        if _analyzer is not None:
            return _analyzer
        available = ort.get_available_providers()
        logger.info("ONNX Runtime available providers: %s", available)
        providers = []
        if "CUDAExecutionProvider" in available:
            providers.append("CUDAExecutionProvider")
        providers.append("CPUExecutionProvider")

        fa = FaceAnalysis(name=MODEL_NAME, providers=providers)
        ctx_id = 0 if "CUDAExecutionProvider" in providers else -1
        fa.prepare(ctx_id=ctx_id, det_size=(640, 640))
        _active_provider = providers[0]
        _analyzer = fa
        logger.info("Loaded InsightFace model '%s' on provider: %s", MODEL_NAME, _active_provider)
        return _analyzer


@app.on_event("startup")
def _startup_preload() -> None:
    try:
        get_analyzer()
    except Exception as exc:
        logger.exception("Failed to preload InsightFace model on startup: %s", exc)


class ExtractPathRequest(BaseModel):
    rel_path: str


class FaceDetectionOut(BaseModel):
    face_index: int
    bbox_x: float
    bbox_y: float
    bbox_w: float
    bbox_h: float
    det_score: float
    embedding: List[float]


class ExtractPathResponse(BaseModel):
    width: int
    height: int
    faces: List[FaceDetectionOut]


class ExtractUploadResponse(BaseModel):
    faces_found: int
    det_score: float
    embedding: List[float]


def _normalize_embedding(vec: np.ndarray) -> List[float]:
    arr = np.asarray(vec, dtype=np.float32)
    norm = float(np.linalg.norm(arr))
    if norm > 1e-8:
        arr = arr / norm
    return arr.tolist()


def _decode_image_bytes(raw: bytes) -> np.ndarray:
    # Decode with Pillow first so EXIF orientation (mobile selfies!) is applied correctly
    try:
        with Image.open(io.BytesIO(raw)) as img:
            img = ImageOps.exif_transpose(img).convert("RGB")
            # Downscale huge mobile selfies to max 1600px for speed
            max_side = max(img.width, img.height)
            if max_side > 1600:
                scale = 1600.0 / float(max_side)
                img = img.resize((max(1, int(img.width * scale)), max(1, int(img.height * scale))), Image.Resampling.LANCZOS)
            rgb = np.array(img)
            return cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    except Exception:
        buf = np.frombuffer(raw, dtype=np.uint8)
        bgr = cv2.imdecode(buf, cv2.IMREAD_COLOR)
        if bgr is None:
            raise HTTPException(status_code=400, detail="Unsupported or corrupted image file")
        return bgr


@app.get("/health")
def health():
    ready = _analyzer is not None
    return {
        "status": "ok" if ready else "loading",
        "ready": ready,
        "provider": _active_provider,
        "model": MODEL_NAME,
    }


@app.post("/extract-path", response_model=ExtractPathResponse)
def extract_path(req: ExtractPathRequest):
    rel = (req.rel_path or "").strip().lstrip("/\\")
    if not rel or ".." in rel:
        raise HTTPException(status_code=400, detail="Invalid relative path")

    full_path = os.path.realpath(os.path.join(PREVIEW_ROOT, rel))
    if not full_path.startswith(PREVIEW_ROOT + os.sep):
        raise HTTPException(status_code=403, detail="Path outside preview root")
    if not os.path.isfile(full_path):
        raise HTTPException(status_code=404, detail="Preview file not found")

    try:
        with open(full_path, "rb") as f:
            raw = f.read()
        bgr = _decode_image_bytes(raw)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to read image: {exc}")

    h, w = bgr.shape[:2]
    fa = get_analyzer()
    with _model_lock:
        detected = fa.get(bgr)

    out: List[FaceDetectionOut] = []
    idx = 0
    for face in detected:
        score = float(getattr(face, "det_score", 0.0))
        if score < MIN_DET_SCORE:
            continue
        emb = getattr(face, "normed_embedding", None)
        if emb is None:
            emb = getattr(face, "embedding", None)
        if emb is None or len(emb) != 512:
            continue
        x1, y1, x2, y2 = [float(v) for v in face.bbox]
        bw = max(0.0, x2 - x1)
        bh = max(0.0, y2 - y1)
        # Skip ultra-tiny noise boxes (< 20px)
        if bw < 20.0 or bh < 20.0:
            continue
        out.append(
            FaceDetectionOut(
                face_index=idx,
                bbox_x=round(x1 / max(w, 1), 4),
                bbox_y=round(y1 / max(h, 1), 4),
                bbox_w=round(bw / max(w, 1), 4),
                bbox_h=round(bh / max(h, 1), 4),
                det_score=round(score, 4),
                embedding=_normalize_embedding(emb),
            )
        )
        idx += 1

    return ExtractPathResponse(width=w, height=h, faces=out)


@app.post("/extract-upload", response_model=ExtractUploadResponse)
async def extract_upload(file: UploadFile = File(...)):
    raw = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(raw) == 0:
        raise HTTPException(status_code=400, detail="Empty image upload")
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Image too large (max 15 MB)")

    bgr = _decode_image_bytes(raw)
    # Immediately release raw bytes reference (processed strictly in RAM, never saved to disk)
    del raw

    fa = get_analyzer()
    with _model_lock:
        detected = fa.get(bgr)

    valid = []
    for face in detected:
        score = float(getattr(face, "det_score", 0.0))
        if score < 0.45:
            continue
        emb = getattr(face, "normed_embedding", None)
        if emb is None:
            emb = getattr(face, "embedding", None)
        if emb is None or len(emb) != 512:
            continue
        x1, y1, x2, y2 = [float(v) for v in face.bbox]
        area = max(0.0, x2 - x1) * max(0.0, y2 - y1)
        valid.append((area * score, score, emb))

    if not valid:
        raise HTTPException(
            status_code=422,
            detail="ไม่พบใบหน้าที่ชัดเจนในภาพ กรุณาใช้ภาพหน้าตรงที่มีแสงเพียงพอ",
        )

    # Pick the most prominent face in the selfie
    valid.sort(key=lambda item: item[0], reverse=True)
    _, best_score, best_emb = valid[0]

    return ExtractUploadResponse(
        faces_found=len(valid),
        det_score=round(best_score, 4),
        embedding=_normalize_embedding(best_emb),
    )
