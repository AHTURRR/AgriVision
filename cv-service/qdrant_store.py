"""
AgriVision Persistent Local Qdrant Vector Store
-----------------------------------------------
Manages two local persistent Qdrant collections on disk (cv-service/qdrant_db):
  1. agrivision_agronomy_kb : Dense text embeddings (bge-m3 / nomic-embed-text) with metadata filtering.
  2. agrivision_leaf_visual : Visual leaf case embeddings (64-dim HSV + lesion texture descriptor)
                              for fast CPU image-to-image retrieval during diagnosis.
"""

from __future__ import annotations

import hashlib
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from PIL import Image

try:
    from qdrant_client import QdrantClient
    from qdrant_client.models import (
        Distance,
        FieldCondition,
        Filter,
        MatchAny,
        MatchValue,
        PointStruct,
        VectorParams,
    )

    QDRANT_AVAILABLE = True
except Exception:
    QDRANT_AVAILABLE = False

BASE_DIR = Path(__file__).resolve().parent
QDRANT_DB_DIR = BASE_DIR / "qdrant_db"
TEXT_COLLECTION = "agrivision_agronomy_kb"
VISUAL_COLLECTION = "agrivision_leaf_visual"
VISUAL_DIM = 64


def compute_leaf_visual_vector(pil_image: Image.Image) -> List[float]:
    """
    Fast (<5ms CPU) 64-dim visual descriptor capturing leaf color distribution (HSV histograms)
    + lesion texture/edge statistics for image-to-image case retrieval.
    """
    resized = pil_image.convert("RGB").resize((128, 128))
    hsv = np.asarray(resized.convert("HSV"), dtype=np.float32)
    h_hist, _ = np.histogram(hsv[:, :, 0], bins=24, range=(0, 256), density=False)
    s_hist, _ = np.histogram(hsv[:, :, 1], bins=16, range=(0, 256), density=False)
    v_hist, _ = np.histogram(hsv[:, :, 2], bins=16, range=(0, 256), density=False)

    gray = np.asarray(resized.convert("L"), dtype=np.float32) / 255.0
    lap = (
        gray[:-2, 1:-1]
        + gray[2:, 1:-1]
        + gray[1:-1, :-2]
        + gray[1:-1, 2:]
        - 4.0 * gray[1:-1, 1:-1]
    )
    # 8 spatial & lesion statistics
    stats = np.array(
        [
            float(np.mean(gray)),
            float(np.std(gray)),
            float(np.var(lap)),
            float(np.mean(np.abs(lap))),
            float(np.mean(hsv[:, :, 0] < 45)),   # yellow/brown ratio (chlorosis/lesions)
            float(np.mean((hsv[:, :, 0] >= 45) & (hsv[:, :, 0] <= 115))),  # healthy green ratio
            float(np.mean(hsv[:, :, 1] > 120)),  # saturated tissue ratio
            float(np.mean(hsv[:, :, 2] < 80)),   # dark necrotic spot ratio
        ],
        dtype=np.float32,
    )

    vec = np.concatenate(
        [
            h_hist.astype(np.float32) / max(1.0, float(h_hist.sum())),
            s_hist.astype(np.float32) / max(1.0, float(s_hist.sum())),
            v_hist.astype(np.float32) / max(1.0, float(v_hist.sum())),
            stats,
        ]
    )
    norm = float(np.linalg.norm(vec))
    if norm > 0:
        vec = vec / norm
    return vec.tolist()


class LocalQdrantStore:
    def __init__(self, db_dir: Path = QDRANT_DB_DIR) -> None:
        self.db_dir = db_dir
        self.client: Any = None
        self.enabled: bool = False
        self.text_dim: Optional[int] = None
        if QDRANT_AVAILABLE:
            try:
                self.db_dir.mkdir(parents=True, exist_ok=True)
                self.client = QdrantClient(path=str(self.db_dir))
                self.enabled = True
            except Exception:
                self.client = None
                self.enabled = False

    def close(self) -> None:
        if self.client is not None:
            try:
                self.client.close()
            except Exception:
                pass
            self.client = None
            self.enabled = False

    def upsert_text_chunks(self, chunks: List[Dict[str, Any]], dim: int) -> int:
        if not self.enabled or not chunks:
            return 0
        self.text_dim = dim
        try:
            recreate = not self.client.collection_exists(TEXT_COLLECTION)
            if not recreate:
                info = self.client.get_collection(TEXT_COLLECTION)
                existing_size = getattr(info.config.params.vectors, "size", None)
                if existing_size != dim:
                    recreate = True
            if recreate:
                if self.client.collection_exists(TEXT_COLLECTION):
                    self.client.delete_collection(TEXT_COLLECTION)
                self.client.create_collection(
                    collection_name=TEXT_COLLECTION,
                    vectors_config=VectorParams(size=dim, distance=Distance.COSINE),
                )

            points = []
            for idx, item in enumerate(chunks):
                vec = item.get("embedding")
                if not vec or len(vec) != dim:
                    continue
                points.append(
                    PointStruct(
                        id=idx + 1,
                        vector=vec,
                        payload={
                            "child_id": item["child_id"],
                            "parent_id": item["parent_id"],
                            "crop": item.get("crop", "umum"),
                            "disease_codes": item.get("disease_codes", []),
                            "title": item.get("title", ""),
                            "source": item.get("source", ""),
                        },
                    )
                )
            if points:
                self.client.upsert(collection_name=TEXT_COLLECTION, points=points)
            return len(points)
        except Exception:
            return 0

    def search_text(
        self,
        query_vec: List[float],
        crop: Optional[str] = None,
        disease_key: Optional[str] = None,
        limit: int = 12,
    ) -> List[Tuple[str, float]]:
        if not self.enabled or not query_vec or not self.client.collection_exists(TEXT_COLLECTION):
            return []
        try:
            conditions = []
            if crop:
                conditions.append(
                    FieldCondition(key="crop", match=MatchAny(any=[crop.lower(), "umum"]))
                )
            if disease_key:
                conditions.append(
                    FieldCondition(key="disease_codes", match=MatchValue(value=disease_key))
                )
            q_filter = Filter(must=conditions) if conditions else None
            hits = self.client.query_points(
                collection_name=TEXT_COLLECTION,
                query=query_vec,
                query_filter=q_filter,
                limit=limit,
            ).points
            if not hits and q_filter is not None:
                hits = self.client.query_points(
                    collection_name=TEXT_COLLECTION,
                    query=query_vec,
                    limit=limit,
                ).points
            return [(str(h.payload.get("child_id", "")), float(h.score)) for h in hits if h.payload]
        except Exception:
            return []

    def index_visual_directory(self, img_dir: Path) -> int:
        if not self.enabled or not img_dir.exists():
            return 0
        try:
            if not self.client.collection_exists(VISUAL_COLLECTION):
                self.client.create_collection(
                    collection_name=VISUAL_COLLECTION,
                    vectors_config=VectorParams(size=VISUAL_DIM, distance=Distance.COSINE),
                )
            img_files = [
                p for p in sorted(img_dir.rglob("*"))
                if p.is_file() and p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
            ]
            points = []
            for p in img_files[:500]:
                try:
                    with Image.open(p) as im:
                        vec = compute_leaf_visual_vector(im)
                    pid = int(hashlib.md5(str(p).encode("utf-8")).hexdigest()[:12], 16)
                    points.append(
                        PointStruct(
                            id=pid,
                            vector=vec,
                            payload={"filename": p.name, "path": str(p)},
                        )
                    )
                except Exception:
                    continue
            if points:
                self.client.upsert(collection_name=VISUAL_COLLECTION, points=points)
            return self.visual_count()
        except Exception:
            return 0

    def upsert_verified_visual_case(
        self,
        pil_image: Image.Image,
        *,
        diagnosis_id: Optional[int],
        disease_code: str,
        disease_name: str,
        filename: str = "verified_case.jpg",
        notes: str = "",
    ) -> bool:
        if not self.enabled:
            return False
        try:
            if not self.client.collection_exists(VISUAL_COLLECTION):
                self.client.create_collection(
                    collection_name=VISUAL_COLLECTION,
                    vectors_config=VectorParams(size=VISUAL_DIM, distance=Distance.COSINE),
                )
            vec = compute_leaf_visual_vector(pil_image)
            key = f"verified:{diagnosis_id}:{disease_code}:{filename}"
            pid = int(hashlib.md5(key.encode("utf-8")).hexdigest()[:12], 16)
            self.client.upsert(
                collection_name=VISUAL_COLLECTION,
                points=[
                    PointStruct(
                        id=pid,
                        vector=vec,
                        payload={
                            "filename": filename,
                            "verified": True,
                            "diagnosis_id": diagnosis_id,
                            "disease_code": disease_code,
                            "disease_name": disease_name,
                            "notes": notes[:300],
                        },
                    )
                ],
            )
            return True
        except Exception:
            return False

    def search_similar_images(self, pil_image: Image.Image, limit: int = 3) -> List[Dict[str, Any]]:
        if not self.enabled or not self.client.collection_exists(VISUAL_COLLECTION):
            return []
        try:
            vec = compute_leaf_visual_vector(pil_image)
            hits = self.client.query_points(
                collection_name=VISUAL_COLLECTION,
                query=vec,
                limit=limit,
            ).points
            return [
                {
                    "filename": h.payload.get("filename"),
                    "similarity": round(float(h.score), 4),
                    "verified": bool(h.payload.get("verified", False)),
                    "disease_code": h.payload.get("disease_code"),
                    "disease_name": h.payload.get("disease_name"),
                    "diagnosis_id": h.payload.get("diagnosis_id"),
                }
                for h in hits
                if h.payload
            ]
        except Exception:
            return []

    @staticmethod
    def visual_knn_consensus(similar_cases: List[Dict[str, Any]], min_similarity: float = 0.90) -> Optional[Dict[str, Any]]:
        verified_hits = [
            c for c in similar_cases
            if c.get("verified") and c.get("disease_code") and float(c.get("similarity", 0.0)) >= min_similarity
        ]
        if not verified_hits:
            return None
        scores: Dict[str, float] = {}
        names: Dict[str, str] = {}
        counts: Dict[str, int] = {}
        for h in verified_hits:
            code = str(h["disease_code"])
            scores[code] = scores.get(code, 0.0) + float(h["similarity"])
            names[code] = str(h.get("disease_name") or code)
            counts[code] = counts.get(code, 0) + 1
        best_code = max(scores, key=lambda k: scores[k])
        return {
            "disease_code": best_code,
            "disease_name": names[best_code],
            "avg_similarity": round(scores[best_code] / counts[best_code], 4),
            "support_count": counts[best_code],
        }

    def text_count(self) -> int:
        if not self.enabled or not self.client.collection_exists(TEXT_COLLECTION):
            return 0
        try:
            return int(self.client.count(TEXT_COLLECTION).count)
        except Exception:
            return 0

    def visual_count(self) -> int:
        if not self.enabled or not self.client.collection_exists(VISUAL_COLLECTION):
            return 0
        try:
            return int(self.client.count(VISUAL_COLLECTION).count)
        except Exception:
            return 0
