"""
AgriVision Unified SQLite Database Layer (FastAPI Backend)
----------------------------------------------------------
Replaces Laravel SQLite migrations & models so AgriVision runs on a single
Python FastAPI server (Auth, Crops, Farms, Blocks, Diagnoses, Education,
Telemetry, Devices, and AI/CV inference).
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = Path(os.getenv("AGRIVISION_DB_PATH", str(BASE_DIR / "agrivision.db")))
STORAGE_DIR = BASE_DIR / "storage"
DIAGNOSIS_IMAGES_DIR = STORAGE_DIR / "diagnoses_images"


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000000Z")


def hash_password(password: str, salt: Optional[str] = None) -> str:
    salt_hex = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), 120_000)
    return f"pbkdf2_sha256${salt_hex}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, salt_hex, expected_hex = stored_hash.split("$", 2)
        if scheme != "pbkdf2_sha256":
            return False
        actual = hash_password(password, salt=salt_hex).split("$", 2)[2]
        return hmac.compare_digest(actual, expected_hex)
    except Exception:
        return False


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db() -> None:
    DIAGNOSIS_IMAGES_DIR.mkdir(parents=True, exist_ok=True)
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'farmer',
                location TEXT,
                farm_name TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS auth_tokens (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                token_hash TEXT NOT NULL UNIQUE,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS crops (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                latin_name TEXT,
                type TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS farms (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
                name TEXT NOT NULL,
                location TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS farm_blocks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                farm_id INTEGER NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
                name TEXT NOT NULL,
                crop_type TEXT DEFAULT 'Padi',
                area_hectares REAL DEFAULT 1.0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS diagnoses (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                farm_block_id INTEGER REFERENCES farm_blocks(id) ON DELETE SET NULL,
                crop_id INTEGER REFERENCES crops(id) ON DELETE SET NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                ai_model_version TEXT,
                ai_provider TEXT,
                processing_time_ms INTEGER,
                confidence_score REAL,
                disease_name TEXT,
                latin_name TEXT,
                category TEXT,
                limitations TEXT,
                treatment_notes TEXT,
                heatmap_coords TEXT,
                detections TEXT,
                symptoms TEXT,
                actions TEXT,
                image_path TEXT,
                image_original_name TEXT,
                image_mime_type TEXT,
                image_file_size INTEGER,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS diagnosis_verifications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                diagnosis_id INTEGER NOT NULL REFERENCES diagnoses(id) ON DELETE CASCADE,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                status TEXT NOT NULL,
                note TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS education_modules (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL UNIQUE,
                summary TEXT NOT NULL,
                content TEXT NOT NULL,
                reading_time TEXT DEFAULT '4 min',
                image TEXT,
                category TEXT DEFAULT 'Padi & Pangan',
                badge TEXT DEFAULT 'Patologi Padi',
                badge_color TEXT DEFAULT 'secondary',
                icon TEXT DEFAULT 'grass',
                tag TEXT,
                tag_icon TEXT DEFAULT 'bug_report',
                status TEXT DEFAULT 'published',
                published_at TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sensor_telemetries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                farm_block_id INTEGER NOT NULL REFERENCES farm_blocks(id) ON DELETE CASCADE,
                sensor_type TEXT NOT NULL,
                value REAL NOT NULL,
                unit TEXT NOT NULL,
                measured_at TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS devices (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                farm_block_id INTEGER NOT NULL REFERENCES farm_blocks(id) ON DELETE CASCADE,
                name TEXT NOT NULL,
                token_hash TEXT NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 1,
                last_seen_at TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            """
        )
    seed_defaults()


def seed_defaults() -> None:
    now = utc_now_iso()
    with get_conn() as conn:
        # Seed crops
        crops = [
            ("Padi", "Oryza sativa", "Pangan (Prioritas YOLO v1)"),
            ("Cabai", "Capsicum annuum", "Hortikultura (Fase 2)"),
        ]
        for name, latin, ctype in crops:
            conn.execute(
                "INSERT OR IGNORE INTO crops (name, latin_name, type, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
                (name, latin, ctype, now, now),
            )

        # Seed demo users
        demo_users = [
            ("Demo Farmer", "demo@agrivision.test", "password", "farmer", "Karawang, Jawa Barat", "Lahan Padi Blok A"),
            ("Test User", "test@example.com", "password", "farmer", "Subang, Jawa Barat", "Sawah Percobaan"),
        ]
        for name, email, pw, role, loc, fname in demo_users:
            existing = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
            if not existing:
                cur = conn.execute(
                    """INSERT INTO users (name, email, password_hash, role, location, farm_name, created_at, updated_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                    (name, email, hash_password(pw), role, loc, fname, now, now),
                )
                uid = cur.lastrowid
                fcur = conn.execute(
                    "INSERT INTO farms (user_id, name, location, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
                    (uid, fname, loc, now, now),
                )
                conn.execute(
                    "INSERT INTO farm_blocks (farm_id, name, crop_type, area_hectares, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
                    (fcur.lastrowid, "Petak Utama A1", "Padi", 1.5, now, now),
                )

        # Seed education modules (aligned with Rice + Chili roadmap)
        modules = [
            (
                "Panduan Deteksi & Pengendalian Blas Daun Padi",
                "Blas (Pyricularia oryzae) membentuk bercak belah ketupat abu-abu yang cepat menyebar saat kelembapan tinggi.",
                json.dumps([
                    "Penyakit blas disebabkan oleh jamur Pyricularia oryzae (Magnaporthe oryzae) dengan ciri khas bercak berbentuk belah ketupat/mata berpusat abu-abu dan tepian cokelat.",
                    "Hindari pemupukan Nitrogen (Urea) berlebih karena membuat jaringan daun lunak dan sangat rentan terinfeksi spora jamur.",
                    "Gunakan benih tahan, atur jarak tanam Jajar Legowo, dan pertimbangkan rotasi fungisida berbahan aktif Trisiklazol atau Azoksistrobin sesuai rekomendasi PPL.",
                ], ensure_ascii=False),
                "4 min",
                "https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=600&q=80",
                "Padi & Pangan",
                "Jamur Padi",
                "error",
                "grass",
                "Blas Daun",
                "bug_report",
            ),
            (
                "Pengendalian Hawar Daun Bakteri (Kresek) Pada Padi Sawah",
                "Penyakit kresek akibat Xanthomonas oryzae dapat menyebabkan daun mengering seperti tersiram air panas.",
                json.dumps([
                    "Hawar daun bakteri disebabkan oleh Xanthomonas oryzae yang menginfeksi melalui luka daun atau hidatoda saat hujan disertai angin kencang.",
                    "Gejala khas berupa garis basah di tepi daun yang menguning lalu mengering ke arah pangkal daun.",
                    "Terapkan pengairan berselang (intermittent irrigation) dan aplikasi agens hayati Paenibacillus polymyxa atau Corynebacterium untuk menekan populasi bakteri.",
                ], ensure_ascii=False),
                "5 min",
                "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=600&q=80",
                "Padi & Pangan",
                "Bakteri Daun",
                "tertiary",
                "grain",
                "Hawar Bakteri",
                "warning",
            ),
            (
                "Deteksi & Pengendalian Bercak Daun Cokelat Padi",
                "Bercak daun cokelat (Bipolaris oryzae) sering muncul pada lahan yang kekurangan unsur Kalium (K).",
                json.dumps([
                    "Bercak daun cokelat disebabkan jamur Bipolaris oryzae dengan bintik oval cokelat tua berukuran 2-5 mm dikelilingi halo kekuningan.",
                    "Perbaiki keseimbangan hara melalui pemupukan Kalium (KCL) berimbang dan jaga drainase petak sawah.",
                    "Lakukan sanitasi sisa jerami terinfeksi setelah panen untuk memutus sumber inokulum musim berikutnya.",
                ], ensure_ascii=False),
                "4 min",
                "https://images.unsplash.com/photo-1597848212624-a19eb35e2651?auto=format&fit=crop&w=600&q=80",
                "Padi & Pangan",
                "Patologi Padi",
                "secondary",
                "grass",
                "Bercak Cokelat",
                "bug_report",
            ),
            (
                "Mengenali Penyakit Tungro & Pengendalian Wereng Hijau",
                "Tungro adalah penyakit virus yang membuat daun padi menguning-oranye dan rumpun menjadi kerdil.",
                json.dumps([
                    "Tungro disebabkan oleh virus yang ditularkan vektor wereng hijau (Nephotettix virescens), sehingga tidak dapat disembuhkan dengan fungisida.",
                    "Ciri khasnya daun muda berubah warna kuning cerah hingga oranye dari ujung ke pangkal disertai pertumbuhan kerdil.",
                    "Lakukan tanam serempak, cabut dan benamkan rumpun terinfeksi berat (roguing), serta kendalikan populasi wereng hijau secara terpadu.",
                ], ensure_ascii=False),
                "5 min",
                "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=600&q=80",
                "Padi & Pangan",
                "Virus & Vektor",
                "error",
                "pest_control",
                "Tungro Padi",
                "warning",
            ),
        ]
        for row in modules:
            conn.execute(
                """INSERT OR IGNORE INTO education_modules
                   (title, summary, content, reading_time, image, category, badge, badge_color, icon, tag, tag_icon, status, published_at, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?)""",
                (*row, now, now),
            )


def create_token(user_id: int) -> str:
    raw = secrets.token_urlsafe(32)
    thash = hashlib.sha256(raw.encode("utf-8")).hexdigest()
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO auth_tokens (user_id, token_hash, created_at) VALUES (?, ?, ?)",
            (user_id, thash, utc_now_iso()),
        )
    return raw


def get_user_by_token(token: Optional[str]) -> Optional[Dict[str, Any]]:
    if not token:
        return None
    thash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    with get_conn() as conn:
        row = conn.execute(
            """SELECT u.id, u.name, u.email, u.role, u.location, u.farm_name, u.created_at, u.updated_at
               FROM auth_tokens t
               JOIN users u ON u.id = t.user_id
               WHERE t.token_hash = ?""",
            (thash,),
        ).fetchone()
    return dict(row) if row else None


def revoke_token(token: Optional[str]) -> None:
    if not token:
        return
    thash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    with get_conn() as conn:
        conn.execute("DELETE FROM auth_tokens WHERE token_hash = ?", (thash,))


def serialize_diagnosis(row: sqlite3.Row, conn: sqlite3.Connection) -> Dict[str, Any]:
    d = dict(row)
    crop = None
    if d.get("crop_id"):
        crow = conn.execute("SELECT id, name, latin_name, type FROM crops WHERE id = ?", (d["crop_id"],)).fetchone()
        if crow:
            crop = dict(crow)

    ver_rows = conn.execute(
        "SELECT id, user_id, status, note, created_at FROM diagnosis_verifications WHERE diagnosis_id = ? ORDER BY id DESC",
        (d["id"],),
    ).fetchall()

    def parse_json(val: Any, default: Any) -> Any:
        if not val:
            return default
        if isinstance(val, (list, dict)):
            return val
        try:
            return json.loads(val)
        except Exception:
            return default

    return {
        "id": d["id"],
        "user_id": d["user_id"],
        "farm_block_id": d["farm_block_id"],
        "crop_id": d["crop_id"],
        "crop": crop,
        "status": d["status"],
        "ai_model_version": d["ai_model_version"],
        "ai_provider": d["ai_provider"],
        "processing_time_ms": d["processing_time_ms"],
        "confidence_score": d["confidence_score"],
        "disease_name": d["disease_name"],
        "latin_name": d["latin_name"],
        "category": d["category"],
        "limitations": d["limitations"],
        "treatment_notes": d["treatment_notes"],
        "heatmap_coords": parse_json(d.get("heatmap_coords"), None),
        "detections": parse_json(d.get("detections"), []),
        "symptoms": parse_json(d.get("symptoms"), []),
        "actions": parse_json(d.get("actions"), []),
        "image_path": d["image_path"],
        "image": (
            {
                "id": d["id"],
                "diagnosis_id": d["id"],
                "path": d["image_path"],
                "original_name": d["image_original_name"],
                "mime_type": d["image_mime_type"],
                "file_size": d["image_file_size"],
            }
            if d.get("image_path")
            else None
        ),
        "verifications": [dict(v) for v in ver_rows],
        "created_at": d["created_at"],
        "updated_at": d["updated_at"],
    }
