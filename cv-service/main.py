import io
import json
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image
from ultralytics import YOLO

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_WEIGHTS_PT = BASE_DIR / "weights" / "best.pt"
DEFAULT_WEIGHTS_ONNX = BASE_DIR / "weights" / "best.onnx"
KB_PATH = BASE_DIR / "disease_kb.json"

CONF_THRESHOLD = float(os.getenv("YOLO_CONF_THRESHOLD", "0.35"))
IOU_THRESHOLD = float(os.getenv("YOLO_IOU_THRESHOLD", "0.45"))
MODEL_VERSION = os.getenv("YOLO_MODEL_VERSION", "yolo11s-padi-v1.0.0")
MAX_IMAGE_BYTES = 5 * 1024 * 1024

app = FastAPI(
    title="AgriVision Computer Vision Service",
    description="YOLO-based plant leaf disease detection microservice for AgriVision.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def load_knowledge_base() -> Dict[str, Any]:
    if not KB_PATH.exists():
        return {}
    with open(KB_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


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


DISEASE_KB: Dict[str, Any] = load_knowledge_base()
MODEL_PATH: Optional[Path] = resolve_model_path()
MODEL: Optional[YOLO] = YOLO(str(MODEL_PATH)) if MODEL_PATH else None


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
        MODEL = YOLO(str(MODEL_PATH))
    return MODEL


@app.get("/health")
def health() -> Dict[str, Any]:
    model_loaded = MODEL is not None or resolve_model_path() is not None
    return {
        "status": "ok" if model_loaded else "waiting_for_weights",
        "model_loaded": model_loaded,
        "model_path": str(MODEL_PATH) if MODEL_PATH else None,
        "model_version": MODEL_VERSION,
        "conf_threshold": CONF_THRESHOLD,
        "classes": list(DISEASE_KB.keys()),
    }


@app.post("/predict")
async def predict(
    image: UploadFile = File(...),
    crop_id: Optional[str] = Form(None),
) -> Dict[str, Any]:
    content = await image.read()
    if not content:
        raise HTTPException(status_code=400, detail="File gambar kosong.")
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Ukuran file gambar melebihi 5MB.")

    try:
        pil_image = Image.open(io.BytesIO(content)).convert("RGB")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"File gambar tidak valid: {exc}")

    width, height = pil_image.size
    model = get_model()

    results = model.predict(
        source=pil_image,
        conf=CONF_THRESHOLD,
        iou=IOU_THRESHOLD,
        imgsz=640,
        verbose=False,
    )

    result = results[0]
    boxes = result.boxes
    names = result.names

    if boxes is None or len(boxes) == 0:
        return {
            "provider": "yolo_cv",
            "model_version": MODEL_VERSION,
            "status": "low_confidence",
            "confidence_score": 0.0,
            "disease_name": "Gejala Tidak Terdeteksi Jelas",
            "latin_name": None,
            "category": "Perlu Foto Ulang",
            "limitations": (
                "Model Computer Vision tidak mendeteksi helai daun padi atau gejala penyakit "
                "dengan tingkat keyakinan yang memadai (>= "
                f"{int(CONF_THRESHOLD * 100)}%)."
            ),
            "treatment_notes": "Ambil ulang foto lebih dekat, pastikan cahaya cukup dan helai daun berada di tengah frame.",
            "symptoms": [
                {
                    "number": 1,
                    "title": "Objek Daun Kurang Jelas",
                    "description": "Jarak kamera terlalu jauh, buram, atau pencahayaan kurang memadai.",
                }
            ],
            "actions": [
                {
                    "letter": "A",
                    "title": "Foto Ulang Lebih Dekat",
                    "description": "Arahkan kamera 15-25 cm dari permukaan daun yang bergejala dengan pencahayaan alami yang cukup.",
                }
            ],
            "heatmap_coords": None,
            "detections": [],
        }

    detections: List[Dict[str, Any]] = []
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

        label_text = kb_entry.get("disease_name", class_key)
        detections.append(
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

    detections.sort(key=lambda item: item["confidence"], reverse=True)
    primary = detections[0]
    primary_key = primary["class_name"]
    kb = DISEASE_KB.get(primary_key, {})

    other_classes = sorted(
        {
            d["disease_name"]
            for d in detections[1:]
            if d["class_name"] != primary_key
        }
    )
    limitations = kb.get(
        "limitations",
        "Hasil didasarkan pada deteksi visual permukaan daun oleh model YOLO.",
    )
    if other_classes:
        limitations += f" Catatan: terdeteksi pula indikasi sekunder ({', '.join(other_classes)})."

    return {
        "provider": "yolo_cv",
        "model_version": MODEL_VERSION,
        "status": "completed",
        "confidence_score": primary["confidence"],
        "disease_name": kb.get("disease_name", primary_key),
        "latin_name": kb.get("latin_name"),
        "category": kb.get("category", "Deteksi Computer Vision"),
        "limitations": limitations,
        "treatment_notes": kb.get("treatment_notes"),
        "symptoms": kb.get("symptoms", []),
        "actions": kb.get("actions", []),
        "heatmap_coords": {
            "top": primary["top"],
            "left": primary["left"],
            "width": primary["width"],
            "height": primary["height"],
            "label": primary["label"],
        },
        "detections": detections,
    }
