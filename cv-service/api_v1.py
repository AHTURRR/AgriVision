"""
AgriVision Unified /api/v1 Router (FastAPI)
-------------------------------------------
Drop-in replacement for the Laravel PHP backend so the entire AgriVision
application (Web PWA + Capacitor Android + AI/CV) runs on a single Python
FastAPI server without PHP or Laravel Queue Worker.
"""

from __future__ import annotations

import hashlib
import json
import secrets
import time
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, Header, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse
from PIL import Image
from pydantic import BaseModel

from app_db import (
    DIAGNOSIS_IMAGES_DIR,
    STORAGE_DIR,
    create_token,
    get_conn,
    get_user_by_token,
    hash_password,
    revoke_token,
    serialize_diagnosis,
    utc_now_iso,
    verify_password,
)

# Registered at startup by main.py to avoid circular imports
_CV_PIPELINE_FN: Optional[Callable[..., Dict[str, Any]]] = None
_RAG_ENGINE_REF: Any = None


def bind_ai_runtime(pipeline_fn: Callable[..., Dict[str, Any]], rag_engine_ref: Any) -> None:
    global _CV_PIPELINE_FN, _RAG_ENGINE_REF
    _CV_PIPELINE_FN = pipeline_fn
    _RAG_ENGINE_REF = rag_engine_ref


router = APIRouter(prefix="/api/v1", tags=["AgriVision Unified API v1"])


# ---------------------------------------------------------------------------
# Auth helpers
# ---------------------------------------------------------------------------

def _extract_bearer(authorization: Optional[str] = Header(None)) -> Optional[str]:
    if not authorization:
        return None
    parts = authorization.split(" ", 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return None


def get_current_user(token: Optional[str] = Depends(_extract_bearer)) -> Dict[str, Any]:
    user = get_user_by_token(token)
    if not user:
        raise HTTPException(status_code=401, detail="Unauthenticated.")
    return user


def get_optional_user(token: Optional[str] = Depends(_extract_bearer)) -> Dict[str, Any]:
    user = get_user_by_token(token)
    if user:
        return user
    with get_conn() as conn:
        row = conn.execute(
            "SELECT id, name, email, role, location, farm_name, created_at, updated_at FROM users WHERE email = 'demo@agrivision.test'"
        ).fetchone()
        if row:
            return dict(row)
        row = conn.execute(
            "SELECT id, name, email, role, location, farm_name, created_at, updated_at FROM users ORDER BY id ASC LIMIT 1"
        ).fetchone()
        if row:
            return dict(row)
    raise HTTPException(status_code=401, detail="Unauthenticated.")


def _ensure_user_farm(user: Dict[str, Any]) -> Dict[str, Any]:
    now = utc_now_iso()
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM farms WHERE user_id = ?", (user["id"],)).fetchone()
        if row:
            return dict(row)
        cur = conn.execute(
            "INSERT INTO farms (user_id, name, location, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
            (user["id"], user.get("farm_name") or f"Lahan {user['name']}", user.get("location") or "", now, now),
        )
        farm_id = cur.lastrowid
        conn.execute(
            "INSERT INTO farm_blocks (farm_id, name, crop_type, area_hectares, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
            (farm_id, "Petak Utama A1", "Padi", 1.0, now, now),
        )
        row = conn.execute("SELECT * FROM farms WHERE id = ?", (farm_id,)).fetchone()
        return dict(row)


# ---------------------------------------------------------------------------
# Request schemas
# ---------------------------------------------------------------------------

class LoginRequest(BaseModel):
    email: str
    password: str


class RegisterRequest(BaseModel):
    name: str
    email: str
    password: str
    password_confirmation: Optional[str] = None
    role: str = "farmer"
    location: Optional[str] = None
    farm_name: Optional[str] = None


class VerifyDiagnosisRequest(BaseModel):
    status: str
    note: Optional[str] = None


class UpdateFarmRequest(BaseModel):
    name: Optional[str] = None
    farm_name: Optional[str] = None
    location: Optional[str] = None
    role: Optional[str] = None


class CreateBlockRequest(BaseModel):
    name: str
    crop_type: str = "Padi"
    area_hectares: float = 1.0


class TelemetryReadingItem(BaseModel):
    sensor_type: str
    value: float
    unit: str
    measured_at: str


class ImportTelemetryRequest(BaseModel):
    block_id: int
    readings: List[TelemetryReadingItem]


class CreateDeviceRequest(BaseModel):
    farm_block_id: int
    name: str


class UpdateDeviceRequest(BaseModel):
    name: Optional[str] = None
    enabled: Optional[bool] = None


class AgentChatRequest(BaseModel):
    message: str
    diagnosis_id: Optional[int] = None
    preferred_tone: str = "petani"
    history: List[Dict[str, str]] = []


# ---------------------------------------------------------------------------
# Auth Endpoints
# ---------------------------------------------------------------------------

@router.post("/auth/register", status_code=201)
def auth_register(payload: RegisterRequest) -> Dict[str, Any]:
    if payload.password_confirmation is not None and payload.password != payload.password_confirmation:
        raise HTTPException(status_code=422, detail="Konfirmasi kata sandi tidak cocok.")
    if len(payload.password) < 6:
        raise HTTPException(status_code=422, detail="Kata sandi minimal 6 karakter.")

    email = payload.email.strip().lower()
    now = utc_now_iso()
    with get_conn() as conn:
        if conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone():
            raise HTTPException(status_code=422, detail="Email sudah terdaftar.")
        cur = conn.execute(
            """INSERT INTO users (name, email, password_hash, role, location, farm_name, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                payload.name.strip(),
                email,
                hash_password(payload.password),
                payload.role or "farmer",
                payload.location,
                payload.farm_name or f"Lahan {payload.name.strip()}",
                now,
                now,
            ),
        )
        uid = cur.lastrowid
        user = dict(
            conn.execute(
                "SELECT id, name, email, role, location, farm_name, created_at, updated_at FROM users WHERE id = ?",
                (uid,),
            ).fetchone()
        )
    _ensure_user_farm(user)
    token = create_token(user["id"])
    return {
        "success": True,
        "message": "Registrasi berhasil.",
        "data": {"user": user, "access_token": token, "token_type": "Bearer"},
    }


@router.post("/auth/login")
def auth_login(payload: LoginRequest) -> Dict[str, Any]:
    email = payload.email.strip().lower()
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    if not row or not verify_password(payload.password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Email atau kata sandi salah.")
    user = {k: row[k] for k in ("id", "name", "email", "role", "location", "farm_name", "created_at", "updated_at")}
    token = create_token(user["id"])
    return {
        "success": True,
        "message": "Login berhasil.",
        "data": {"user": user, "access_token": token, "token_type": "Bearer"},
    }


@router.get("/auth/me")
def auth_me(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    return {"success": True, "data": user}


@router.post("/auth/logout")
def auth_logout(token: Optional[str] = Depends(_extract_bearer)) -> Dict[str, Any]:
    revoke_token(token)
    return {"success": True, "message": "Logout berhasil."}


# ---------------------------------------------------------------------------
# Crops & Dashboard
# ---------------------------------------------------------------------------

@router.get("/crops")
def list_crops() -> Dict[str, Any]:
    with get_conn() as conn:
        rows = conn.execute("SELECT id, name, latin_name, type FROM crops ORDER BY id ASC").fetchall()
    return {"success": True, "data": [dict(r) for r in rows]}


@router.get("/dashboard")
def dashboard_summary(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        total_scans = conn.execute("SELECT COUNT(*) FROM diagnoses WHERE user_id = ?", (user["id"],)).fetchone()[0]
        verified_diagnoses = conn.execute(
            """SELECT COUNT(DISTINCT d.id) FROM diagnoses d
               JOIN diagnosis_verifications v ON v.diagnosis_id = d.id
               WHERE d.user_id = ?""",
            (user["id"],),
        ).fetchone()[0]
        recent_rows = conn.execute(
            "SELECT * FROM diagnoses WHERE user_id = ? ORDER BY id DESC LIMIT 5",
            (user["id"],),
        ).fetchall()
        recent = [serialize_diagnosis(r, conn) for r in recent_rows]

    diseased_recent = [
        d for d in recent
        if d["status"] == "completed" and "sehat" not in (d.get("disease_name") or "").lower()
    ]
    if len(diseased_recent) >= 3:
        level, trend = "high", "increasing"
        msg = "Terdeteksi beberapa indikasi penyakit daun pada pemindaian terbaru. Lakukan inspeksi lapangan segera."
    elif len(diseased_recent) >= 1:
        level, trend = "moderate", "stable"
        msg = "Ditemukan indikasi gejala ringan-sedang. Pantau penyebaran pada rumpun sekitar secara berkala."
    else:
        level, trend = "low", "stable"
        msg = "Kondisi tanaman terpantau stabil. Lanjutkan pemantauan rutin mingguan."

    return {
        "success": True,
        "data": {
            "total_scans": total_scans,
            "verified_diagnoses": verified_diagnoses,
            "recent_diagnoses": recent,
            "risk_summary": {"level": level, "trend": trend, "message": msg},
        },
    }


# ---------------------------------------------------------------------------
# Diagnoses (Async via FastAPI BackgroundTasks -> direct in-process YOLO CV)
# ---------------------------------------------------------------------------

def _process_diagnosis_bg(
    diagnosis_id: int,
    image_file_path: Path,
    crop_id: Optional[int],
    crop_name: Optional[str],
    farm_block_id: Optional[int],
) -> None:
    now = utc_now_iso()
    with get_conn() as conn:
        conn.execute("UPDATE diagnoses SET status = 'processing', updated_at = ? WHERE id = ?", (now, diagnosis_id))

    if _CV_PIPELINE_FN is None:
        with get_conn() as conn:
            conn.execute(
                "UPDATE diagnoses SET status = 'failed', limitations = ?, updated_at = ? WHERE id = ?",
                ("Pipeline CV belum terinisialisasi.", utc_now_iso(), diagnosis_id),
            )
        return

    telemetry: Dict[str, Any] = {}
    if farm_block_id:
        with get_conn() as conn:
            block = conn.execute("SELECT name FROM farm_blocks WHERE id = ?", (farm_block_id,)).fetchone()
            if block:
                telemetry["block_name"] = block["name"]
            for stype, key in [("leaf_moisture", "leaf_moisture"), ("temperature", "ambient_temp"), ("humidity", "air_humidity")]:
                trow = conn.execute(
                    "SELECT value FROM sensor_telemetries WHERE farm_block_id = ? AND sensor_type = ? ORDER BY measured_at DESC LIMIT 1",
                    (farm_block_id, stype),
                ).fetchone()
                if trow:
                    telemetry[key] = float(trow["value"])

    t0 = time.perf_counter()
    try:
        image_bytes = image_file_path.read_bytes()
        result = _CV_PIPELINE_FN(
            image_bytes=image_bytes,
            crop_id=str(crop_id) if crop_id is not None else None,
            crop_name=crop_name,
            leaf_moisture=telemetry.get("leaf_moisture"),
            ambient_temp=telemetry.get("ambient_temp"),
            air_humidity=telemetry.get("air_humidity"),
            block_name=telemetry.get("block_name"),
        )
        elapsed_ms = int((time.perf_counter() - t0) * 1000)

        with get_conn() as conn:
            conn.execute(
                """UPDATE diagnoses SET
                   status = ?, ai_model_version = ?, ai_provider = ?, processing_time_ms = ?,
                   confidence_score = ?, disease_name = ?, latin_name = ?, category = ?,
                   limitations = ?, treatment_notes = ?, heatmap_coords = ?, detections = ?,
                   symptoms = ?, actions = ?, updated_at = ?
                   WHERE id = ?""",
                (
                    result.get("status", "completed"),
                    result.get("model_version"),
                    result.get("provider", "yolo_cv"),
                    elapsed_ms,
                    float(result.get("confidence_score") or 0.0),
                    result.get("disease_name"),
                    result.get("latin_name"),
                    result.get("category"),
                    result.get("limitations"),
                    result.get("treatment_notes"),
                    json.dumps(result.get("heatmap_coords"), ensure_ascii=False) if result.get("heatmap_coords") else None,
                    json.dumps(result.get("detections") or [], ensure_ascii=False),
                    json.dumps(result.get("symptoms") or [], ensure_ascii=False),
                    json.dumps(result.get("actions") or [], ensure_ascii=False),
                    utc_now_iso(),
                    diagnosis_id,
                ),
            )
    except Exception as exc:
        with get_conn() as conn:
            conn.execute(
                "UPDATE diagnoses SET status = 'failed', limitations = ?, updated_at = ? WHERE id = ?",
                (f"Gagal memproses diagnosis: {exc}", utc_now_iso(), diagnosis_id),
            )


@router.get("/diagnoses")
def list_diagnoses(
    status: Optional[str] = Query(None),
    block_id: Optional[int] = Query(None),
    per_page: int = Query(20, ge=1, le=100),
    user: Dict[str, Any] = Depends(get_optional_user),
) -> Dict[str, Any]:
    clauses = ["user_id = ?"]
    params: List[Any] = [user["id"]]
    if status:
        clauses.append("status = ?")
        params.append(status)
    if block_id:
        clauses.append("farm_block_id = ?")
        params.append(block_id)

    where_sql = " AND ".join(clauses)
    with get_conn() as conn:
        rows = conn.execute(
            f"SELECT * FROM diagnoses WHERE {where_sql} ORDER BY id DESC LIMIT ?",
            (*params, per_page),
        ).fetchall()
        items = [serialize_diagnosis(r, conn) for r in rows]
    return {"success": True, "data": {"data": items, "total": len(items)}}


@router.post("/diagnoses", status_code=202)
async def create_diagnosis(
    background_tasks: BackgroundTasks,
    image: UploadFile = File(...),
    farm_block_id: Optional[int] = Form(None),
    crop_id: Optional[int] = Form(None),
    user: Dict[str, Any] = Depends(get_optional_user),
) -> Dict[str, Any]:
    content = await image.read()
    if not content:
        raise HTTPException(status_code=422, detail="File gambar tidak boleh kosong.")
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(status_code=422, detail="Ukuran file gambar maksimal 5MB.")

    ext = Path(image.filename or "leaf.jpg").suffix.lower()
    if ext not in {".jpg", ".jpeg", ".png", ".webp"}:
        ext = ".jpg"

    DIAGNOSIS_IMAGES_DIR.mkdir(parents=True, exist_ok=True)
    stored_name = f"{secrets.token_hex(16)}{ext}"
    rel_path = f"diagnoses_images/{stored_name}"
    abs_path = STORAGE_DIR / rel_path
    abs_path.write_bytes(content)

    now = utc_now_iso()
    crop_name = None
    with get_conn() as conn:
        if crop_id is not None:
            crow = conn.execute("SELECT name FROM crops WHERE id = ?", (crop_id,)).fetchone()
            if crow:
                crop_name = crow["name"]
        cur = conn.execute(
            """INSERT INTO diagnoses
               (user_id, farm_block_id, crop_id, status, image_path, image_original_name, image_mime_type, image_file_size, created_at, updated_at)
               VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?)""",
            (
                user["id"],
                farm_block_id,
                crop_id,
                rel_path,
                image.filename or stored_name,
                image.content_type or "image/jpeg",
                len(content),
                now,
                now,
            ),
        )
        diag_id = cur.lastrowid
        row = conn.execute("SELECT * FROM diagnoses WHERE id = ?", (diag_id,)).fetchone()
        data = serialize_diagnosis(row, conn)

    background_tasks.add_task(_process_diagnosis_bg, diag_id, abs_path, crop_id, crop_name, farm_block_id)
    return {"success": True, "message": "Image uploaded and diagnosis started.", "data": data}


@router.get("/diagnoses/{diagnosis_id}")
def show_diagnosis(diagnosis_id: int, user: Dict[str, Any] = Depends(get_optional_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM diagnoses WHERE id = ?", (diagnosis_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Diagnosis tidak ditemukan.")
        if row["user_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="Unauthorized")
        return {"success": True, "data": serialize_diagnosis(row, conn)}


@router.get("/diagnoses/{diagnosis_id}/status")
def diagnosis_status(diagnosis_id: int, user: Dict[str, Any] = Depends(get_optional_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute("SELECT id, user_id, status FROM diagnoses WHERE id = ?", (diagnosis_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Diagnosis tidak ditemukan.")
        if row["user_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="Unauthorized")
        return {"success": True, "data": {"id": row["id"], "status": row["status"]}}


@router.post("/diagnoses/{diagnosis_id}/verify")
def verify_diagnosis(
    diagnosis_id: int,
    payload: VerifyDiagnosisRequest,
    user: Dict[str, Any] = Depends(get_optional_user),
) -> Dict[str, Any]:
    if payload.status not in {"confirmed", "uncertain", "different"}:
        raise HTTPException(status_code=422, detail="Status verifikasi tidak valid.")

    now = utc_now_iso()
    with get_conn() as conn:
        diag = conn.execute("SELECT * FROM diagnoses WHERE id = ?", (diagnosis_id,)).fetchone()
        if not diag:
            raise HTTPException(status_code=404, detail="Diagnosis tidak ditemukan.")
        if diag["user_id"] != user["id"]:
            raise HTTPException(status_code=403, detail="Unauthorized")

        cur = conn.execute(
            "INSERT INTO diagnosis_verifications (diagnosis_id, user_id, status, note, created_at) VALUES (?, ?, ?, ?, ?)",
            (diagnosis_id, user["id"], payload.status, payload.note, now),
        )
        ver = dict(conn.execute("SELECT * FROM diagnosis_verifications WHERE id = ?", (cur.lastrowid,)).fetchone())

    # Active Learning: index confirmed diagnosis into local Qdrant visual store
    if payload.status == "confirmed" and _RAG_ENGINE_REF is not None and diag["image_path"]:
        img_file = STORAGE_DIR / diag["image_path"]
        if img_file.exists():
            try:
                pil_img = Image.open(img_file).convert("RGB")
                dets = json.loads(diag["detections"] or "[]")
                disease_code = dets[0]["class_name"] if dets else "unknown"
                _RAG_ENGINE_REF.qdrant.upsert_verified_visual_case(
                    pil_img,
                    diagnosis_id=diagnosis_id,
                    disease_code=disease_code,
                    disease_name=diag["disease_name"] or disease_code,
                    filename=img_file.name,
                    notes=payload.note or "",
                )
            except Exception:
                pass

    return {"success": True, "message": "Verification saved.", "data": ver}


# ---------------------------------------------------------------------------
# Education Modules
# ---------------------------------------------------------------------------

def _serialize_education(row: Any) -> Dict[str, Any]:
    d = dict(row)
    try:
        content = json.loads(d["content"])
    except Exception:
        content = [d["content"]]
    return {
        "id": str(d["id"]),
        "title": d["title"],
        "summary": d["summary"],
        "content": content,
        "readingTime": d["reading_time"],
        "reading_time": d["reading_time"],
        "image": d["image"],
        "category": d["category"],
        "badge": d["badge"],
        "badgeColor": d["badge_color"],
        "badge_color": d["badge_color"],
        "icon": d["icon"],
        "tag": d["tag"],
        "tagIcon": d["tag_icon"],
        "tag_icon": d["tag_icon"],
        "published_at": d["published_at"],
    }


@router.get("/education")
def list_education() -> Dict[str, Any]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM education_modules WHERE status = 'published' ORDER BY id ASC").fetchall()
    return {"success": True, "data": [_serialize_education(r) for r in rows]}


@router.get("/education/{module_id}")
def show_education(module_id: int) -> Dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM education_modules WHERE id = ?", (module_id,)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Modul edukasi tidak ditemukan.")
    return {"success": True, "data": _serialize_education(row)}


# ---------------------------------------------------------------------------
# Farm, Blocks, Telemetry & Devices
# ---------------------------------------------------------------------------

@router.get("/farm")
def get_farm(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    return {"success": True, "data": _ensure_user_farm(user)}


@router.put("/farm")
def update_farm(payload: UpdateFarmRequest, user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    farm = _ensure_user_farm(user)
    new_name = payload.name or payload.farm_name or farm["name"]
    new_loc = payload.location if payload.location is not None else farm["location"]
    now = utc_now_iso()
    with get_conn() as conn:
        conn.execute("UPDATE farms SET name = ?, location = ?, updated_at = ? WHERE id = ?", (new_name, new_loc, now, farm["id"]))
        conn.execute(
            "UPDATE users SET farm_name = ?, location = ?, role = COALESCE(?, role), updated_at = ? WHERE id = ?",
            (new_name, new_loc, payload.role, now, user["id"]),
        )
        updated = dict(conn.execute("SELECT * FROM farms WHERE id = ?", (farm["id"],)).fetchone())
    return {"success": True, "data": updated}


@router.get("/farm/blocks")
def list_blocks(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    farm = _ensure_user_farm(user)
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM farm_blocks WHERE farm_id = ? ORDER BY id ASC", (farm["id"],)).fetchall()
    return {"success": True, "data": [dict(r) for r in rows]}


@router.post("/farm/blocks", status_code=201)
def create_block(payload: CreateBlockRequest, user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    farm = _ensure_user_farm(user)
    now = utc_now_iso()
    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO farm_blocks (farm_id, name, crop_type, area_hectares, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
            (farm["id"], payload.name.strip(), payload.crop_type, payload.area_hectares, now, now),
        )
        row = conn.execute("SELECT * FROM farm_blocks WHERE id = ?", (cur.lastrowid,)).fetchone()
    return {"success": True, "data": dict(row)}


@router.delete("/farm/blocks/{block_id}")
def delete_block(block_id: int, user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    farm = _ensure_user_farm(user)
    with get_conn() as conn:
        conn.execute("DELETE FROM farm_blocks WHERE id = ? AND farm_id = ?", (block_id, farm["id"]))
    return {"success": True, "message": "Blok lahan dihapus."}


@router.get("/telemetry")
def list_telemetry(block_id: Optional[int] = Query(None), user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    farm = _ensure_user_farm(user)
    with get_conn() as conn:
        if block_id:
            rows = conn.execute(
                """SELECT t.* FROM sensor_telemetries t
                   JOIN farm_blocks b ON b.id = t.farm_block_id
                   WHERE b.farm_id = ? AND t.farm_block_id = ?
                   ORDER BY t.measured_at DESC LIMIT 200""",
                (farm["id"], block_id),
            ).fetchall()
        else:
            rows = conn.execute(
                """SELECT t.* FROM sensor_telemetries t
                   JOIN farm_blocks b ON b.id = t.farm_block_id
                   WHERE b.farm_id = ?
                   ORDER BY t.measured_at DESC LIMIT 200""",
                (farm["id"],),
            ).fetchall()
    return {"success": True, "data": [dict(r) for r in rows]}


@router.get("/telemetry/latest")
def latest_telemetry(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    farm = _ensure_user_farm(user)
    with get_conn() as conn:
        rows = conn.execute(
            """SELECT t.* FROM sensor_telemetries t
               JOIN farm_blocks b ON b.id = t.farm_block_id
               WHERE b.farm_id = ?
               ORDER BY t.measured_at DESC LIMIT 10""",
            (farm["id"],),
        ).fetchall()
    return {"success": True, "data": [dict(r) for r in rows]}


@router.post("/telemetry/import")
def import_telemetry(payload: ImportTelemetryRequest, user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    now = utc_now_iso()
    with get_conn() as conn:
        for r in payload.readings:
            conn.execute(
                """INSERT INTO sensor_telemetries (farm_block_id, sensor_type, value, unit, measured_at, created_at)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (payload.block_id, r.sensor_type, r.value, r.unit, r.measured_at, now),
            )
    return {"success": True, "imported": len(payload.readings)}


@router.get("/devices")
def list_devices(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT id, farm_block_id, name, enabled, last_seen_at, created_at FROM devices WHERE user_id = ? ORDER BY id DESC",
            (user["id"],),
        ).fetchall()
    return {"success": True, "data": [{**dict(r), "enabled": bool(r["enabled"])} for r in rows]}


@router.post("/devices", status_code=201)
def create_device(payload: CreateDeviceRequest, user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    raw_token = f"agri_dev_{secrets.token_hex(16)}"
    thash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    now = utc_now_iso()
    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO devices (user_id, farm_block_id, name, token_hash, enabled, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)",
            (user["id"], payload.farm_block_id, payload.name.strip(), thash, now, now),
        )
        row = dict(
            conn.execute(
                "SELECT id, farm_block_id, name, enabled, last_seen_at, created_at FROM devices WHERE id = ?",
                (cur.lastrowid,),
            ).fetchone()
        )
    row["enabled"] = bool(row["enabled"])
    return {"success": True, "data": row, "device_token": raw_token, "message": "Perangkat IoT berhasil didaftarkan."}


@router.patch("/devices/{device_id}")
def update_device(device_id: int, payload: UpdateDeviceRequest, user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    now = utc_now_iso()
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM devices WHERE id = ? AND user_id = ?", (device_id, user["id"])).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Perangkat tidak ditemukan.")
        new_name = payload.name.strip() if payload.name is not None else row["name"]
        new_enabled = int(payload.enabled) if payload.enabled is not None else row["enabled"]
        conn.execute(
            "UPDATE devices SET name = ?, enabled = ?, updated_at = ? WHERE id = ?",
            (new_name, new_enabled, now, device_id),
        )
        updated = dict(
            conn.execute(
                "SELECT id, farm_block_id, name, enabled, last_seen_at, created_at FROM devices WHERE id = ?",
                (device_id,),
            ).fetchone()
        )
    updated["enabled"] = bool(updated["enabled"])
    return {"success": True, "data": updated}


# ---------------------------------------------------------------------------
# AI Agronomy Agent Chat (Local RAG + Ollama / Knowledge Fallback)
# ---------------------------------------------------------------------------

def _build_agent_reply(payload: AgentChatRequest, user: Dict[str, Any]) -> Dict[str, Any]:
    disease_key = None
    context_used: Dict[str, Any] = {}
    if payload.diagnosis_id:
        with get_conn() as conn:
            drow = conn.execute("SELECT * FROM diagnoses WHERE id = ?", (payload.diagnosis_id,)).fetchone()
            if drow:
                dets = json.loads(drow["detections"] or "[]")
                disease_key = dets[0]["class_name"] if dets else None
                context_used["diagnosis"] = {
                    "id": drow["id"],
                    "disease_name": drow["disease_name"],
                    "confidence_score": drow["confidence_score"],
                }

    docs = []
    if _RAG_ENGINE_REF is not None:
        rich = _RAG_ENGINE_REF.retrieve_rich(query=payload.message, disease_key=disease_key, crop="padi", top_k=3)
        docs = rich.get("documents", [])
        context_used["rag_sources"] = [d.get("source") for d in docs]

    if docs:
        snippets = "\n\n".join(f"- **{d.get('title', 'Referensi')}**: {d.get('content', '')[:320]}" for d in docs[:3])
        reply = (
            f"Berdasarkan referensi agronomi AgriVision:\n\n{snippets}\n\n"
            "Saran praktis: lakukan pengecekan 5–10 rumpun di sekitar area bergejala dan sesuaikan dosis perlakuan dengan rekomendasi PPL setempat."
        )
    else:
        reply = (
            "Saya siap membantu analisis gejala daun padi, pencegahan penyakit (Blas, Kresek, Bercak Cokelat, Tungro), "
            "serta manajemen pemupukan dan pengairan. Coba tanyakan gejala spesifik yang Anda lihat di sawah."
        )

    suggestions = [
        "Bagaimana cara mengendalikan penyakit ini tanpa fungisida kimia berlebih?",
        "Apakah pemupukan Urea perlu dikurangi saat gejala muncul?",
        "Bagaimana langkah pencegahan agar tidak menular ke petak sebelah?",
    ]
    return {
        "reply": reply,
        "mode": "local_knowledge",
        "model": "agrivision-rag-local",
        "context_used": context_used,
        "suggestions": suggestions,
    }


@router.get("/agent/suggestions")
def agent_suggestions() -> Dict[str, Any]:
    return {
        "success": True,
        "data": [
            "Bagaimana ciri khas Blas Daun Padi dibanding Bercak Cokelat?",
            "Apa langkah pertama jika muncul gejala Kresek di petak sawah?",
            "Kenapa Tungro tidak boleh disemprot fungisida?",
        ],
    }


@router.post("/agent/chat")
def agent_chat(payload: AgentChatRequest, user: Dict[str, Any] = Depends(get_optional_user)) -> Dict[str, Any]:
    return {"success": True, "data": _build_agent_reply(payload, user)}


@router.post("/agent/chat/stream")
def agent_chat_stream(payload: AgentChatRequest, user: Dict[str, Any] = Depends(get_optional_user)) -> StreamingResponse:
    result = _build_agent_reply(payload, user)

    def event_gen():
        words = result["reply"].split(" ")
        for i in range(0, len(words), 6):
            chunk = " ".join(words[i : i + 6]) + (" " if i + 6 < len(words) else "")
            yield f"event: delta\ndata: {json.dumps({'delta': chunk}, ensure_ascii=False)}\n\n"
        yield f"event: done\ndata: {json.dumps(result, ensure_ascii=False)}\n\n"

    return StreamingResponse(event_gen(), media_type="text/event-stream")
