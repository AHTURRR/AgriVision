import io
import json
import os
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parent / ".env")
except Exception:
    pass

os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
os.environ.setdefault("ULTRALYTICS_OFFLINE", "True")

import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from PIL import Image
from pydantic import BaseModel
from ultralytics import YOLO

from api_v1 import bind_ai_runtime, router as api_v1_router
from app_db import STORAGE_DIR, init_db
from graph_rag import validate_agronomic_output
from leaf_gatekeeper import leaf_gatekeeper
from rag_engine import OLLAMA_BASE_URL, OLLAMA_MODEL, rag_engine
from tinygrad_patch import tinygrad_patch_classifier

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_WEIGHTS_PT = BASE_DIR / "weights" / "best.pt"
DEFAULT_WEIGHTS_ONNX = BASE_DIR / "weights" / "best.onnx"
DEFAULT_CLS_WEIGHTS_ONNX = BASE_DIR / "weights" / "best_cls.onnx"
DEFAULT_CLS_WEIGHTS_PT = BASE_DIR / "weights" / "best_cls.pt"
ACTIVE_LEARNING_DIR = BASE_DIR / "active_learning_dataset"
KB_PATH = BASE_DIR / "disease_kb.json"

def _env_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


ENABLE_OLLAMA_SYNTHESIS = _env_bool("ENABLE_OLLAMA_SYNTHESIS", False)
ENABLE_QDRANT_RAG = _env_bool("ENABLE_QDRANT_RAG", True)
ENABLE_CLIP_GATEKEEPER = _env_bool("ENABLE_CLIP_GATEKEEPER", True)

CONF_THRESHOLD = float(os.getenv("YOLO_CONF_THRESHOLD", "0.25"))
IOU_THRESHOLD = float(os.getenv("YOLO_IOU_THRESHOLD", "0.45"))
TTA_TRIGGER_CONF = float(os.getenv("YOLO_TTA_TRIGGER_CONF", "0.45"))
MIN_COMPLETED_CONF = float(os.getenv("YOLO_MIN_COMPLETED_CONF", "0.42"))
MODEL_VERSION = os.getenv("YOLO_MODEL_VERSION", "yolo11s-padi-v1.1.0")
MAX_IMAGE_BYTES = 5 * 1024 * 1024

app = FastAPI(
    title="AgriVision Computer Vision & Local RAG Service",
    description="YOLO11 leaf disease detection + Local Hybrid RAG + Ollama LLM microservice.",
    version="1.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class RagQueryRequest(BaseModel):
    query: str
    disease_key: Optional[str] = None
    crop: Optional[str] = None
    telemetry: Optional[Dict[str, Any]] = None
    top_k: int = 3


class GuardrailRequest(BaseModel):
    text: str
    disease_code: Optional[str] = None


def load_knowledge_base() -> Dict[str, Any]:
    if not KB_PATH.exists():
        return {}
    with open(KB_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def _has_onnxruntime() -> bool:
    try:
        import onnxruntime  # noqa: F401
        return True
    except Exception:
        return False


def resolve_model_path() -> Optional[Path]:
    env_path = os.getenv("YOLO_MODEL_PATH")
    if env_path:
        p = Path(env_path)
        if p.exists():
            return p
    if DEFAULT_WEIGHTS_PT.exists():
        return DEFAULT_WEIGHTS_PT
    if DEFAULT_WEIGHTS_ONNX.exists():
        return DEFAULT_WEIGHTS_ONNX
    return None


def resolve_cls_model_path() -> Optional[Path]:
    if DEFAULT_CLS_WEIGHTS_PT.exists():
        return DEFAULT_CLS_WEIGHTS_PT
    if DEFAULT_CLS_WEIGHTS_ONNX.exists():
        return DEFAULT_CLS_WEIGHTS_ONNX
    return None


DISEASE_KB: Dict[str, Any] = load_knowledge_base()
MODEL_PATH: Optional[Path] = resolve_model_path()
MODEL: Optional[YOLO] = YOLO(str(MODEL_PATH), task="detect") if MODEL_PATH else None
CLS_MODEL_PATH: Optional[Path] = resolve_cls_model_path()
CLS_MODEL: Optional[YOLO] = YOLO(str(CLS_MODEL_PATH), task="classify") if CLS_MODEL_PATH else None


def get_model() -> YOLO:
    global MODEL, MODEL_PATH
    if MODEL is None:
        MODEL_PATH = resolve_model_path()
        if MODEL_PATH is None:
            raise HTTPException(
                status_code=503,
                detail=(
                    "Model YOLO belum tersedia. Letakkan file best.pt atau best.onnx "
                    f"di {DEFAULT_WEIGHTS_PT.parent}"
                ),
            )
        MODEL = YOLO(str(MODEL_PATH), task="detect")
    return MODEL


def get_cls_model() -> Optional[YOLO]:
    global CLS_MODEL, CLS_MODEL_PATH
    if CLS_MODEL is None:
        CLS_MODEL_PATH = resolve_cls_model_path()
        if CLS_MODEL_PATH is not None:
            CLS_MODEL = YOLO(str(CLS_MODEL_PATH), task="classify")
    return CLS_MODEL


def _extract_detections(result: Any, width: int, height: int, flip_x: bool = False) -> Tuple[List[Dict[str, Any]], float]:
    boxes = result.boxes
    names = result.names
    if boxes is None or len(boxes) == 0:
        return [], 0.0
    dets: List[Dict[str, Any]] = []
    area_ratio = 0.0
    for box in boxes:
        cls_id = int(box.cls[0].item())
        conf = float(box.conf[0].item())
        x1, y1, x2, y2 = [float(v) for v in box.xyxy[0].tolist()]
        class_key = str(names.get(cls_id, f"class_{cls_id}"))
        kb_entry = DISEASE_KB.get(class_key, {})

        left_pct = max(0.0, min(100.0, (x1 / width) * 100.0))
        top_pct = max(0.0, min(100.0, (y1 / height) * 100.0))
        width_pct = max(0.0, min(100.0 - left_pct, ((x2 - x1) / width) * 100.0))
        height_pct = max(0.0, min(100.0 - top_pct, ((y2 - y1) / height) * 100.0))
        if flip_x:
            left_pct = max(0.0, 100.0 - left_pct - width_pct)
        area_ratio += (width_pct / 100.0) * (height_pct / 100.0)

        label_text = kb_entry.get("disease_name", class_key)
        dets.append(
            {
                "class_name": class_key,
                "disease_name": label_text,
                "confidence": round(conf, 4),
                "top": f"{top_pct:.2f}%",
                "left": f"{left_pct:.2f}%",
                "width": f"{width_pct:.2f}%",
                "height": f"{height_pct:.2f}%",
                "label": f"{label_text} ({round(conf * 100)}%)",
            }
        )
    dets.sort(key=lambda item: item["confidence"], reverse=True)
    return dets, area_ratio


def run_yolo_with_tta(model: YOLO, pil_image: Image.Image) -> Tuple[List[Dict[str, Any]], float, bool, int]:
    """
    Run primary YOLO pass; if confidence < TTA_TRIGGER_CONF, run flip + center-crop TTA
    and require multi-view consensus instead of blindly promoting a single noisy crop box.
    """
    width, height = pil_image.size
    res_orig = model.predict(source=pil_image, conf=CONF_THRESHOLD, iou=IOU_THRESHOLD, imgsz=640, verbose=False)[0]
    orig_dets, orig_area = _extract_detections(res_orig, width, height, flip_x=False)
    orig_conf = orig_dets[0]["confidence"] if orig_dets else 0.0

    if orig_conf >= TTA_TRIGGER_CONF:
        return orig_dets, orig_area, False, 1

    tta_used = True
    passes: List[Tuple[List[Dict[str, Any]], float]] = []
    if orig_dets:
        passes.append((orig_dets, orig_area))

    # Pass 2: Horizontal flip
    flipped = pil_image.transpose(Image.FLIP_LEFT_RIGHT)
    res_flip = model.predict(source=flipped, conf=CONF_THRESHOLD, iou=IOU_THRESHOLD, imgsz=640, verbose=False)[0]
    flip_dets, flip_area = _extract_detections(res_flip, width, height, flip_x=True)
    if flip_dets:
        passes.append((flip_dets, flip_area))

    # Pass 3: 85% center-crop zoom (helps close-up/small lesions)
    if width >= 160 and height >= 160:
        mx, my = int(width * 0.075), int(height * 0.075)
        cropped = pil_image.crop((mx, my, width - mx, height - my))
        cw, ch = cropped.size
        res_crop = model.predict(source=cropped, conf=CONF_THRESHOLD, iou=IOU_THRESHOLD, imgsz=640, verbose=False)[0]
        crop_dets, crop_area = _extract_detections(res_crop, cw, ch, flip_x=False)
        if crop_dets:
            passes.append((crop_dets, crop_area))

    if not passes:
        return [], 0.0, tta_used, 0

    # Vote by primary class across TTA views; break ties by average confidence
    class_votes: Dict[str, List[Tuple[List[Dict[str, Any]], float]]] = {}
    for dets, area in passes:
        cls_key = dets[0]["class_name"]
        class_votes.setdefault(cls_key, []).append((dets, area))

    winning_cls, winning_passes = max(
        class_votes.items(),
        key=lambda kv: (len(kv[1]), sum(p[0][0]["confidence"] for p in kv[1]) / len(kv[1])),
    )
    agree_count = len(winning_passes)
    avg_conf = sum(p[0][0]["confidence"] for p in winning_passes) / agree_count

    # Penalize single-pass isolated detections from flipped/cropped views when original disagreed or missed
    if agree_count == 1 and (not orig_dets or orig_dets[0]["class_name"] != winning_cls):
        avg_conf *= 0.78

    best_dets, best_area = max(winning_passes, key=lambda p: p[0][0]["confidence"])
    best_dets[0]["confidence"] = round(avg_conf, 4)
    best_dets[0]["label"] = f"{best_dets[0]['disease_name']} ({round(avg_conf * 100)}%)"
    return best_dets, best_area, tta_used, agree_count


def refine_with_stage2_classifier(pil_image: Image.Image, detections: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Optional Stage-2 fine-grained patch classifier (best_cls.onnx / best_cls.pt) when available."""
    cls_model = get_cls_model()
    if cls_model is None or not detections:
        return None
    try:
        primary = detections[0]
        w, h = pil_image.size
        left = float(primary["left"].rstrip("%")) / 100.0 * w
        top = float(primary["top"].rstrip("%")) / 100.0 * h
        bw = float(primary["width"].rstrip("%")) / 100.0 * w
        bh = float(primary["height"].rstrip("%")) / 100.0 * h
        pad_x, pad_y = bw * 0.08, bh * 0.08
        x1 = max(0, int(left - pad_x))
        y1 = max(0, int(top - pad_y))
        x2 = min(w, int(left + bw + pad_x))
        y2 = min(h, int(top + bh + pad_y))
        crop = pil_image.crop((x1, y1, x2, y2)) if (x2 - x1 >= 24 and y2 - y1 >= 24) else pil_image
        res = cls_model.predict(source=crop, imgsz=224, verbose=False)[0]
        probs = res.probs
        if probs is None:
            return None
        top1_idx = int(probs.top1)
        top1_conf = float(probs.top1conf.item())
        top1_name = str(res.names.get(top1_idx, ""))
        return {"class_name": top1_name, "confidence": round(top1_conf, 4)}
    except Exception:
        return None


def check_image_quality(pil_image: Image.Image) -> Dict[str, Any]:
    """Fast <20ms brightness & sharpness quality gate using NumPy."""
    gray = np.asarray(pil_image.convert("L").resize((256, 256)), dtype=np.float32)
    mean_brightness = float(np.mean(gray))
    # Approximate Laplacian variance via second-order finite differences
    lap = (
        gray[:-2, 1:-1]
        + gray[2:, 1:-1]
        + gray[1:-1, :-2]
        + gray[1:-1, 2:]
        - 4.0 * gray[1:-1, 1:-1]
    )
    sharpness = float(np.var(lap))
    return {
        "brightness": round(mean_brightness, 1),
        "sharpness": round(sharpness, 1),
        "too_dark": mean_brightness < 35.0,
        "too_bright": mean_brightness > 235.0,
        "too_blurry": sharpness < 18.0,
    }


def classify_severity(lesion_count: int, area_pct: float, class_key: str) -> str:
    if class_key == "rice_healthy":
        return "sehat"
    if lesion_count >= 10 or area_pct >= 25.0:
        return "berat"
    if lesion_count >= 4 or area_pct >= 10.0:
        return "sedang"
    return "ringan"


def build_dynamic_fallback(
    kb: Dict[str, Any],
    primary_key: str,
    confidence: float,
    lesion_count: int,
    area_pct: float,
    severity: str,
    telemetry: Dict[str, Any],
) -> Dict[str, Any]:
    """Dynamic severity- and telemetry-aware fallback when Ollama is offline."""
    disease_name = kb.get("disease_name", primary_key)
    base_notes = kb.get("treatment_notes", "")

    severity_prefix = {
        "sehat": "Helai daun terlihat sehat tanpa bercak signifikan.",
        "ringan": f"Terdeteksi {lesion_count} area gejala (perkiraan {area_pct}% luas daun, kategori ringan).",
        "sedang": f"Terdeteksi {lesion_count} area gejala (perkiraan {area_pct}% luas daun, kategori sedang).",
        "berat": f"Terdeteksi {lesion_count} area gejala (perkiraan {area_pct}% luas daun, kategori berat).",
    }.get(severity, "")

    climate_note = ""
    leaf_moisture = telemetry.get("leaf_moisture")
    air_humidity = telemetry.get("air_humidity")
    if (leaf_moisture is not None and leaf_moisture >= 80) or (
        air_humidity is not None and air_humidity >= 85
    ):
        climate_note = (
            " Kondisi kebun saat ini cukup lembap sehingga risiko penyebaran spora meningkat; "
            "hindari penyiraman dari atas tajuk pada sore hari."
        )
    elif telemetry.get("ambient_temp") is not None and telemetry["ambient_temp"] >= 32:
        climate_note = " Suhu kebun terpantau cukup panas; pastikan kecukupan air akar dan periksa gejala layu."

    notes = f"{severity_prefix} {base_notes}{climate_note}".strip()
    return {
        "disease_name": disease_name,
        "latin_name": kb.get("latin_name"),
        "category": kb.get("category", "Deteksi Computer Vision"),
        "treatment_notes": notes,
        "limitations": kb.get(
            "limitations",
            "Hasil merupakan indikasi awal dari foto daun dan perlu kroscek langsung di kebun.",
        ),
        "symptoms": kb.get("symptoms", []),
        "actions": kb.get("actions", []),
    }


@app.get("/health")
def health() -> Dict[str, Any]:
    model_loaded = MODEL is not None or resolve_model_path() is not None
    ollama_ok, ollama_models = rag_engine.is_ollama_reachable() if ENABLE_OLLAMA_SYNTHESIS else (False, [])
    return {
        "status": "ok" if model_loaded else "waiting_for_weights",
        "runtime_profile": "full_rag_llm" if ENABLE_OLLAMA_SYNTHESIS else "production_lite",
        "flags": {
            "ollama_synthesis": ENABLE_OLLAMA_SYNTHESIS,
            "qdrant_rag": ENABLE_QDRANT_RAG,
            "clip_gatekeeper": ENABLE_CLIP_GATEKEEPER,
        },
        "model_loaded": model_loaded,
        "model_path": str(MODEL_PATH) if MODEL_PATH else None,
        "model_runtime": "onnxruntime" if (MODEL_PATH and MODEL_PATH.suffix == ".onnx") else "pytorch",
        "model_version": MODEL_VERSION,
        "conf_threshold": CONF_THRESHOLD,
        "tta_trigger_conf": TTA_TRIGGER_CONF,
        "classes": list(DISEASE_KB.keys()),
        "rag_engine_version": "v2-sota-qdrant-bge-m3",
        "rag_embed_model": rag_engine.active_embed_model,
        "qdrant_enabled": rag_engine.qdrant.enabled,
        "qdrant_text_vectors": rag_engine.qdrant.text_count(),
        "qdrant_visual_vectors": rag_engine.qdrant.visual_count(),
        "rag_parent_chunks": len(rag_engine.parents),
        "rag_chunks": len(rag_engine.chunks),
        "graph_stats": rag_engine.graph.stats(),
        "gatekeeper": leaf_gatekeeper.status(),
        "tinygrad_patch_classifier": tinygrad_patch_classifier.status(),
        "ollama_url": OLLAMA_BASE_URL,
        "ollama_reachable": ollama_ok,
        "ollama_model": OLLAMA_MODEL,
        "ollama_models": ollama_models,
    }


@app.post("/rag/query")
def query_rag(payload: RagQueryRequest) -> Dict[str, Any]:
    rich = rag_engine.retrieve_rich(
        query=payload.query,
        disease_key=payload.disease_key,
        crop=payload.crop,
        telemetry=payload.telemetry,
        top_k=max(1, min(6, payload.top_k)),
    )
    return {
        "success": True,
        "count": len(rich["documents"]),
        "documents": rich["documents"],
        "expanded_query": rich["expanded_query"],
        "crag_retried": rich["crag_retried"],
        "graph": rich["graph"],
        "citations": rich["citations"],
    }


@app.post("/rag/guardrail")
def check_guardrail(payload: GuardrailRequest) -> Dict[str, Any]:
    result = validate_agronomic_output(
        text=payload.text,
        disease_code=payload.disease_code,
    )
    return {"success": True, **result}


@app.post("/visual/feedback")
async def record_visual_feedback(
    image: UploadFile = File(...),
    disease_code: str = Form(...),
    disease_name: str = Form(""),
    diagnosis_id: Optional[int] = Form(None),
    notes: str = Form(""),
) -> Dict[str, Any]:
    """Active Learning endpoint: saves verified case to Qdrant visual index & YOLO v2 dataset queue."""
    content = await image.read()
    if not content:
        raise HTTPException(status_code=400, detail="File gambar kosong.")
    pil_image = Image.open(io.BytesIO(content)).convert("RGB")
    safe_name = f"diag_{diagnosis_id or 'manual'}_{disease_code}.jpg"

    stored_qdrant = rag_engine.qdrant.upsert_verified_visual_case(
        pil_image,
        diagnosis_id=diagnosis_id,
        disease_code=disease_code,
        disease_name=disease_name or DISEASE_KB.get(disease_code, {}).get("disease_name", disease_code),
        filename=safe_name,
        notes=notes,
    )

    # Save verified sample to active_learning_dataset for YOLO v2 retraining
    img_dir = ACTIVE_LEARNING_DIR / "images"
    img_dir.mkdir(parents=True, exist_ok=True)
    saved_img_path = img_dir / safe_name
    pil_image.save(saved_img_path, format="JPEG", quality=92)
    manifest_path = ACTIVE_LEARNING_DIR / "manifest.jsonl"
    record = {
        "diagnosis_id": diagnosis_id,
        "disease_code": disease_code,
        "disease_name": disease_name,
        "image_path": str(saved_img_path),
        "notes": notes,
    }
    with open(manifest_path, "a", encoding="utf-8") as mf:
        mf.write(json.dumps(record, ensure_ascii=False) + "\n")

    return {
        "success": True,
        "stored_in_qdrant": stored_qdrant,
        "saved_for_retraining": str(saved_img_path),
        "qdrant_visual_vectors": rag_engine.qdrant.visual_count(),
    }


@app.get("/dataset/stats")
def active_learning_stats() -> Dict[str, Any]:
    img_dir = ACTIVE_LEARNING_DIR / "images"
    count = len(list(img_dir.glob("*.jpg"))) if img_dir.exists() else 0
    return {
        "success": True,
        "verified_samples_for_v2": count,
        "qdrant_visual_vectors": rag_engine.qdrant.visual_count(),
        "dataset_dir": str(ACTIVE_LEARNING_DIR),
    }


@app.post("/gatekeeper/check")
async def check_leaf_gatekeeper(image: UploadFile = File(...)) -> Dict[str, Any]:
    content = await image.read()
    if not content:
        raise HTTPException(status_code=400, detail="File gambar kosong.")
    pil_image = Image.open(io.BytesIO(content)).convert("RGB")
    return {"success": True, **leaf_gatekeeper.check(pil_image)}


def run_cv_diagnosis_pipeline(
    image_bytes: bytes,
    crop_id: Optional[str] = None,
    crop_name: Optional[str] = None,
    leaf_moisture: Optional[float] = None,
    ambient_temp: Optional[float] = None,
    air_humidity: Optional[float] = None,
    block_name: Optional[str] = None,
) -> Dict[str, Any]:
    normalized_crop = (crop_name or "").strip().lower()
    if normalized_crop and "padi" not in normalized_crop and "rice" not in normalized_crop:
        return {
            "provider": "yolo_cv",
            "model_version": MODEL_VERSION,
            "status": "low_confidence",
            "confidence_score": 0.0,
            "disease_name": f"Model Khusus {crop_name} Belum Tersedia",
            "latin_name": None,
            "category": "Komoditas Belum Didukung",
            "limitations": (
                f"Anda memilih komoditas '{crop_name}', sedangkan model Computer Vision aktif saat ini "
                "baru dilatih khusus untuk penyakit daun Padi (Fase 1)."
            ),
            "treatment_notes": "Pilih komoditas 'Padi' untuk memindai daun padi, atau siapkan dataset model Fase 2 untuk komoditas ini.",
            "symptoms": [
                {
                    "number": 1,
                    "title": f"Model {crop_name} Belum Aktif",
                    "description": "Sistem mencegah penggunaan model Padi pada komoditas lain agar hasil diagnosis tidak menyesatkan.",
                }
            ],
            "actions": [
                {
                    "letter": "A",
                    "title": "Gunakan Komoditas Padi",
                    "description": "Jika foto yang diunggah adalah daun padi, pilih komoditas 'Padi' sebelum mengunggah.",
                }
            ],
            "heatmap_coords": None,
            "detections": [],
        }
    if not normalized_crop and crop_id and str(crop_id).strip() == "2":
        return {
            "provider": "yolo_cv",
            "model_version": MODEL_VERSION,
            "status": "low_confidence",
            "confidence_score": 0.0,
            "disease_name": "Model Khusus Cabai Belum Tersedia",
            "latin_name": None,
            "category": "Komoditas Belum Didukung",
            "limitations": "Model Computer Vision aktif saat ini baru dilatih untuk daun Padi (Fase 1). Model Cabai dijadwalkan pada Fase 2.",
            "treatment_notes": "Pilih komoditas 'Padi' untuk memindai daun padi.",
            "symptoms": [],
            "actions": [],
            "heatmap_coords": None,
            "detections": [],
        }
    if not image_bytes:
        raise HTTPException(status_code=400, detail="File gambar kosong.")
    if len(image_bytes) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Ukuran file gambar melebihi 5MB.")

    try:
        pil_image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"File gambar tidak valid: {exc}")

    quality = check_image_quality(pil_image)
    if quality["too_dark"] or quality["too_blurry"]:
        reason = (
            "Foto terlalu gelap untuk mengenali bercak daun."
            if quality["too_dark"]
            else "Foto terlalu buram/goyang untuk membaca tekstur bercak daun."
        )
        return {
            "provider": "yolo_cv",
            "model_version": MODEL_VERSION,
            "status": "low_confidence",
            "confidence_score": 0.0,
            "disease_name": "Kualitas Foto Kurang Jelas",
            "latin_name": None,
            "category": "Perlu Foto Ulang",
            "limitations": f"{reason} (kecerahan={quality['brightness']}, ketajaman={quality['sharpness']}).",
            "treatment_notes": "Ambil ulang foto daun di tempat terang alami tanpa bayangan tangan dan tahan tangkai daun agar fokus tajam.",
            "symptoms": [
                {
                    "number": 1,
                    "title": "Foto Terlalu Gelap" if quality["too_dark"] else "Foto Buram / Goyang",
                    "description": reason,
                }
            ],
            "actions": [
                {
                    "letter": "A",
                    "title": "Foto Ulang Lebih Terang & Fokus",
                    "description": "Posisikan kamera 15-25 cm dari daun sakit dengan cahaya matahari merata.",
                }
            ],
            "heatmap_coords": None,
            "detections": [],
        }

    gate = (
        leaf_gatekeeper.check(pil_image)
        if ENABLE_CLIP_GATEKEEPER
        else {"is_rice_leaf": True, "rejected_by": None, "detected_type": "rice_leaf", "title": "Bypassed", "reason": "Gatekeeper disabled via env."}
    )
    if not gate["is_rice_leaf"]:
        return {
            "provider": "gatekeeper_ood",
            "model_version": f"{MODEL_VERSION}+clip-gatekeeper",
            "status": "low_confidence",
            "confidence_score": 0.0,
            "disease_name": gate["title"],
            "latin_name": None,
            "category": "Objek di Luar Cakupan",
            "limitations": gate["reason"],
            "treatment_notes": (
                "Sistem mendeteksi foto yang diunggah bukan helai daun padi. "
                "Arahkan kamera 15-25 cm tepat ke helai daun padi dengan pencahayaan alami agar diagnosis akurat."
            ),
            "symptoms": [
                {
                    "number": 1,
                    "title": gate["title"],
                    "description": gate["reason"],
                }
            ],
            "actions": [
                {
                    "letter": "A",
                    "title": "Foto Ulang Khusus Daun Padi",
                    "description": "Pastikan objek utama di tengah frame adalah helai daun padi (bukan wajah, ruangan, benda mati, atau daun tanaman lain).",
                }
            ],
            "heatmap_coords": None,
            "detections": [],
            "gatekeeper": gate,
        }

    model = get_model()
    detections, total_box_area_ratio, tta_used, agree_count = run_yolo_with_tta(model, pil_image)

    if not detections:
        return {
            "provider": "yolo_cv",
            "model_version": MODEL_VERSION,
            "status": "low_confidence",
            "confidence_score": 0.0,
            "disease_name": "Gejala Tidak Terdeteksi Jelas",
            "latin_name": None,
            "category": "Perlu Foto Ulang",
            "limitations": (
                "Model Computer Vision (termasuk TTA multi-sudut) tidak mendeteksi helai daun padi atau gejala penyakit "
                "dengan tingkat keyakinan memadai (>= "
                f"{int(CONF_THRESHOLD * 100)}%)."
            ),
            "treatment_notes": "Ambil ulang foto lebih dekat (15-25 cm), pastikan cahaya cukup dan helai daun berada di tengah frame.",
            "symptoms": [
                {
                    "number": 1,
                    "title": "Objek Daun Kurang Jelas",
                    "description": "Jarak kamera terlalu jauh, buram, atau jenis tanaman berada di luar cakupan model padi saat ini.",
                }
            ],
            "actions": [
                {
                    "letter": "A",
                    "title": "Foto Ulang Lebih Dekat",
                    "description": "Arahkan kamera 15-25 cm dari permukaan daun yang bergejala dengan pencahayaan alami.",
                }
            ],
            "heatmap_coords": None,
            "detections": [],
            "tta_used": tta_used,
            "similar_visual_cases": rag_engine.qdrant.search_similar_images(pil_image, limit=3),
        }

    primary = detections[0]
    stage2_cls = refine_with_stage2_classifier(pil_image, detections)
    if stage2_cls and stage2_cls["confidence"] >= 0.65 and stage2_cls["class_name"] in DISEASE_KB:
        if stage2_cls["class_name"] != primary["class_name"] and primary["confidence"] < 0.70:
            primary["class_name"] = stage2_cls["class_name"]
            primary["disease_name"] = DISEASE_KB[stage2_cls["class_name"]].get("disease_name", stage2_cls["class_name"])
            blended = round((primary["confidence"] * 0.45) + (stage2_cls["confidence"] * 0.55), 4)
            primary["confidence"] = blended
            primary["label"] = f"{primary['disease_name']} ({round(blended * 100)}%)"

    primary_key = primary["class_name"]
    kb = DISEASE_KB.get(primary_key, {})
    lesion_count = len(detections)
    affected_area_pct = round(min(100.0, total_box_area_ratio * 100.0), 1)
    severity = classify_severity(lesion_count, affected_area_pct, primary_key)

    telemetry = {
        "leaf_moisture": leaf_moisture,
        "ambient_temp": ambient_temp,
        "air_humidity": air_humidity,
        "block_name": block_name,
    }

    rag_docs: List[Dict[str, Any]] = []
    rag_graph: Dict[str, Any] = {}
    if ENABLE_QDRANT_RAG:
        rag_query = f"{primary_key} {kb.get('disease_name', '')} keparahan {severity} kelembapan pengendalian"
        rag_rich = rag_engine.retrieve_rich(
            query=rag_query,
            disease_key=primary_key,
            crop="padi",
            telemetry=telemetry,
            top_k=3,
        )
        rag_docs = rag_rich["documents"]
        rag_graph = rag_rich["graph"]

    llm_result = None
    if ENABLE_OLLAMA_SYNTHESIS:
        llm_result = rag_engine.synthesize_with_ollama(
            class_key=primary_key,
            confidence=primary["confidence"],
            lesion_count=lesion_count,
            affected_area_pct=affected_area_pct,
            severity=severity,
            telemetry=telemetry,
            rag_docs=rag_docs,
            kb_fallback=kb,
            graph_context=rag_graph,
        )

    if llm_result:
        final_content = llm_result
        provider_label = "yolo_cv+ollama_rag"
        version_label = f"{MODEL_VERSION}+{llm_result.get('_llm_model', OLLAMA_MODEL)}"
    else:
        final_content = build_dynamic_fallback(
            kb=kb,
            primary_key=primary_key,
            confidence=primary["confidence"],
            lesion_count=lesion_count,
            area_pct=affected_area_pct,
            severity=severity,
            telemetry=telemetry,
        )
        provider_label = "yolo_cv+rag" if ENABLE_QDRANT_RAG else "yolo_cv"
        version_label = MODEL_VERSION

    other_classes = sorted(
        {
            d["disease_name"]
            for d in detections[1:]
            if d["class_name"] != primary_key
        }
    )
    limitations = final_content.get(
        "limitations",
        "Hasil didasarkan pada deteksi visual permukaan daun oleh model YOLO.",
    )
    if other_classes:
        limitations += f" Catatan: terdeteksi pula indikasi sekunder ({', '.join(other_classes)})."

    status_value = (
        "completed"
        if (primary["confidence"] >= MIN_COMPLETED_CONF)
        else "low_confidence"
    )

    similar_cases = rag_engine.qdrant.search_similar_images(pil_image, limit=5) if ENABLE_QDRANT_RAG else []
    visual_consensus = rag_engine.qdrant.visual_knn_consensus(similar_cases, min_similarity=0.90) if ENABLE_QDRANT_RAG else None
    if visual_consensus and primary["confidence"] < 0.45:
        limitations += (
            f" Konsensus visual Qdrant ({visual_consensus['support_count']} kasus terverifikasi, "
            f"kemiripan {round(visual_consensus['avg_similarity'] * 100)}%): {visual_consensus['disease_name']}."
        )

    tinygrad_patch_pred = None
    if primary["confidence"] < 0.45 and tinygrad_patch_classifier.loaded:
        # Crop primary detection box (or use whole leaf if box is small/noisy) for TinyGrad patch check
        patch_img = pil_image
        try:
            w_img, h_img = pil_image.size
            lx = float(str(primary["left"]).rstrip("%")) / 100.0
            ty = float(str(primary["top"]).rstrip("%")) / 100.0
            bw = float(str(primary["width"]).rstrip("%")) / 100.0
            bh = float(str(primary["height"]).rstrip("%")) / 100.0
            x1, y1 = max(0, int(lx * w_img)), max(0, int(ty * h_img))
            x2, y2 = min(w_img, int((lx + bw) * w_img)), min(h_img, int((ty + bh) * h_img))
            if x2 - x1 >= 32 and y2 - y1 >= 32:
                patch_img = pil_image.crop((x1, y1, x2, y2))
        except Exception:
            patch_img = pil_image
        tinygrad_patch_pred = tinygrad_patch_classifier.predict_image(patch_img)
        if tinygrad_patch_pred:
            tg_code = tinygrad_patch_pred["class_name"]
            tg_name = DISEASE_KB.get(tg_code, {}).get("disease_name", tg_code)
            tg_conf = round(tinygrad_patch_pred["confidence"] * 100)
            limitations += f" Konfirmasi sekunder TinyGrad Patch Classifier: {tg_name} ({tg_conf}%)."

    return {
        "provider": provider_label,
        "model_version": version_label,
        "status": status_value,
        "confidence_score": primary["confidence"],
        "disease_name": final_content.get("disease_name", kb.get("disease_name", primary_key)),
        "latin_name": final_content.get("latin_name", kb.get("latin_name")),
        "category": final_content.get("category", kb.get("category", "Deteksi Computer Vision")),
        "limitations": limitations,
        "treatment_notes": final_content.get("treatment_notes"),
        "symptoms": final_content.get("symptoms", kb.get("symptoms", [])),
        "actions": final_content.get("actions", kb.get("actions", [])),
        "heatmap_coords": {
            "top": primary["top"],
            "left": primary["left"],
            "width": primary["width"],
            "height": primary["height"],
            "label": primary["label"],
        },
        "detections": detections,
        "severity": severity,
        "tta_used": tta_used,
        "gatekeeper": gate,
        "rag_sources": [d["source"] for d in rag_docs],
        "similar_visual_cases": similar_cases[:3],
        "visual_consensus": visual_consensus,
        "tinygrad_patch": tinygrad_patch_pred,
    }


def run_cv_live_frame(
    image_bytes: bytes,
    crop_id: Optional[str] = None,
    crop_name: Optional[str] = None,
) -> Dict[str, Any]:
    """Fast single-pass live camera inference (no DB write, no RAG/Ollama, no TTA)."""
    t0 = time.perf_counter()

    normalized_crop = (crop_name or "").strip().lower()
    if (normalized_crop and "padi" not in normalized_crop and "rice" not in normalized_crop) or (
        not normalized_crop and crop_id and str(crop_id).strip() == "2"
    ):
        return {
            "status": "unsupported_crop",
            "is_rice_leaf": False,
            "disease_name": None,
            "latin_name": None,
            "confidence_score": 0.0,
            "message": "Model Live Camera saat ini khusus untuk daun Padi (Fase 1).",
            "detections": [],
            "latency_ms": int((time.perf_counter() - t0) * 1000),
        }

    if not image_bytes:
        raise HTTPException(status_code=400, detail="Frame kamera kosong.")

    try:
        pil_image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Frame tidak valid: {exc}")

    quality = check_image_quality(pil_image)
    if quality["too_dark"] or quality["too_blurry"]:
        msg = "Cahaya terlalu gelap — arahkan ke area lebih terang." if quality["too_dark"] else "Kamera goyang/buram — tahan stabil."
        return {
            "status": "poor_quality",
            "is_rice_leaf": False,
            "disease_name": None,
            "latin_name": None,
            "confidence_score": 0.0,
            "message": msg,
            "detections": [],
            "latency_ms": int((time.perf_counter() - t0) * 1000),
        }

    if ENABLE_CLIP_GATEKEEPER:
        gate = leaf_gatekeeper.check(pil_image)
        if not gate["is_rice_leaf"]:
            return {
                "status": "not_rice_leaf",
                "is_rice_leaf": False,
                "disease_name": None,
                "latin_name": None,
                "confidence_score": 0.0,
                "message": gate["title"],
                "gate_reason": gate["reason"],
                "detections": [],
                "latency_ms": int((time.perf_counter() - t0) * 1000),
            }

    model = get_model()
    width, height = pil_image.size
    res = model.predict(source=pil_image, conf=CONF_THRESHOLD, iou=IOU_THRESHOLD, imgsz=640, verbose=False)[0]
    detections, _ = _extract_detections(res, width, height, flip_x=False)

    if not detections:
        return {
            "status": "no_detection",
            "is_rice_leaf": True,
            "disease_name": None,
            "latin_name": None,
            "confidence_score": 0.0,
            "message": "Daun terdeteksi — dekatkan kamera (15–25 cm) ke area bercak.",
            "detections": [],
            "latency_ms": int((time.perf_counter() - t0) * 1000),
        }

    primary = detections[0]
    stage2_cls = refine_with_stage2_classifier(pil_image, detections)
    if stage2_cls and stage2_cls["confidence"] >= 0.65 and stage2_cls["class_name"] in DISEASE_KB:
        if stage2_cls["class_name"] != primary["class_name"] and primary["confidence"] < 0.70:
            primary["class_name"] = stage2_cls["class_name"]
            primary["disease_name"] = DISEASE_KB[stage2_cls["class_name"]].get("disease_name", stage2_cls["class_name"])
            blended = round((primary["confidence"] * 0.45) + (stage2_cls["confidence"] * 0.55), 4)
            primary["confidence"] = blended
            primary["label"] = f"{primary['disease_name']} ({round(blended * 100)}%)"

    kb = DISEASE_KB.get(primary["class_name"], {})
    is_confident = primary["confidence"] >= MIN_COMPLETED_CONF
    return {
        "status": "detected" if is_confident else "low_confidence",
        "is_rice_leaf": True,
        "class_name": primary["class_name"],
        "disease_name": kb.get("disease_name", primary["disease_name"]),
        "latin_name": kb.get("latin_name"),
        "confidence_score": primary["confidence"],
        "message": (
            f"Terdeteksi: {kb.get('disease_name', primary['disease_name'])} ({round(primary['confidence'] * 100)}%)"
            if is_confident
            else "Keyakinan masih rendah — tahan kamera stabil lebih dekat."
        ),
        "detections": detections[:4],
        "model_version": MODEL_VERSION,
        "latency_ms": int((time.perf_counter() - t0) * 1000),
    }


@app.post("/predict/live")
@app.post("/api/v1/diagnoses/live")
async def predict_live(
    image: UploadFile = File(...),
    crop_id: Optional[str] = Form(None),
    crop_name: Optional[str] = Form(None),
) -> Dict[str, Any]:
    content = await image.read()
    return {"success": True, "data": run_cv_live_frame(content, crop_id=crop_id, crop_name=crop_name)}


@app.post("/predict")
async def predict(
    image: UploadFile = File(...),
    crop_id: Optional[str] = Form(None),
    crop_name: Optional[str] = Form(None),
    leaf_moisture: Optional[float] = Form(None),
    ambient_temp: Optional[float] = Form(None),
    air_humidity: Optional[float] = Form(None),
    block_name: Optional[str] = Form(None),
) -> Dict[str, Any]:
    content = await image.read()
    return run_cv_diagnosis_pipeline(
        image_bytes=content,
        crop_id=crop_id,
        crop_name=crop_name,
        leaf_moisture=leaf_moisture,
        ambient_temp=ambient_temp,
        air_humidity=air_humidity,
        block_name=block_name,
    )


# Initialize unified SQLite DB, static /storage mount, and /api/v1 router
init_db()
bind_ai_runtime(run_cv_diagnosis_pipeline, rag_engine)
STORAGE_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/storage", StaticFiles(directory=str(STORAGE_DIR)), name="storage")
app.include_router(api_v1_router)
