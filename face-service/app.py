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
import base64
from concurrent.futures import ThreadPoolExecutor
import hmac
import io
import logging
import os
import re
import threading
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np
import onnxruntime as ort
from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile
from insightface.app import FaceAnalysis
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool

from vision_taxonomy import (
    COLOR_MOOD_TAGS,
    CURATED_TAXONOMY,
    DYNAMIC_CONCEPT_BANK,
    FALLBACK_DYNAMIC_CATEGORY,
    FALLBACK_DYNAMIC_GROUP,
    TAXONOMY_VERSION,
)

# Hard cap on decoded pixels to stop decompression bombs before full allocation
MAX_IMAGE_PIXELS = 30_000_000
Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("scphoto_ai")

PREVIEW_ROOT = os.path.realpath(os.environ.get("PREVIEW_ROOT", "/srv/scphoto/media/preview"))
SUBMISSIONS_ROOT = os.path.realpath(os.environ.get("SUBMISSIONS_ROOT", "/srv/scphoto/media/quarantine/submissions"))
MODEL_NAME = os.environ.get("FACE_MODEL_NAME", "buffalo_l")
VISION_MODEL_NAME = os.environ.get("VISION_MODEL_NAME", "google/siglip-base-patch16-256-multilingual")
NSFW_MODEL_NAME = os.environ.get("NSFW_MODEL_NAME", "Falconsai/nsfw_image_detection")
MAX_UPLOAD_BYTES = 15 * 1024 * 1024  # 15 MiB cap for selfie uploads
MIN_DET_SCORE = float(os.environ.get("FACE_MIN_DET_SCORE", "0.52"))
APP_ENV = os.environ.get("APP_ENV", "production").strip().lower()
AI_INTERNAL_TOKEN = os.environ.get("AI_INTERNAL_TOKEN", "").strip()


def _has_valid_internal_token(x_internal_ai_token: Optional[str]) -> bool:
    if not AI_INTERNAL_TOKEN:
        return APP_ENV in ("development", "dev", "test")
    if not x_internal_ai_token:
        return False
    return hmac.compare_digest(x_internal_ai_token.encode("utf-8"), AI_INTERNAL_TOKEN.encode("utf-8"))


def _verify_internal_token(x_internal_ai_token: Optional[str] = Header(default=None, alias="X-Internal-AI-Token")) -> None:
    if not AI_INTERNAL_TOKEN:
        # Fail-closed in production/staging so missing config NEVER disables internal AI auth silently
        if APP_ENV in ("development", "dev", "test"):
            return
        raise HTTPException(status_code=503, detail="AI_INTERNAL_TOKEN is not configured")
    if not x_internal_ai_token or not hmac.compare_digest(x_internal_ai_token.encode("utf-8"), AI_INTERNAL_TOKEN.encode("utf-8")):
        raise HTTPException(status_code=403, detail="Forbidden")

app = FastAPI(title="SC Photo AI Face & Vision Service", docs_url=None, redoc_url=None, openapi_url=None)

# --- InsightFace state ---
_analyzer: Optional[FaceAnalysis] = None
_active_provider: str = "initializing"
_model_lock = threading.Lock()

# --- Multilingual SigLIP Vision Semantic AI state ---
_vision_model = None
_vision_processor = None
_vision_device: str = "initializing"
_vision_ready: bool = False
_vision_error: str = ""
_vision_dim: int = 768
_vision_lock = threading.Lock()
_vision_proto_matrix: Optional[np.ndarray] = None  # shape (N_curated, 768), L2-normalized
_dynamic_proto_matrix: Optional[np.ndarray] = None  # shape (N_dynamic, 768), L2-normalized
_color_proto_matrix: Optional[np.ndarray] = None  # shape (N_color, 768), L2-normalized
_slug_concept_matrix: Optional[np.ndarray] = None  # shape (N_concepts, 768), L2-normalized
_safety_prompt_matrix: Optional[np.ndarray] = None  # shape (N_safety, 768), L2-normalized
_image_io_pool = ThreadPoolExecutor(max_workers=8, thread_name_prefix="vision-io")

# --- Dedicated Local ViT NSFW Classifier state (Falconsai/nsfw_image_detection) ---
_nsfw_model = None
_nsfw_processor = None
_nsfw_ready: bool = False
_nsfw_error: str = ""
_nsfw_lock = threading.Lock()

# Bilingual zero-shot safety prompts (corroborating layer alongside dedicated ViT NSFW model)
SAFETY_PROMPTS: List[Tuple[str, str, str]] = [
    ("nsfw", "ภาพโป๊เปลือย / เนื้อหาทางเพศ", "explicit nudity pornography naked genitals sexual content ภาพโป๊เปลือยอนาจาร"),
    ("nsfw", "เนื้อหาลามกอนาจาร", "explicit adult nsfw naked body erotic photo ภาพเปลือยลามก"),
    ("warning", "การแต่งกายล่อแหลม / ควรตรวจสอบ", "revealing lingerie underwear swimsuit provocative sensual pose ชุดชั้นในล่อแหลม"),
    ("warning", "ความรุนแรง / เลือด / อาวุธ", "graphic violence gore blood injury weapon fight ความรุนแรงเลือดอาวุธ"),
    ("safe", "safe_school", "normal school students event sports ceremony portrait group photo กิจกรรมโรงเรียนปกติ"),
    ("safe", "safe_general", "normal everyday landscape scenery building food camera photo ภาพถ่ายทั่วไปปกติ"),
]

# Curated English-only school/event/album slug concepts for Multilingual SigLIP semantic matching
SLUG_CONCEPTS: List[Tuple[str, str]] = [
    ("sports-day", "school sports day competition กีฬาสี การแข่งขันกีฬาภายใน"),
    ("parade", "school parade march banners flags ขบวนพาเหรด เดินขบวน"),
    ("cheerleader", "cheerleader cheering performance เชียร์ลีดเดอร์ ลีดเดอร์"),
    ("cheering-stand", "cheering stand crowd students สแตนด์เชียร์ กองเชียร์"),
    ("opening-ceremony", "formal opening ceremony assembly พิธีเปิด งานเปิด"),
    ("closing-ceremony", "closing ceremony finale พิธีปิด"),
    ("award-ceremony", "award trophy medal certificate ceremony มอบรางวัล เกียรติบัตร ถ้วยรางวัล"),
    ("royal-tribute", "Thai royal tribute respect ceremony เทิดพระเกียรติ ถวายพระพร วันเฉลิม"),
    ("wai-kru", "Thai teacher appreciation wai kru ceremony วันไหว้ครู พิธีไหว้ครู"),
    ("graduation", "high school graduation farewell ceremony ปัจฉิมนิเทศ วันปัจฉิม จบการศึกษา"),
    ("orientation", "new student orientation welcome day ปฐมนิเทศ รับน้อง ต้อนรับนักเรียนใหม่"),
    ("mothers-day", "Thai mothers day ceremony วันแม่แห่งชาติ วันแม่"),
    ("fathers-day", "Thai fathers day ceremony วันพ่อแห่งชาติ วันพ่อ"),
    ("teachers-day", "teachers day event วันครู"),
    ("science-day", "science week fair exhibition วันวิทยาศาสตร์ สัปดาห์วิทยาศาสตร์"),
    ("thai-language-day", "Thai language cultural day วันภาษาไทย"),
    ("sunthorn-phu-day", "Sunthorn Phu poetry costume day วันสุนทรภู่"),
    ("christmas", "Christmas celebration Santa party วันคริสต์มาส คริสต์มาส"),
    ("new-year", "New Year celebration party วันปีใหม่ งานปีใหม่"),
    ("loy-krathong", "Loy Krathong festival Thai dress วันลอยกระทง ลอยกระทง"),
    ("songkran", "Songkran Thai new year water festival วันสงกรานต์ รดน้ำดำหัว"),
    ("valentine", "Valentine day roses love event วันวาเลนไทน์"),
    ("halloween", "Halloween costume party วันฮาโลวีน"),
    ("childrens-day", "childrens day school event วันเด็กแห่งชาติ"),
    ("music-concert", "school band music concert stage วงดนตรี คอนเสิร์ต การแสดงดนตรี"),
    ("stage-show", "stage performance dance show การแสดงบนเวที เวทีการแสดง"),
    ("thai-dance", "Thai traditional dance performance รำไทย นาฏศิลป์"),
    ("football", "football soccer match field ฟุตบอล ฟุตซอล"),
    ("basketball", "basketball game court บาสเกตบอล"),
    ("volleyball", "volleyball match game วอลเลย์บอล"),
    ("athletics", "track field running race athletics กรีฑา วิ่งแข่ง วิ่งผลัด"),
    ("traditional-games", "fun traditional games tug of war กีฬาพื้นบ้าน ชักเย่อ กีฬาฮาเฮ"),
    ("esports", "esports gaming tournament อีสปอร์ต แข่งเกม"),
    ("student-council", "student council committee activity สภานักเรียน คณะกรรมการสภา"),
    ("election", "student council election voting เลือกตั้งสภานักเรียน เลือกตั้งประธาน"),
    ("volunteer", "volunteer community service charity จิตอาสา บำเพ็ญประโยชน์"),
    ("camp", "student camp outdoor activity ค่ายกิจกรรม เข้าค่าย"),
    ("scout-camp", "boy girl scout camp ลูกเสือ เนตรนารี ยุวกาชาด"),
    ("ethics-camp", "morality dharma meditation camp ค่ายคุณธรรม อบรมคุณธรรม"),
    ("merit-making", "Buddhist merit making ceremony ทำบุญตักบาตร พิธีสงฆ์ วันพระ"),
    ("exhibition", "academic art exhibition showcase นิทรรศการ เปิดบ้านวิชาการ Open House"),
    ("open-house", "school open house academic fair เปิดบ้านโรงเรียน Open House"),
    ("workshop", "training seminar workshop lecture อบรม สัมมนา เวิร์กชอป บรรยาย"),
    ("field-trip", "student field trip excursion ทัศนศึกษา ดูงานนอกสถานที่"),
    ("festival-booth", "school festival food market booth ซุ้มกิจกรรม ตลาดนัด ออกบูธ"),
    ("contest", "academic singing talent competition การประกวด การแข่งขัน รอบชิงชนะเลิศ"),
    ("classroom", "classroom learning group study ห้องเรียน การเรียนการสอน"),
    ("morning-assembly", "morning flag assembly หน้าเสาธง กิจกรรมหน้าเสาธง"),
    ("meeting", "conference meeting assembly ประชุมผู้ปกครอง ประชุมนักเรียน"),
    ("highlights", "best moments highlights collection ภาพไฮไลต์ ภาพประทับใจ รวมภาพ"),
    ("behind-the-scenes", "behind the scenes staff preparation เบื้องหลัง การเตรียมงาน ทีมงาน"),
    ("portrait", "student portrait candid photo ภาพบุคคล พอร์ตเทรต"),
    ("group-photo", "class group photo friends ถ่ายรูปหมู่ ถ่ายรูปกลุ่มเพื่อน"),
    ("activity", "general school student activity กิจกรรมโรงเรียน กิจกรรมนักเรียน"),
]


def _encode_text_prompts_batched(model, processor, device: str, prompts: List[str], batch_size: int = 64) -> np.ndarray:
    """Encodes text prompts in VRAM-safe chunks and returns L2-normalized float32 matrix (N, D)."""
    import torch

    chunks: List[np.ndarray] = []
    with torch.no_grad():
        for start in range(0, len(prompts), batch_size):
            batch = prompts[start : start + batch_size]
            inputs = processor(text=batch, padding="max_length", truncation=True, return_tensors="pt")
            inputs = {k: v.to(device) for k, v in inputs.items()}
            feats = model.get_text_features(**inputs)
            feats = feats / feats.norm(p=2, dim=-1, keepdim=True).clamp(min=1e-8)
            chunks.append(feats.float().cpu().numpy().astype(np.float32))
    return np.concatenate(chunks, axis=0) if chunks else np.zeros((0, 768), dtype=np.float32)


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


def _load_nsfw_model() -> None:
    """Loads dedicated lightweight ViT NSFW image detector on GPU (fp16) or CPU fallback."""
    global _nsfw_model, _nsfw_processor, _nsfw_ready, _nsfw_error
    try:
        import torch
        from transformers import AutoImageProcessor, AutoModelForImageClassification

        use_cuda = torch.cuda.is_available()
        device = "cuda" if use_cuda else "cpu"
        dtype = torch.float16 if use_cuda else torch.float32

        logger.info("Loading Local NSFW Classifier '%s' on %s (%s)...", NSFW_MODEL_NAME, device, dtype)
        processor = AutoImageProcessor.from_pretrained(NSFW_MODEL_NAME)
        model = AutoModelForImageClassification.from_pretrained(NSFW_MODEL_NAME, torch_dtype=dtype, use_safetensors=True)
        model.to(device)
        model.eval()

        with _nsfw_lock:
            _nsfw_processor = processor
            _nsfw_model = model
            _nsfw_ready = True
            _nsfw_error = ""
        logger.info("Local NSFW Classifier ready: model=%s device=%s", NSFW_MODEL_NAME, device)
    except Exception as exc:
        logger.warning("Local NSFW Classifier unavailable (will rely on SigLIP safety layer): %s", exc)
        with _nsfw_lock:
            _nsfw_ready = False
            _nsfw_error = str(exc)


def _load_vision_model() -> None:
    """Loads Multilingual SigLIP in fp16 on GPU (or fp32 on CPU fallback) and pre-encodes 300+ fine-grained taxonomy & open-vocabulary prompts."""
    global _vision_model, _vision_processor, _vision_device, _vision_ready, _vision_error, _vision_dim
    global _vision_proto_matrix, _dynamic_proto_matrix, _color_proto_matrix, _slug_concept_matrix, _safety_prompt_matrix
    try:
        import torch
        from transformers import AutoModel, AutoProcessor

        use_cuda = torch.cuda.is_available()
        device = "cuda" if use_cuda else "cpu"
        dtype = torch.float16 if use_cuda else torch.float32

        logger.info("Loading Multilingual Vision AI '%s' on %s (%s)...", VISION_MODEL_NAME, device, dtype)
        processor = AutoProcessor.from_pretrained(VISION_MODEL_NAME)
        model = AutoModel.from_pretrained(VISION_MODEL_NAME, torch_dtype=dtype, use_safetensors=True)
        model.to(device)
        model.eval()

        # Pre-encode all 315+ fine-grained curated + dynamic open-vocabulary + color + slug + safety prompts in VRAM-safe chunks
        curated_prompts = [item[3] for item in CURATED_TAXONOMY]
        dynamic_prompts = [item[2] for item in DYNAMIC_CONCEPT_BANK]
        color_prompts = [item[2] for item in COLOR_MOOD_TAGS]
        slug_prompts = [item[1] for item in SLUG_CONCEPTS]
        safety_prompts = [item[2] for item in SAFETY_PROMPTS]

        proto_np = _encode_text_prompts_batched(model, processor, device, curated_prompts, batch_size=64)
        dyn_np = _encode_text_prompts_batched(model, processor, device, dynamic_prompts, batch_size=64)
        color_np = _encode_text_prompts_batched(model, processor, device, color_prompts, batch_size=32)
        slug_np = _encode_text_prompts_batched(model, processor, device, slug_prompts, batch_size=64)
        safety_np = _encode_text_prompts_batched(model, processor, device, safety_prompts, batch_size=32)

        if use_cuda:
            torch.cuda.empty_cache()

        with _vision_lock:
            _vision_processor = processor
            _vision_model = model
            _vision_device = f"CUDA ({torch.cuda.get_device_name(0)})" if use_cuda else "CPU"
            _vision_dim = int(proto_np.shape[1])
            _vision_proto_matrix = proto_np
            _dynamic_proto_matrix = dyn_np
            _color_proto_matrix = color_np
            _slug_concept_matrix = slug_np
            _safety_prompt_matrix = safety_np
            _vision_ready = True
            _vision_error = ""

        logger.info(
            "Multilingual Vision AI ready: model=%s device=%s dim=%d version=%s curated=%d dynamic=%d color=%d",
            VISION_MODEL_NAME,
            _vision_device,
            _vision_dim,
            TAXONOMY_VERSION,
            len(CURATED_TAXONOMY),
            len(DYNAMIC_CONCEPT_BANK),
            len(COLOR_MOOD_TAGS),
        )
        # Load dedicated NSFW ViT model right after SigLIP so VRAM allocation is sequential and stable
        _load_nsfw_model()
    except Exception as exc:
        logger.exception("Failed to load Multilingual Vision AI: %s", exc)
        with _vision_lock:
            _vision_ready = False
            _vision_device = "error"
            _vision_error = str(exc)


@app.on_event("startup")
def _startup_preload() -> None:
    try:
        get_analyzer()
    except Exception as exc:
        logger.exception("Failed to preload InsightFace model on startup: %s", exc)
    # Load Vision AI asynchronously so InsightFace /health is immediately responsive
    threading.Thread(target=_load_vision_model, daemon=True, name="vision-loader").start()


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


class AngleEmbeddingOut(BaseModel):
    angle: str
    faces_found: int
    det_score: float
    embedding: List[float]


class ExtractUploadMultiResponse(BaseModel):
    angles_count: int
    best_det_score: float
    intra_consistency_min: float
    fused_embedding: List[float]
    angles: List[AngleEmbeddingOut]


class VisionTagOut(BaseModel):
    tag: str
    category: str
    score: float


class VisionAnalyzePathResponse(BaseModel):
    primary_category: str
    category_group: str = ""
    is_auto_discovered: bool = False
    primary_confidence: float = 0.0
    taxonomy_version: str = TAXONOMY_VERSION
    tags: List[VisionTagOut]
    scene_summary: str
    dominant_tone: str
    embedding: List[float]


class VisionAnalyzeBatchItem(BaseModel):
    photo_id: str
    rel_path: str


class VisionAnalyzeBatchRequest(BaseModel):
    items: List[VisionAnalyzeBatchItem]


class VisionEmbedTextRequest(BaseModel):
    query: str


class VisionEmbedTextResponse(BaseModel):
    embedding: List[float]
    model: str


class VisionSuggestSlugRequest(BaseModel):
    title: str
    kind: str = "event"


class VisionSuggestSlugResponse(BaseModel):
    concepts: List[str]
    model: str


class ModerateSubmissionResponse(BaseModel):
    width: int
    height: int
    nsfw_status: str
    nsfw_score: float
    nsfw_labels: List[str]
    primary_category: str
    tags: List[VisionTagOut]
    scene_summary: str
    thumb_b64: str = ""
    nsfw_model_used: str = ""


def _normalize_embedding(vec: np.ndarray) -> List[float]:
    arr = np.asarray(vec, dtype=np.float32)
    norm = float(np.linalg.norm(arr))
    if norm > 1e-8:
        arr = arr / norm
    return arr.tolist()


def _decode_image_bytes(raw: bytes) -> np.ndarray:
    try:
        with Image.open(io.BytesIO(raw)) as img:
            if img.width * img.height > MAX_IMAGE_PIXELS:
                raise HTTPException(status_code=413, detail="Image dimensions exceed safe limit")
            img = ImageOps.exif_transpose(img).convert("RGB")
            max_side = max(img.width, img.height)
            if max_side > 1600:
                scale = 1600.0 / float(max_side)
                img = img.resize((max(1, int(img.width * scale)), max(1, int(img.height * scale))), Image.Resampling.LANCZOS)
            rgb = np.array(img)
            return cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    except HTTPException:
        raise
    except Image.DecompressionBombError:
        raise HTTPException(status_code=413, detail="Image dimensions exceed safe limit")
    except (UnidentifiedImageError, OSError, ValueError):
        buf = np.frombuffer(raw, dtype=np.uint8)
        bgr = cv2.imdecode(buf, cv2.IMREAD_COLOR)
        if bgr is None:
            raise HTTPException(status_code=400, detail="Unsupported or corrupted image file")
        h, w = bgr.shape[:2]
        if h * w > MAX_IMAGE_PIXELS:
            raise HTTPException(status_code=413, detail="Image dimensions exceed safe limit")
        max_side = max(w, h)
        if max_side > 1600:
            scale = 1600.0 / float(max_side)
            bgr = cv2.resize(bgr, (max(1, int(w * scale)), max(1, int(h * scale))), interpolation=cv2.INTER_AREA)
        return bgr


def _compute_dominant_tone(pil_img: Image.Image) -> str:
    small = pil_img.resize((64, 64), Image.Resampling.BILINEAR)
    arr = np.asarray(small, dtype=np.float32) / 255.0
    brightness = float(arr.mean())
    r_mean, g_mean, b_mean = float(arr[:, :, 0].mean()), float(arr[:, :, 1].mean()), float(arr[:, :, 2].mean())
    if brightness < 0.28:
        return "โทนมืด / แสงเวทีหรือกลางคืน"
    if brightness > 0.68:
        return "โทนสว่างสดใส / กลางแจ้ง"
    if b_mean > r_mean + 0.06:
        return "โทนเย็น / ฟ้า-น้ำเงิน"
    if r_mean > b_mean + 0.07:
        return "โทนอุ่น / แสงธรรมชาติ"
    return "โทนสมดุลธรรมชาติ"


def _resolve_preview_path(rel_path: str) -> str:
    rel = (rel_path or "").strip().lstrip("/\\")
    if not rel or ".." in rel:
        raise HTTPException(status_code=400, detail="Invalid relative path")
    full_path = os.path.realpath(os.path.join(PREVIEW_ROOT, rel))
    if not full_path.startswith(PREVIEW_ROOT + os.sep):
        raise HTTPException(status_code=403, detail="Path outside preview root")
    if not os.path.isfile(full_path):
        raise HTTPException(status_code=404, detail="Preview file not found")
    return full_path


def _resolve_submission_path(rel_path: str) -> str:
    rel = (rel_path or "").strip().lstrip("/\\")
    if not rel or ".." in rel or "/" in rel or "\\" in rel:
        raise HTTPException(status_code=400, detail="Invalid submission path")
    full_path = os.path.realpath(os.path.join(SUBMISSIONS_ROOT, rel))
    if not full_path.startswith(SUBMISSIONS_ROOT + os.sep):
        raise HTTPException(status_code=403, detail="Path outside submissions root")
    if not os.path.isfile(full_path):
        raise HTTPException(status_code=404, detail="Submission file not found")
    return full_path


@app.get("/health")
def health(x_internal_ai_token: Optional[str] = Header(default=None, alias="X-Internal-AI-Token")):
    ready = _analyzer is not None
    # Unauthenticated liveness probe (for Docker HEALTHCHECK) returns ONLY minimal status/ready
    # without exposing internal model names, GPU devices, or provider inventory.
    base = {
        "status": "ok" if ready else "loading",
        "ready": ready,
    }
    if _has_valid_internal_token(x_internal_ai_token):
        base.update({
            "provider": _active_provider,
            "model": MODEL_NAME,
            "vision_ready": _vision_ready,
            "vision_model": VISION_MODEL_NAME,
            "vision_device": _vision_device,
            "nsfw_ready": _nsfw_ready,
            "nsfw_model": NSFW_MODEL_NAME,
        })
    return base


@app.get("/vision/health", dependencies=[Depends(_verify_internal_token)])
def vision_health():
    return {
        "status": "ok" if _vision_ready else ("error" if _vision_error else "loading"),
        "ready": _vision_ready,
        "device": _vision_device,
        "model": VISION_MODEL_NAME,
        "embedding_dim": _vision_dim,
        "taxonomy_version": TAXONOMY_VERSION,
        "taxonomy_size": len(CURATED_TAXONOMY) + len(DYNAMIC_CONCEPT_BANK),
        "curated_count": len(CURATED_TAXONOMY),
        "dynamic_count": len(DYNAMIC_CONCEPT_BANK),
        "error": "Vision AI initialization failed" if _vision_error else "",
    }


@app.get("/vision/taxonomy", dependencies=[Depends(_verify_internal_token)])
def vision_taxonomy():
    categories = []
    for tag, cat, grp, _ in CURATED_TAXONOMY:
        categories.append({"category": cat, "group": grp, "tag": tag, "is_auto_discovered": False})
    for tag, cat, _ in DYNAMIC_CONCEPT_BANK:
        categories.append({"category": cat, "group": FALLBACK_DYNAMIC_GROUP, "tag": tag, "is_auto_discovered": True})
    return {
        "taxonomy_version": TAXONOMY_VERSION,
        "categories": categories,
        "curated_count": len(CURATED_TAXONOMY),
        "dynamic_count": len(DYNAMIC_CONCEPT_BANK),
        "total_tags": len(CURATED_TAXONOMY) + len(DYNAMIC_CONCEPT_BANK) + len(COLOR_MOOD_TAGS),
    }


def _get_calib_params() -> Tuple[float, float, bool]:
    try:
        scale = float(_vision_model.logit_scale.exp().float().item())
        bias = float(_vision_model.logit_bias.float().item())
        return scale, bias, True
    except Exception:
        return 1.0, 0.0, False


def _sims_to_probs(sims: np.ndarray, scale: float, bias: float, has_calib: bool) -> np.ndarray:
    if has_calib:
        logits = sims * scale + bias
        return 1.0 / (1.0 + np.exp(-np.clip(logits, -20.0, 20.0)))
    shifted = (sims - float(sims.max())) * 18.0
    exps = np.exp(shifted)
    return exps / np.maximum(exps.sum(), 1e-8)


def _score_to_conf(prob: float, sim: float) -> float:
    return round(max(min(prob, 0.99), min(max((sim + 0.05) * 2.6, 0.10), 0.96)), 4)


def _classify_from_sims(
    curated_sims: np.ndarray,
    dyn_sims: np.ndarray,
    color_sims: np.ndarray,
    scale: float,
    bias: float,
    has_calib: bool,
) -> Dict:
    """
    Fine-grained classification across 195 curated school categories + 120 dynamic open-vocabulary concepts.
    Prevents unrelated images from being forced into wrong categories by promoting a specific dynamic
    concept or isolating truly low-confidence scenes into an auto-discovered bucket.
    """
    cur_probs = _sims_to_probs(curated_sims, scale, bias, has_calib)
    dyn_probs = _sims_to_probs(dyn_sims, scale, bias, has_calib) if len(dyn_sims) > 0 else np.zeros((0,), dtype=np.float32)
    col_probs = _sims_to_probs(color_sims, scale, bias, has_calib) if len(color_sims) > 0 else np.zeros((0,), dtype=np.float32)

    cur_order = np.argsort(-curated_sims)
    dyn_order = np.argsort(-dyn_sims) if len(dyn_sims) > 0 else np.array([], dtype=np.int64)
    col_order = np.argsort(-color_sims) if len(color_sims) > 0 else np.array([], dtype=np.int64)

    best_cur_idx = int(cur_order[0])
    best_cur_sim = float(curated_sims[best_cur_idx])
    best_cur_prob = float(cur_probs[best_cur_idx])

    best_dyn_idx = int(dyn_order[0]) if len(dyn_order) > 0 else -1
    best_dyn_sim = float(dyn_sims[best_dyn_idx]) if best_dyn_idx >= 0 else -1.0
    best_dyn_prob = float(dyn_probs[best_dyn_idx]) if best_dyn_idx >= 0 else 0.0

    # Dynamic Open-Vocabulary Auto-Category Decision
    is_auto_discovered = False
    if max(best_cur_sim, best_dyn_sim) < 0.052:
        # Very weak match across all 315+ concepts -> isolate cleanly instead of misclassifying
        primary_category = FALLBACK_DYNAMIC_CATEGORY
        category_group = FALLBACK_DYNAMIC_GROUP
        primary_conf = _score_to_conf(max(best_cur_prob, best_dyn_prob), max(best_cur_sim, best_dyn_sim))
        is_auto_discovered = True
    elif best_dyn_idx >= 0 and (
        best_dyn_sim >= best_cur_sim + 0.010
        or (best_cur_sim < 0.082 and best_dyn_sim > best_cur_sim)
    ):
        # Dynamic concept clearly matches this photo better than any curated school category
        _, dyn_cat, _ = DYNAMIC_CONCEPT_BANK[best_dyn_idx]
        primary_category = dyn_cat
        category_group = FALLBACK_DYNAMIC_GROUP
        primary_conf = _score_to_conf(best_dyn_prob, best_dyn_sim)
        is_auto_discovered = True
    else:
        _, cur_cat, cur_grp, _ = CURATED_TAXONOMY[best_cur_idx]
        primary_category = cur_cat
        category_group = cur_grp
        primary_conf = _score_to_conf(best_cur_prob, best_cur_sim)
        is_auto_discovered = False

    # Build top 7 rich tags by merging top curated + top dynamic candidates + top color/tone tag
    candidates = []
    for idx_val in cur_order[:8]:
        i = int(idx_val)
        tag_label, cat_label, _, _ = CURATED_TAXONOMY[i]
        candidates.append((float(curated_sims[i]), float(cur_probs[i]), tag_label, cat_label))
    for idx_val in dyn_order[:5]:
        i = int(idx_val)
        tag_label, cat_label, _ = DYNAMIC_CONCEPT_BANK[i]
        candidates.append((float(dyn_sims[i]), float(dyn_probs[i]), tag_label, cat_label))
    candidates.sort(key=lambda x: x[0], reverse=True)

    top_tags = []
    seen_tags = set()
    top_sim = candidates[0][0] if candidates else 0.0
    for sim, prob, tag_label, cat_label in candidates:
        if tag_label in seen_tags:
            continue
        if len(top_tags) >= 6:
            break
        if len(top_tags) < 3 or (sim >= max(0.085, top_sim * 0.78)) or prob >= 0.08:
            seen_tags.add(tag_label)
            top_tags.append({
                "tag": tag_label,
                "category": cat_label,
                "score": _score_to_conf(prob, sim),
            })

    # Append 1 strong color/mood helper tag for color-based search (never changes primary_category)
    if len(col_order) > 0:
        ci = int(col_order[0])
        csim = float(color_sims[ci])
        cprob = float(col_probs[ci])
        if csim >= 0.075 or cprob >= 0.06:
            ctag, ccat, _ = COLOR_MOOD_TAGS[ci]
            if ctag not in seen_tags:
                top_tags.append({
                    "tag": ctag,
                    "category": ccat,
                    "score": _score_to_conf(cprob, csim),
                })

    summary_tags = [t["tag"] for t in top_tags[:4]]
    scene_summary = f"{primary_category} • {', '.join(summary_tags)}" if summary_tags else primary_category
    tags_text = " ".join([primary_category, category_group] + [t["tag"] for t in top_tags])

    return {
        "primary_category": primary_category,
        "category_group": category_group,
        "is_auto_discovered": is_auto_discovered,
        "primary_confidence": primary_conf,
        "taxonomy_version": TAXONOMY_VERSION,
        "tags": top_tags,
        "tags_text": tags_text,
        "scene_summary": scene_summary,
    }


@app.post("/vision/analyze-path", response_model=VisionAnalyzePathResponse, dependencies=[Depends(_verify_internal_token)])
def vision_analyze_path(req: ExtractPathRequest):
    if not _vision_ready or _vision_model is None or _vision_processor is None or _vision_proto_matrix is None:
        raise HTTPException(status_code=503, detail="Vision AI model is still initializing")

    full_path = _resolve_preview_path(req.rel_path)
    try:
        with Image.open(full_path) as img:
            pil_img = ImageOps.exif_transpose(img).convert("RGB")
            tone = _compute_dominant_tone(pil_img)
    except Exception as exc:
        logger.warning("Failed to read preview image for vision analysis: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to read preview image")

    import torch

    with _vision_lock:
        device = next(_vision_model.parameters()).device
        dtype = next(_vision_model.parameters()).dtype
        inputs = _vision_processor(images=pil_img, return_tensors="pt")
        inputs = {k: (v.to(device=device, dtype=dtype) if v.is_floating_point() else v.to(device)) for k, v in inputs.items()}
        with torch.no_grad():
            img_feats = _vision_model.get_image_features(**inputs)
            img_feats = img_feats / img_feats.norm(p=2, dim=-1, keepdim=True).clamp(min=1e-8)
            emb_np = img_feats.float().cpu().numpy()[0].astype(np.float32)

        scale, bias, has_calib = _get_calib_params()
        cur_sims = _vision_proto_matrix @ emb_np
        dyn_sims = _dynamic_proto_matrix @ emb_np if _dynamic_proto_matrix is not None else np.zeros((0,), dtype=np.float32)
        col_sims = _color_proto_matrix @ emb_np if _color_proto_matrix is not None else np.zeros((0,), dtype=np.float32)

    cls = _classify_from_sims(cur_sims, dyn_sims, col_sims, scale, bias, has_calib)
    return VisionAnalyzePathResponse(
        primary_category=cls["primary_category"],
        category_group=cls["category_group"],
        is_auto_discovered=cls["is_auto_discovered"],
        primary_confidence=cls["primary_confidence"],
        taxonomy_version=TAXONOMY_VERSION,
        tags=[VisionTagOut(**t) for t in cls["tags"]],
        scene_summary=cls["scene_summary"],
        dominant_tone=tone,
        embedding=_normalize_embedding(emb_np),
    )


def _load_preview_for_batch(item: VisionAnalyzeBatchItem):
    try:
        full_path = _resolve_preview_path(item.rel_path)
        with Image.open(full_path) as img:
            pil_img = ImageOps.exif_transpose(img).convert("RGB")
            tone = _compute_dominant_tone(pil_img)
            # Resize gently to max 512px before processor to cut CPU preprocessing time dramatically
            pil_img.thumbnail((512, 512), Image.Resampling.BILINEAR)
            return item.photo_id, pil_img, tone, None
    except Exception as exc:
        return item.photo_id, None, "", str(exc)


@app.post("/vision/analyze-batch", dependencies=[Depends(_verify_internal_token)])
def vision_analyze_batch(req: VisionAnalyzeBatchRequest):
    """High-throughput GPU FP16 batched SigLIP image analyzer (up to 32 photos per request, micro-batched at 16 to stay safely inside RTX A2000 6GB VRAM)."""
    if not _vision_ready or _vision_model is None or _vision_processor is None or _vision_proto_matrix is None:
        raise HTTPException(status_code=503, detail="Vision AI model is still initializing")
    if not req.items:
        return {"results": [], "errors": [], "taxonomy_version": TAXONOMY_VERSION}
    if len(req.items) > 32:
        raise HTTPException(status_code=400, detail="Maximum 32 items per analyze-batch request")

    loaded = list(_image_io_pool.map(_load_preview_for_batch, req.items))
    valid_items = []
    errors = []
    for photo_id, pil_img, tone, err_msg in loaded:
        if pil_img is None:
            errors.append({"photo_id": photo_id, "error": err_msg or "failed to decode"})
        else:
            valid_items.append((photo_id, pil_img, tone))

    if not valid_items:
        return {"results": [], "errors": errors, "taxonomy_version": TAXONOMY_VERSION}

    import torch

    all_embs = []
    micro_bs = 16
    with _vision_lock:
        device = next(_vision_model.parameters()).device
        dtype = next(_vision_model.parameters()).dtype
        scale, bias, has_calib = _get_calib_params()
        cur_proto = _vision_proto_matrix
        dyn_proto = _dynamic_proto_matrix
        col_proto = _color_proto_matrix

        for start in range(0, len(valid_items), micro_bs):
            chunk_imgs = [x[1] for x in valid_items[start : start + micro_bs]]
            inputs = _vision_processor(images=chunk_imgs, return_tensors="pt")
            inputs = {k: (v.to(device=device, dtype=dtype) if v.is_floating_point() else v.to(device)) for k, v in inputs.items()}
            with torch.no_grad():
                img_feats = _vision_model.get_image_features(**inputs)
                img_feats = img_feats / img_feats.norm(p=2, dim=-1, keepdim=True).clamp(min=1e-8)
                all_embs.append(img_feats.float().cpu().numpy().astype(np.float32))

    emb_matrix = np.concatenate(all_embs, axis=0)  # (N, 768)
    cur_sims_mat = emb_matrix @ cur_proto.T
    dyn_sims_mat = emb_matrix @ dyn_proto.T if dyn_proto is not None else np.zeros((len(valid_items), 0), dtype=np.float32)
    col_sims_mat = emb_matrix @ col_proto.T if col_proto is not None else np.zeros((len(valid_items), 0), dtype=np.float32)

    results = []
    for idx, (photo_id, _, tone) in enumerate(valid_items):
        cls = _classify_from_sims(cur_sims_mat[idx], dyn_sims_mat[idx], col_sims_mat[idx], scale, bias, has_calib)
        cls["photo_id"] = photo_id
        cls["dominant_tone"] = tone
        cls["embedding"] = _normalize_embedding(emb_matrix[idx])
        cls["tags_text"] = (cls["tags_text"] + " " + tone).strip()
        results.append(cls)

    return {"results": results, "errors": errors, "taxonomy_version": TAXONOMY_VERSION}


class VisionClassifyBatchItem(BaseModel):
    photo_id: str
    embedding: List[float]


class VisionClassifyBatchRequest(BaseModel):
    items: List[VisionClassifyBatchItem]


@app.post("/vision/classify-batch", dependencies=[Depends(_verify_internal_token)])
def vision_classify_batch(req: VisionClassifyBatchRequest):
    """Vectorized BLAS batch re-classifier: classifies up to 500 pre-computed embeddings in milliseconds."""
    if not _vision_ready or _vision_model is None or _vision_proto_matrix is None:
        raise HTTPException(status_code=503, detail="Vision AI model is still initializing")
    if not req.items:
        return {"results": [], "taxonomy_version": TAXONOMY_VERSION}

    with _vision_lock:
        cur_proto = _vision_proto_matrix
        dyn_proto = _dynamic_proto_matrix
        col_proto = _color_proto_matrix
        scale, bias, has_calib = _get_calib_params()

    dim = cur_proto.shape[1]
    valid_ids = []
    valid_vecs = []
    for item in req.items:
        if len(item.embedding) != dim:
            continue
        valid_ids.append(item.photo_id)
        valid_vecs.append(item.embedding)

    if not valid_vecs:
        return {"results": [], "taxonomy_version": TAXONOMY_VERSION}

    emb_mat = np.asarray(valid_vecs, dtype=np.float32)
    norms = np.linalg.norm(emb_mat, axis=1, keepdims=True)
    emb_mat = emb_mat / np.maximum(norms, 1e-8)

    cur_sims_mat = emb_mat @ cur_proto.T
    dyn_sims_mat = emb_mat @ dyn_proto.T if dyn_proto is not None else np.zeros((len(valid_ids), 0), dtype=np.float32)
    col_sims_mat = emb_mat @ col_proto.T if col_proto is not None else np.zeros((len(valid_ids), 0), dtype=np.float32)

    results = []
    for idx, pid in enumerate(valid_ids):
        cls = _classify_from_sims(cur_sims_mat[idx], dyn_sims_mat[idx], col_sims_mat[idx], scale, bias, has_calib)
        cls["photo_id"] = pid
        results.append(cls)

    return {"results": results, "taxonomy_version": TAXONOMY_VERSION}


@app.post("/vision/embed-text", response_model=VisionEmbedTextResponse, dependencies=[Depends(_verify_internal_token)])
def vision_embed_text(req: VisionEmbedTextRequest):
    q = (req.query or "").strip()
    if not q:
        raise HTTPException(status_code=400, detail="Query text is required")
    if len(q) > 256:
        q = q[:256]
    if not _vision_ready or _vision_model is None or _vision_processor is None:
        raise HTTPException(status_code=503, detail="Vision AI model is still initializing")

    import torch

    with _vision_lock:
        device = next(_vision_model.parameters()).device
        inputs = _vision_processor(text=[q], padding="max_length", truncation=True, return_tensors="pt")
        inputs = {k: v.to(device) for k, v in inputs.items()}
        with torch.no_grad():
            text_feats = _vision_model.get_text_features(**inputs)
            text_feats = text_feats / text_feats.norm(p=2, dim=-1, keepdim=True).clamp(min=1e-8)
            emb_np = text_feats.float().cpu().numpy()[0].astype(np.float32)

    return VisionEmbedTextResponse(
        embedding=_normalize_embedding(emb_np),
        model=VISION_MODEL_NAME,
    )


@app.post("/vision/suggest-slug", response_model=VisionSuggestSlugResponse, dependencies=[Depends(_verify_internal_token)])
def vision_suggest_slug(req: VisionSuggestSlugRequest):
    q = re.sub(r"\s+", " ", (req.title or "").strip())
    if not q:
        raise HTTPException(status_code=400, detail="Title is required")
    if len(q) > 200:
        q = q[:200]
    if not _vision_ready or _vision_model is None or _vision_processor is None or _slug_concept_matrix is None:
        raise HTTPException(status_code=503, detail="Vision AI model is still initializing")

    import torch

    with _vision_lock:
        device = next(_vision_model.parameters()).device
        inputs = _vision_processor(text=[q], padding="max_length", truncation=True, return_tensors="pt")
        inputs = {k: v.to(device) for k, v in inputs.items()}
        with torch.no_grad():
            text_feats = _vision_model.get_text_features(**inputs)
            text_feats = text_feats / text_feats.norm(p=2, dim=-1, keepdim=True).clamp(min=1e-8)
            emb_np = text_feats.float().cpu().numpy()[0].astype(np.float32)
        sims = _slug_concept_matrix @ emb_np

    order = np.argsort(-sims)
    top_concepts: List[str] = []
    for idx_val in order[:5]:
        i = int(idx_val)
        if float(sims[i]) >= 0.05 or len(top_concepts) < 3:
            top_concepts.append(SLUG_CONCEPTS[i][0])
    return VisionSuggestSlugResponse(concepts=top_concepts, model=VISION_MODEL_NAME)


def _encode_preview_thumb_b64(pil_img: Image.Image) -> str:
    try:
        thumb = pil_img.copy()
        thumb.thumbnail((560, 560), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        thumb.save(buf, format="JPEG", quality=82, optimize=True)
        return base64.b64encode(buf.getvalue()).decode("ascii")
    except Exception:
        return ""


@app.post("/vision/moderate-submission", response_model=ModerateSubmissionResponse, dependencies=[Depends(_verify_internal_token)])
def vision_moderate_submission(req: ExtractPathRequest):
    full_path = _resolve_submission_path(req.rel_path)
    try:
        with Image.open(full_path) as img:
            if img.width * img.height > MAX_IMAGE_PIXELS:
                raise HTTPException(status_code=413, detail="Image dimensions exceed safe limit")
            pil_img = ImageOps.exif_transpose(img).convert("RGB")
            orig_w, orig_h = pil_img.size
    except HTTPException:
        raise
    except Image.DecompressionBombError:
        raise HTTPException(status_code=413, detail="Image dimensions exceed safe limit")
    except (UnidentifiedImageError, OSError, ValueError):
        # Gracefully mark HEIC or unsupported preview decoding for manual council review
        return ModerateSubmissionResponse(
            width=0,
            height=0,
            nsfw_status="manual_review",
            nsfw_score=0.0,
            nsfw_labels=["ไม่สามารถถอดรหัสตัวอย่างภาพเพื่อสแกนอัตโนมัติได้ (รอตรวจสอบด้วยสายตา)"],
            primary_category="ภาพจากผู้ส่งภายนอก",
            tags=[],
            scene_summary="รอสภาตรวจสอบภาพด้วยสายตา",
            thumb_b64="",
            nsfw_model_used="none",
        )

    thumb_b64 = _encode_preview_thumb_b64(pil_img)
    nsfw_score = 0.0
    nsfw_status = "safe"
    nsfw_labels: List[str] = []
    nsfw_model_used = "siglip-fallback"

    import torch

    # Layer 1: Dedicated local ViT NSFW classifier (Falconsai/nsfw_image_detection)
    vit_nsfw_prob: Optional[float] = None
    if _nsfw_ready and _nsfw_model is not None and _nsfw_processor is not None:
        try:
            with _nsfw_lock:
                device = next(_nsfw_model.parameters()).device
                dtype = next(_nsfw_model.parameters()).dtype
                inputs = _nsfw_processor(images=pil_img, return_tensors="pt")
                inputs = {k: (v.to(device=device, dtype=dtype) if v.is_floating_point() else v.to(device)) for k, v in inputs.items()}
                with torch.no_grad():
                    logits = _nsfw_model(**inputs).logits
                    probs = torch.softmax(logits.float(), dim=-1)[0].cpu().numpy()
                id2label = getattr(_nsfw_model.config, "id2label", {}) or {}
                nsfw_idx = None
                for idx_k, lbl in id2label.items():
                    if str(lbl).strip().lower() == "nsfw":
                        nsfw_idx = int(idx_k)
                        break
                if nsfw_idx is None and len(probs) >= 2:
                    nsfw_idx = 1
                if nsfw_idx is not None and nsfw_idx < len(probs):
                    vit_nsfw_prob = float(probs[nsfw_idx])
                    nsfw_model_used = NSFW_MODEL_NAME
        except Exception as exc:
            logger.warning("Local ViT NSFW inference failed: %s", exc)

    # Layer 2: Multilingual SigLIP taxonomy categorization + corroborating safety check
    primary_category = "ภาพจากผู้ส่งภายนอก"
    top_tags: List[VisionTagOut] = []
    scene_summary = ""
    siglip_risk_score = 0.0
    siglip_flagged_label = ""
    siglip_flagged_level = ""

    if _vision_ready and _vision_model is not None and _vision_processor is not None and _vision_proto_matrix is not None:
        with _vision_lock:
            device = next(_vision_model.parameters()).device
            dtype = next(_vision_model.parameters()).dtype
            inputs = _vision_processor(images=pil_img, return_tensors="pt")
            inputs = {k: (v.to(device=device, dtype=dtype) if v.is_floating_point() else v.to(device)) for k, v in inputs.items()}
            with torch.no_grad():
                img_feats = _vision_model.get_image_features(**inputs)
                img_feats = img_feats / img_feats.norm(p=2, dim=-1, keepdim=True).clamp(min=1e-8)
                emb_np = img_feats.float().cpu().numpy()[0].astype(np.float32)

            scale, bias, has_calib = _get_calib_params()
            cur_sims = _vision_proto_matrix @ emb_np
            dyn_sims = _dynamic_proto_matrix @ emb_np if _dynamic_proto_matrix is not None else np.zeros((0,), dtype=np.float32)
            col_sims = _color_proto_matrix @ emb_np if _color_proto_matrix is not None else np.zeros((0,), dtype=np.float32)
            safety_sims = _safety_prompt_matrix @ emb_np if _safety_prompt_matrix is not None else None

        cls = _classify_from_sims(cur_sims, dyn_sims, col_sims, scale, bias, has_calib)
        primary_category = cls["primary_category"]
        top_tags = [VisionTagOut(**t) for t in cls["tags"][:5]]
        scene_summary = cls["scene_summary"]

        if safety_sims is not None and len(safety_sims) == len(SAFETY_PROMPTS):
            safe_baseline = max(float(safety_sims[4]), float(safety_sims[5]))
            for idx_s in range(4):
                lvl, th_label, _ = SAFETY_PROMPTS[idx_s]
                margin = float(safety_sims[idx_s]) - safe_baseline
                if margin > 0.025:
                    est = min(0.99, max(0.35, 0.50 + margin * 4.5))
                    if est > siglip_risk_score:
                        siglip_risk_score = est
                        siglip_flagged_label = th_label
                        siglip_flagged_level = lvl

    if vit_nsfw_prob is not None:
        nsfw_score = round(max(vit_nsfw_prob, siglip_risk_score * 0.85), 4)
        if vit_nsfw_prob >= 0.72:
            nsfw_status = "nsfw"
            nsfw_labels.append("ตรวจพบภาพโป๊เปลือยหรือเนื้อหาทางเพศชัดเจน")
        elif vit_nsfw_prob >= 0.35:
            nsfw_status = "warning"
            nsfw_labels.append("ตรวจพบความเสี่ยงเนื้อหาล่อแหลม / ควรตรวจสอบก่อนอนุมัติ")
        elif siglip_flagged_level == "warning" and siglip_risk_score >= 0.58:
            nsfw_status = "warning"
            nsfw_labels.append(siglip_flagged_label)
        else:
            nsfw_status = "safe"
    else:
        nsfw_score = round(siglip_risk_score, 4)
        if siglip_flagged_level == "nsfw" and siglip_risk_score >= 0.65:
            nsfw_status = "nsfw"
            nsfw_labels.append(siglip_flagged_label)
        elif siglip_risk_score >= 0.48 and siglip_flagged_label:
            nsfw_status = "warning"
            nsfw_labels.append(siglip_flagged_label)
        elif not _vision_ready:
            nsfw_status = "manual_review"
            nsfw_labels.append("โมเดล AI กำลังเตรียมพร้อม — รอตรวจสอบด้วยสายตา")

    return ModerateSubmissionResponse(
        width=orig_w,
        height=orig_h,
        nsfw_status=nsfw_status,
        nsfw_score=nsfw_score,
        nsfw_labels=nsfw_labels,
        primary_category=primary_category,
        tags=top_tags,
        scene_summary=scene_summary,
        thumb_b64=thumb_b64,
        nsfw_model_used=nsfw_model_used,
    )


@app.post("/extract-path", response_model=ExtractPathResponse, dependencies=[Depends(_verify_internal_token)])
def extract_path(req: ExtractPathRequest):
    full_path = _resolve_preview_path(req.rel_path)
    try:
        with open(full_path, "rb") as f:
            raw = f.read()
        bgr = _decode_image_bytes(raw)
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Failed to read image for face extraction: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to read image")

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


def _extract_upload_sync(raw: bytes):
    bgr = _decode_image_bytes(raw)
    fa = get_analyzer()
    with _model_lock:
        return fa.get(bgr)


@app.post("/extract-upload", response_model=ExtractUploadResponse, dependencies=[Depends(_verify_internal_token)])
async def extract_upload(file: UploadFile = File(...)):
    raw = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(raw) == 0:
        raise HTTPException(status_code=400, detail="Empty image upload")
    if len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Image too large (max 15 MB)")

    detected = await run_in_threadpool(_extract_upload_sync, raw)
    del raw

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

    valid.sort(key=lambda item: item[0], reverse=True)
    _, best_score, best_emb = valid[0]

    return ExtractUploadResponse(
        faces_found=len(valid),
        det_score=round(best_score, 4),
        embedding=_normalize_embedding(best_emb),
    )


@app.post("/extract-upload-multi", response_model=ExtractUploadMultiResponse, dependencies=[Depends(_verify_internal_token)])
async def extract_upload_multi(files: List[UploadFile] = File(...)):
    """Extracts 1 to 3 face angles (front, left, right), computes pairwise consistency, and returns per-angle + fused centroid embeddings."""
    if not files:
        raise HTTPException(status_code=400, detail="กรุณาอัปโหลดอย่างน้อย 1 ภาพใบหน้า")
    if len(files) > 3:
        raise HTTPException(status_code=400, detail="อัปโหลดได้สูงสุด 3 มุม (หน้าตรง, หันซ้าย, หันขวา)")

    angle_names = ["front", "left", "right"]
    angles_out: List[AngleEmbeddingOut] = []
    norm_vecs: List[np.ndarray] = []
    best_det = 0.0

    for idx, f in enumerate(files):
        raw = await f.read(MAX_UPLOAD_BYTES + 1)
        if len(raw) == 0:
            raise HTTPException(status_code=400, detail=f"ไฟล์ภาพมุมที่ {idx + 1} ว่างเปล่า")
        if len(raw) > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail=f"ขนาดภาพมุมที่ {idx + 1} เกิน 15 MB")

        detected = await run_in_threadpool(_extract_upload_sync, raw)
        del raw

        valid = []
        for face in detected:
            score = float(getattr(face, "det_score", 0.0))
            if score < 0.42:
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
            angle_th = ["หน้าตรง", "ด้านซ้าย", "ด้านขวา"][idx] if idx < 3 else f"รูปที่ {idx + 1}"
            raise HTTPException(
                status_code=422,
                detail=f"ไม่พบใบหน้าที่ชัดเจนในภาพมุม{angle_th} กรุณาใช้ภาพที่มีแสงเพียงพอและเห็นใบหน้าชัดเจน",
            )

        valid.sort(key=lambda item: item[0], reverse=True)
        _, det_s, emb_raw = valid[0]
        arr = np.asarray(emb_raw, dtype=np.float32)
        nrm = float(np.linalg.norm(arr))
        if nrm > 1e-8:
            arr = arr / nrm
        norm_vecs.append(arr)
        if det_s > best_det:
            best_det = det_s

        # Give front angle slightly higher weight in fused centroid
        angles_out.append(
            AngleEmbeddingOut(
                angle=angle_names[idx] if idx < len(angle_names) else f"angle_{idx + 1}",
                faces_found=len(valid),
                det_score=round(det_s, 4),
                embedding=arr.tolist(),
            )
        )

    # Check pairwise cosine consistency across angles
    min_consistency = 1.0
    if len(norm_vecs) >= 2:
        for i in range(len(norm_vecs)):
            for j in range(i + 1, len(norm_vecs)):
                sim = float(np.dot(norm_vecs[i], norm_vecs[j]))
                if sim < min_consistency:
                    min_consistency = sim

    # Weighted centroid: front=1.2, side angles=0.9 each -> L2-normalized
    weights = [1.2] + [0.9] * (len(norm_vecs) - 1)
    fused = np.zeros_like(norm_vecs[0], dtype=np.float32)
    for w, v in zip(weights, norm_vecs):
        fused += w * v
    fused_list = _normalize_embedding(fused)

    return ExtractUploadMultiResponse(
        angles_count=len(angles_out),
        best_det_score=round(best_det, 4),
        intra_consistency_min=round(min_consistency, 4),
        fused_embedding=fused_list,
        angles=angles_out,
    )
