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
AI_INTERNAL_TOKEN = os.environ.get("AI_INTERNAL_TOKEN", "").strip()


def _verify_internal_token(x_internal_ai_token: Optional[str] = Header(default=None, alias="X-Internal-AI-Token")) -> None:
    if not AI_INTERNAL_TOKEN:
        return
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
_vision_proto_matrix: Optional[np.ndarray] = None  # shape (N_tags, 768), L2-normalized
_slug_concept_matrix: Optional[np.ndarray] = None  # shape (N_concepts, 768), L2-normalized
_safety_prompt_matrix: Optional[np.ndarray] = None  # shape (N_safety, 768), L2-normalized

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

# Curated School-Life Thai + English Zero-Shot Taxonomy (44 tags across 10 primary categories)
# Each entry: (thai_tag, primary_category, bilingual_prompt_for_siglip)
VISION_TAXONOMY: List[Tuple[str, str, str]] = [
    # 1. กีฬาและกีฬาสี
    ("กีฬาสี", "กีฬาและกีฬาสี", "a photo of school sports day competition กีฬาสีโรงเรียน"),
    ("วิ่งแข่ง / กรีฑา", "กีฬาและกีฬาสี", "students running track race athletics วิ่งแข่งกรีฑาในสนาม"),
    ("ฟุตบอล / ฟุตซอล", "กีฬาและกีฬาสี", "students playing football soccer on a field เล่นฟุตบอล"),
    ("บาสเกตบอล", "กีฬาและกีฬาสี", "students playing basketball on a court เล่นบาสเกตบอล"),
    ("วอลเลย์บอล", "กีฬาและกีฬาสี", "students playing volleyball match เล่นวอลเลย์บอล"),
    ("กีฬาพื้นบ้าน / แข่งขันสนุกสนาน", "กีฬาและกีฬาสี", "fun outdoor tug of war relay game กีฬาพื้นบ้านชักเย่อ"),
    ("สนามกีฬา / ลู่วิ่ง", "กีฬาและกีฬาสี", "school stadium running track outdoor sports field สนามกีฬา"),

    # 2. ขบวนพาเหรดและกองเชียร์
    ("ขบวนพาเหรด", "ขบวนพาเหรดและกองเชียร์", "school parade march holding banners and flags ขบวนพาเหรดกีฬาสี"),
    ("เชียร์ลีดเดอร์ / สแตนด์เชียร์", "ขบวนพาเหรดและกองเชียร์", "cheerleaders and cheering stand crowd สแตนด์เชียร์และเชียร์ลีดเดอร์"),
    ("ถือป้าย / ถือธง / ดรัมเมเยอร์", "ขบวนพาเหรดและกองเชียร์", "students holding school sign flag baton drum major ถือป้ายถือธงดรัมเมเยอร์"),
    ("ชุดแฟนซี / ชุดไทย / คอสเพลย์", "ขบวนพาเหรดและกองเชียร์", "traditional Thai dress or colorful parade costume ชุดไทยชุดแฟนซี"),

    # 3. การแสดงและดนตรี
    ("การแสดงบนเวที", "การแสดงและดนตรี", "stage performance show with stage lights การแสดงบนเวที"),
    ("วงดนตรี / เล่นดนตรี", "การแสดงและดนตรี", "school band playing guitar drums keyboard instruments เล่นดนตรีวงโยธวาทิต"),
    ("ร้องเพลง / ถือไมโครโฟน", "การแสดงและดนตรี", "student singing or speaking with microphone on stage ร้องเพลงถือไมค์"),
    ("เต้น / รำไทย / นาฏศิลป์", "การแสดงและดนตรี", "students dancing choreography or Thai traditional dance เต้นรำไทย"),

    # 4. พิธีการและมอบรางวัล
    ("มอบรางวัล / เกียรติบัตร / ถ้วยรางวัล", "พิธีการและมอบรางวัล", "award ceremony receiving trophy medal certificate มอบรางวัลเกียรติบัตร"),
    ("พิธีเปิด / พิธีการหน้าเสาธง", "พิธีการและมอบรางวัล", "formal school opening ceremony assembly พิธีเปิดหน้าเสาธง"),
    ("คุณครู / ผู้บริหารกล่าวเปิดงาน", "พิธีการและมอบรางวัล", "teacher or principal speaking on podium at ceremony ผู้บริหารและคุณครู"),
    ("ไหว้ครู / พิธีมงคล", "พิธีการและมอบรางวัล", "Thai traditional respect ceremony flowers tray พิธีไหว้ครูทำบุญ"),

    # 5. ภาพกลุ่มและเพื่อน
    ("ถ่ายรูปกลุ่มเพื่อน", "ภาพกลุ่มและเพื่อน", "group photo of smiling high school friends posing together ถ่ายรูปกลุ่มเพื่อน"),
    ("ถ่ายรูปหมู่ขนาดใหญ่", "ภาพกลุ่มและเพื่อน", "large group photo of entire class or team ถ่ายรูปหมู่หลายคน"),
    ("เพื่อนคู่ / ถ่ายสองคน", "ภาพกลุ่มและเพื่อน", "two students smiling and posing together เพื่อนถ่ายรูปคู่"),
    ("รอยยิ้มและเสียงหัวเราะ", "ภาพกลุ่มและเพื่อน", "happy smiling laughing students candid moment ยิ้มหัวเราะสนุกสนาน"),

    # 6. ภาพบุคคล (Portrait)
    ("ภาพบุคคลระยะใกล้ (Portrait)", "ภาพบุคคล", "close-up portrait photo of a single student ภาพพอร์ตเทรตบุคคลเดี่ยว"),
    ("ภาพทีเผลอ (Candid)", "ภาพบุคคล", "natural candid documentary photo of a student ภาพแคนดิดทีเผลอ"),
    ("ชุดนักเรียนไทย", "ภาพบุคคล", "Thai high school students wearing white shirt school uniform ชุดนักเรียน"),
    ("ชุดพละ / เสื้อสี / เสื้อทีม", "ภาพบุคคล", "students wearing colorful sports team jersey t-shirt เสื้อสีชุดพละ"),

    # 7. กิจกรรมสภาและจิตอาสา
    ("สภานักเรียน / ทีมงานจัดงาน", "กิจกรรมสภาและทีมงาน", "student council staff organizing event with lanyard or walkie talkie สภานักเรียนทีมงาน"),
    ("ช่างภาพ / ถือกล้องถ่ายรูป", "กิจกรรมสภาและทีมงาน", "photographer holding DSLR camera taking photos ช่างภาพถือกล้อง"),
    ("บูธกิจกรรม / ซุ้มอาหาร / เกม", "กิจกรรมสภาและทีมงาน", "school festival booth tent food stall or game activity ซุ้มกิจกรรมและบูธ"),

    # 8. วิชาการและห้องเรียน
    ("การบรรยาย / อบรม / สัมมนา", "วิชาการและห้องเรียน", "lecture seminar presentation with projector screen in auditorium อบรมสัมมนา"),
    ("ห้องเรียน / ทำงานกลุ่ม / ทดลอง", "วิชาการและห้องเรียน", "students studying working together in classroom or lab ห้องเรียนและวิชาการ"),
    ("นิทรรศการ / บอร์ดผลงาน", "วิชาการและห้องเรียน", "science fair art exhibition display boards นิทรรศการและผลงาน"),

    # 9. บรรยากาศและสถานที่
    ("กลางแจ้ง / แดดจ้า / ท้องฟ้า", "บรรยากาศและสถานที่", "outdoor daylight sunny blue sky school campus กลางแจ้งแดดจ้า"),
    ("หอประชุม / ในอาคาร", "บรรยากาศและสถานที่", "indoor school auditorium gymnasium hall ในอาคารหอประชุม"),
    ("แสงเย็น / ช่วงค่ำ / ไฟเวที", "บรรยากาศและสถานที่", "evening golden hour or night event lights แสงเย็นและไฟกลางคืน"),
    ("ภาพมุมกว้าง / บรรยากาศรวม", "บรรยากาศและสถานที่", "wide angle overview shot of crowded school event ภาพมุมกว้างบรรยากาศงาน"),

    # 10. สีและอารมณ์ภาพ (ช่วยให้ค้นหาตามสีเสื้อ/สีคณะสีได้)
    ("โทนสีแดง / คณะสีแดง", "สีและบรรยากาศ", "red color shirts red flags red theme สีแดง"),
    ("โทนสีน้ำเงิน / ฟ้า / คณะสีฟ้า", "สีและบรรยากาศ", "blue color shirts blue flags blue theme สีน้ำเงินสีฟ้า"),
    ("โทนสีเหลือง / ทอง / คณะสีเหลือง", "สีและบรรยากาศ", "yellow gold color shirts flags yellow theme สีเหลืองสีทอง"),
    ("โทนสีเขียว / คณะสีเขียว", "สีและบรรยากาศ", "green color shirts flags green theme สีเขียว"),
    ("โทนสีม่วง / ชมพู / คณะสีม่วง", "สีและบรรยากาศ", "purple violet pink color shirts flags theme สีม่วงสีชมพู"),
    ("โทนสีส้ม / คณะสีส้ม", "สีและบรรยากาศ", "orange color shirts flags orange theme สีส้ม"),
]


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
    """Loads Multilingual SigLIP in fp16 on GPU (or fp32 on CPU fallback) and pre-encodes taxonomy prompts."""
    global _vision_model, _vision_processor, _vision_device, _vision_ready, _vision_error, _vision_dim, _vision_proto_matrix, _slug_concept_matrix, _safety_prompt_matrix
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

        # Pre-encode all school-life taxonomy text prompts once into a normalized (N, D) matrix
        prompts = [item[2] for item in VISION_TAXONOMY]
        slug_prompts = [item[1] for item in SLUG_CONCEPTS]
        safety_prompts = [item[2] for item in SAFETY_PROMPTS]
        with torch.no_grad():
            inputs = processor(text=prompts, padding="max_length", truncation=True, return_tensors="pt")
            inputs = {k: v.to(device) for k, v in inputs.items()}
            text_feats = model.get_text_features(**inputs)
            text_feats = text_feats / text_feats.norm(p=2, dim=-1, keepdim=True).clamp(min=1e-8)
            proto_np = text_feats.float().cpu().numpy().astype(np.float32)

            slug_inputs = processor(text=slug_prompts, padding="max_length", truncation=True, return_tensors="pt")
            slug_inputs = {k: v.to(device) for k, v in slug_inputs.items()}
            slug_feats = model.get_text_features(**slug_inputs)
            slug_feats = slug_feats / slug_feats.norm(p=2, dim=-1, keepdim=True).clamp(min=1e-8)
            slug_np = slug_feats.float().cpu().numpy().astype(np.float32)

            safety_inputs = processor(text=safety_prompts, padding="max_length", truncation=True, return_tensors="pt")
            safety_inputs = {k: v.to(device) for k, v in safety_inputs.items()}
            safety_feats = model.get_text_features(**safety_inputs)
            safety_feats = safety_feats / safety_feats.norm(p=2, dim=-1, keepdim=True).clamp(min=1e-8)
            safety_np = safety_feats.float().cpu().numpy().astype(np.float32)

        with _vision_lock:
            _vision_processor = processor
            _vision_model = model
            _vision_device = f"CUDA ({torch.cuda.get_device_name(0)})" if use_cuda else "CPU"
            _vision_dim = int(proto_np.shape[1])
            _vision_proto_matrix = proto_np
            _slug_concept_matrix = slug_np
            _safety_prompt_matrix = safety_np
            _vision_ready = True
            _vision_error = ""

        logger.info(
            "Multilingual Vision AI ready: model=%s device=%s dim=%d taxonomy=%d",
            VISION_MODEL_NAME,
            _vision_device,
            _vision_dim,
            len(VISION_TAXONOMY),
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


class VisionTagOut(BaseModel):
    tag: str
    category: str
    score: float


class VisionAnalyzePathResponse(BaseModel):
    primary_category: str
    tags: List[VisionTagOut]
    scene_summary: str
    dominant_tone: str
    embedding: List[float]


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
def health():
    ready = _analyzer is not None
    return {
        "status": "ok" if ready else "loading",
        "ready": ready,
        "provider": _active_provider,
        "model": MODEL_NAME,
        "vision_ready": _vision_ready,
        "vision_model": VISION_MODEL_NAME,
        "vision_device": _vision_device,
        "nsfw_ready": _nsfw_ready,
        "nsfw_model": NSFW_MODEL_NAME,
    }


@app.get("/vision/health", dependencies=[Depends(_verify_internal_token)])
def vision_health():
    return {
        "status": "ok" if _vision_ready else ("error" if _vision_error else "loading"),
        "ready": _vision_ready,
        "device": _vision_device,
        "model": VISION_MODEL_NAME,
        "embedding_dim": _vision_dim,
        "taxonomy_size": len(VISION_TAXONOMY),
        "error": "Vision AI initialization failed" if _vision_error else "",
    }


@app.get("/vision/taxonomy", dependencies=[Depends(_verify_internal_token)])
def vision_taxonomy():
    grouped: Dict[str, List[str]] = {}
    for tag, cat, _ in VISION_TAXONOMY:
        grouped.setdefault(cat, []).append(tag)
    return {
        "categories": [{"category": cat, "tags": tags} for cat, tags in grouped.items()],
        "total_tags": len(VISION_TAXONOMY),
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

        # Compute SigLIP similarity against all 44 school-life prototypes
        # Use model's learned logit_scale & logit_bias when available for calibrated sigmoid probabilities
        sims = _vision_proto_matrix @ emb_np  # shape (N_tags,)
        try:
            scale = float(_vision_model.logit_scale.exp().float().item())
            bias = float(_vision_model.logit_bias.float().item())
            logits = sims * scale + bias
            probs = 1.0 / (1.0 + np.exp(-np.clip(logits, -20.0, 20.0)))
        except Exception:
            # Fallback relative softmax scaling
            shifted = (sims - float(sims.max())) * 18.0
            exps = np.exp(shifted)
            probs = exps / np.maximum(exps.sum(), 1e-8)

    order = np.argsort(-sims)
    top_tags: List[VisionTagOut] = []
    # Prefer non-color tags for primary category unless color dominates overwhelmingly
    primary_category = ""
    for idx_val in order[:12]:
        i = int(idx_val)
        tag_label, cat_label, _ = VISION_TAXONOMY[i]
        score = float(probs[i])
        sim = float(sims[i])
        if primary_category == "" and cat_label != "สีและบรรยากาศ":
            primary_category = cat_label
        if len(top_tags) < 6:
            # Keep top 3 unconditionally + up to 6 if meaningful similarity
            if len(top_tags) < 3 or score >= 0.08 or sim >= 0.09:
                # Present user-friendly confidence percentage (0..1)
                conf = round(max(min(score, 0.99), min(max((sim + 0.05) * 2.5, 0.12), 0.95)), 4)
                top_tags.append(VisionTagOut(tag=tag_label, category=cat_label, score=conf))

    if not primary_category:
        primary_category = VISION_TAXONOMY[int(order[0])][1]

    summary_tags = [t.tag for t in top_tags[:4]]
    scene_summary = f"{primary_category} • {', '.join(summary_tags)}" if summary_tags else primary_category

    return VisionAnalyzePathResponse(
        primary_category=primary_category,
        tags=top_tags,
        scene_summary=scene_summary,
        dominant_tone=tone,
        embedding=_normalize_embedding(emb_np),
    )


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

            sims = _vision_proto_matrix @ emb_np
            try:
                scale = float(_vision_model.logit_scale.exp().float().item())
                bias = float(_vision_model.logit_bias.float().item())
                probs = 1.0 / (1.0 + np.exp(-np.clip(sims * scale + bias, -20.0, 20.0)))
            except Exception:
                shifted = (sims - float(sims.max())) * 18.0
                exps = np.exp(shifted)
                probs = exps / np.maximum(exps.sum(), 1e-8)

            safety_sims = _safety_prompt_matrix @ emb_np if _safety_prompt_matrix is not None else None

        order = np.argsort(-sims)
        primary_category = ""
        for idx_val in order[:10]:
            i = int(idx_val)
            tag_label, cat_label, _ = VISION_TAXONOMY[i]
            score = float(probs[i])
            sim = float(sims[i])
            if primary_category == "" and cat_label != "สีและบรรยากาศ":
                primary_category = cat_label
            if len(top_tags) < 5 and (len(top_tags) < 3 or score >= 0.08 or sim >= 0.09):
                conf = round(max(min(score, 0.99), min(max((sim + 0.05) * 2.5, 0.12), 0.95)), 4)
                top_tags.append(VisionTagOut(tag=tag_label, category=cat_label, score=conf))

        if not primary_category:
            primary_category = VISION_TAXONOMY[int(order[0])][1]
        summary_tags = [t.tag for t in top_tags[:4]]
        scene_summary = f"{primary_category} • {', '.join(summary_tags)}" if summary_tags else primary_category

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
