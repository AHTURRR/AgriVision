"""
AgriVision SOTA Local RAG Engine v2
-----------------------------------
Features:
  1. Parent-Child Chunking with YAML frontmatter metadata (crop, disease_code, doc_type, source).
  2. Indonesian Agronomy Query Expansion (farmer slang -> clinical terms).
  3. Hybrid BM25 + Dense Vector Retrieval fused with Reciprocal Rank Fusion (RRF) + disk embedding cache.
  4. Two-Stage Reranking (optional CrossEncoder bge-reranker-v2-m3 + fast lexical/phrase/metadata reranker).
  5. Corrective RAG (CRAG) relevance gate with automatic query relaxation & retry.
  6. GraphRAG multi-hop reasoning & Deterministic Agronomic Guardrail on LLM synthesis.
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import re
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import requests

from graph_rag import AgronomyKnowledgeGraph, validate_agronomic_output
from qdrant_store import LocalQdrantStore

BASE_DIR = Path(__file__).resolve().parent
KB_DIR = BASE_DIR / "knowledge_base"
EMBED_CACHE_PATH = BASE_DIR / ".rag_embed_cache.json"
DEFAULT_DIAGNOSES_IMG_DIR = BASE_DIR.parent / "backend" / "storage" / "app" / "public" / "diagnoses_images"

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434").rstrip("/")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:3b")
OLLAMA_EMBED_MODEL = os.getenv("OLLAMA_EMBED_MODEL", "bge-m3")
OLLAMA_TIMEOUT = int(os.getenv("OLLAMA_TIMEOUT", "90"))
RRF_K = int(os.getenv("RAG_RRF_K", "60"))
CRAG_MIN_SCORE = float(os.getenv("RAG_CRAG_MIN_SCORE", "0.18"))

_SYNONYM_MAP: Dict[str, List[str]] = {
    "kresek": ["rice_bacterial_leaf_blight", "hawar daun bakteri", "xanthomonas", "bakteri"],
    "hawar": ["rice_bacterial_leaf_blight", "hawar daun bakteri", "xanthomonas"],
    "gosong": ["rice_bacterial_leaf_blight", "hawar daun bakteri", "hopperburn"],
    "blas": ["rice_blast", "blast", "pyricularia", "magnaporthe", "bercak belah ketupat"],
    "potong leher": ["rice_blast", "blas leher", "trisiklazol"],
    "belah ketupat": ["rice_blast", "blas padi", "magnaporthe"],
    "bercak cokelat": ["rice_brown_spot", "brown spot", "bipolaris", "kalium"],
    "bercak coklat": ["rice_brown_spot", "brown spot", "bipolaris", "kalium"],
    "tungro": ["rice_tungro", "virus tungro", "wereng hijau", "nephotettix"],
    "kerdil kuning": ["rice_tungro", "virus tungro", "wereng hijau"],
    "daun kuning": ["rice_tungro", "defisiensi nitrogen", "wereng hijau"],
    "wereng": ["wereng hijau", "wereng batang coklat", "pimetrozin", "imidakloprid"],
    "sundep": ["penggerek batang", "klorantraniliprol", "feromon"],
    "beluk": ["penggerek batang", "malai putih", "klorantraniliprol"],
    "patek": ["antraknosa", "colletotrichum", "cabai", "mankozeb"],
    "keriting": ["virus kuning", "gemini virus", "kutu kebul", "cabai"],
    "bulai": ["peronosclerospora", "jagung", "metalaksil"],
    "pupuk": ["pemupukan berimbang", "urea", "npk", "kalium", "kcl", "bwd"],
    "urea": ["nitrogen", "pemupukan", "bwd", "kalium"],
    "lembap": ["kelembapan", "embun", "iklim mikro", "drainase"],
    "lembab": ["kelembapan", "embun", "iklim mikro", "drainase"],
    "hujan": ["musim hujan", "kelembapan", "percikan", "drainase"],
    "obat": ["bahan aktif", "rotasi", "frac", "irac", "pengendalian"],
}

_DISEASE_HINTS: Dict[str, List[str]] = {
    "rice_blast": ["rice_blast", "blas", "magnaporthe", "pyricularia", "potong leher"],
    "rice_bacterial_leaf_blight": ["rice_bacterial_leaf_blight", "hawar daun bakteri", "xanthomonas", "kresek", "blb"],
    "rice_brown_spot": ["rice_brown_spot", "bercak cokelat", "bercak coklat", "bipolaris", "brown spot"],
    "rice_tungro": ["rice_tungro", "tungro", "wereng hijau", "rtbv", "rtsv"],
    "rice_healthy": ["rice_healthy", "daun sehat", "padi sehat"],
}


@dataclass
class ParentChunk:
    parent_id: str
    source: str
    title: str
    text: str
    crop: str = "umum"
    doc_type: str = "sop"
    disease_codes: List[str] = field(default_factory=list)


@dataclass
class ChildChunk:
    child_id: str
    parent_id: str
    source: str
    title: str
    text: str
    tokens: List[str]
    crop: str = "umum"
    disease_codes: List[str] = field(default_factory=list)
    embedding: Optional[List[float]] = None


def _tokenize(text: str) -> List[str]:
    return re.findall(r"[a-z0-9_]+", (text or "").lower())


def _cosine_similarity(a: List[float], b: List[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0.0 or nb == 0.0:
        return 0.0
    return dot / (na * nb)


def _parse_frontmatter(raw: str) -> Tuple[Dict[str, str], str]:
    meta: Dict[str, str] = {}
    if raw.startswith("---"):
        parts = raw.split("---", 2)
        if len(parts) == 3:
            for line in parts[1].splitlines():
                if ":" in line:
                    k, v = line.split(":", 1)
                    meta[k.strip().lower()] = v.strip()
            return meta, parts[2].strip()
    return meta, raw


def _infer_disease_codes(text: str) -> List[str]:
    lower = text.lower()
    codes = []
    for code, keywords in _DISEASE_HINTS.items():
        if any(kw in lower for kw in keywords):
            codes.append(code)
    return codes


def expand_agronomy_query(query: str, disease_key: Optional[str] = None) -> str:
    q = (query or "").strip()
    lower = q.lower()
    additions: List[str] = []
    if disease_key:
        additions.append(disease_key)
        for hint in _DISEASE_HINTS.get(disease_key, [])[:3]:
            if hint not in lower:
                additions.append(hint)
    for trigger, terms in _SYNONYM_MAP.items():
        if trigger in lower:
            for t in terms:
                if t not in lower and t not in additions:
                    additions.append(t)
    if not additions:
        return q
    return f"{q} " + " ".join(additions[:8])


class LocalHybridRAG:
    def __init__(self, kb_dir: Path = KB_DIR) -> None:
        self.kb_dir = kb_dir
        self.graph = AgronomyKnowledgeGraph()
        self.qdrant = LocalQdrantStore()
        self.active_embed_model: str = OLLAMA_EMBED_MODEL
        self.parents: Dict[str, ParentChunk] = {}
        self.chunks: List[ChildChunk] = []  # kept as .chunks for backward compatibility
        self._doc_freq: Counter[str] = Counter()
        self._avg_dl: float = 1.0
        self._embed_cache: Dict[str, List[float]] = self._load_embed_cache()
        self._embeddings_ready: bool = False
        self._qdrant_synced: bool = False
        self._cross_encoder: Any = None
        self._load_optional_cross_encoder()
        self.reload()
        self.qdrant.index_visual_directory(DEFAULT_DIAGNOSES_IMG_DIR)

    def _load_embed_cache(self) -> Dict[str, List[float]]:
        if EMBED_CACHE_PATH.exists():
            try:
                data = json.loads(EMBED_CACHE_PATH.read_text(encoding="utf-8"))
                if isinstance(data, dict) and data.get("model") == OLLAMA_EMBED_MODEL:
                    return data.get("vectors", {})
            except Exception:
                pass
        return {}

    def _save_embed_cache(self) -> None:
        try:
            payload = {"model": OLLAMA_EMBED_MODEL, "vectors": self._embed_cache}
            EMBED_CACHE_PATH.write_text(json.dumps(payload), encoding="utf-8")
        except Exception:
            pass

    def _load_optional_cross_encoder(self) -> None:
        reranker_model = os.getenv("RAG_RERANKER_MODEL", "").strip()
        if not reranker_model:
            return
        try:
            from sentence_transformers import CrossEncoder  # type: ignore

            self._cross_encoder = CrossEncoder(reranker_model)
        except Exception:
            self._cross_encoder = None

    def reload(self) -> None:
        self.parents = {}
        self.chunks = []
        if not self.kb_dir.exists():
            return

        for md_file in sorted(self.kb_dir.glob("*.md")):
            raw = md_file.read_text(encoding="utf-8")
            meta, body = _parse_frontmatter(raw)
            crop = meta.get("crop", "padi" if "padi" in md_file.name else "umum")
            doc_type = meta.get("doc_type", "sop")
            source_label = meta.get("source", md_file.name)

            sections = re.split(r"\n(?=##\s+)", body)
            for idx, sec in enumerate(sections):
                sec = sec.strip()
                if len(sec) < 40:
                    continue
                first_line = sec.splitlines()[0].lstrip("#").strip()
                parent_id = f"{md_file.stem}#p{idx}"
                d_codes = _infer_disease_codes(sec)
                parent = ParentChunk(
                    parent_id=parent_id,
                    source=f"{md_file.name} ({source_label})",
                    title=first_line,
                    text=sec,
                    crop=crop,
                    doc_type=doc_type,
                    disease_codes=d_codes,
                )
                self.parents[parent_id] = parent

                # Split parent into fine-grained child chunks (paragraph / 2-line windows)
                lines = [ln.strip() for ln in sec.splitlines() if ln.strip()]
                if len(lines) <= 3:
                    child_texts = [sec]
                else:
                    child_texts = []
                    header = lines[0]
                    body_lines = lines[1:]
                    step = 2
                    for j in range(0, len(body_lines), step):
                        window = " ".join(body_lines[j : j + 3])
                        if len(window) >= 25:
                            child_texts.append(f"{header}\n{window}")

                for c_idx, c_text in enumerate(child_texts):
                    cid = f"{parent_id}_c{c_idx}"
                    c_hash = hashlib.md5(c_text.encode("utf-8")).hexdigest()
                    cached_vec = self._embed_cache.get(c_hash)
                    self.chunks.append(
                        ChildChunk(
                            child_id=cid,
                            parent_id=parent_id,
                            source=md_file.name,
                            title=first_line,
                            text=c_text,
                            tokens=_tokenize(c_text),
                            crop=crop,
                            disease_codes=d_codes,
                            embedding=cached_vec,
                        )
                    )

        self._doc_freq = Counter()
        total_len = 0
        for ch in self.chunks:
            total_len += len(ch.tokens)
            for tok in set(ch.tokens):
                self._doc_freq[tok] += 1
        self._avg_dl = (total_len / len(self.chunks)) if self.chunks else 1.0
        self._embeddings_ready = all(ch.embedding is not None for ch in self.chunks) and len(self.chunks) > 0

    def is_ollama_reachable(self) -> Tuple[bool, List[str]]:
        try:
            resp = requests.get(f"{OLLAMA_BASE_URL}/api/tags", timeout=3)
            if resp.status_code == 200:
                models = [m.get("name", "") for m in resp.json().get("models", [])]
                return True, models
        except Exception:
            pass
        return False, []

    def _resolve_embed_model(self, models: List[str]) -> Optional[str]:
        for preferred in (OLLAMA_EMBED_MODEL, "bge-m3", "nomic-embed-text"):
            for m in models:
                if preferred in m:
                    return preferred
        return None

    def _embed_text(self, text: str) -> Optional[List[float]]:
        try:
            resp = requests.post(
                f"{OLLAMA_BASE_URL}/api/embeddings",
                json={"model": self.active_embed_model, "prompt": text[:1000]},
                timeout=12,
            )
            if resp.status_code == 200:
                vec = resp.json().get("embedding")
                if isinstance(vec, list) and vec:
                    return vec
        except Exception:
            pass
        return None

    def _ensure_embeddings(self) -> bool:
        if self._embeddings_ready and (self._qdrant_synced or not self.qdrant.enabled):
            return True
        ok, models = self.is_ollama_reachable()
        if not ok:
            return False
        chosen = self._resolve_embed_model(models)
        if not chosen:
            return False
        if chosen != self.active_embed_model:
            self.active_embed_model = chosen
            self._embed_cache = {}

        updated = False
        for ch in self.chunks:
            if ch.embedding is None:
                c_hash = hashlib.md5(f"{self.active_embed_model}:{ch.text}".encode("utf-8")).hexdigest()
                vec = self._embed_cache.get(c_hash)
                if vec is None:
                    vec = self._embed_text(ch.text)
                    if vec is None:
                        return False
                    self._embed_cache[c_hash] = vec
                    updated = True
                ch.embedding = vec
        if updated:
            self._save_embed_cache()
        self._embeddings_ready = True

        if self.qdrant.enabled and not self._qdrant_synced and self.chunks and self.chunks[0].embedding:
            dim = len(self.chunks[0].embedding)
            payloads = [
                {
                    "child_id": c.child_id,
                    "parent_id": c.parent_id,
                    "crop": c.crop,
                    "disease_codes": c.disease_codes,
                    "title": c.title,
                    "source": c.source,
                    "embedding": c.embedding,
                }
                for c in self.chunks
            ]
            if self.qdrant.upsert_text_chunks(payloads, dim=dim) > 0:
                self._qdrant_synced = True
        return True

    def _bm25_score(self, query_tokens: List[str], chunk: ChildChunk) -> float:
        if not query_tokens or not chunk.tokens:
            return 0.0
        n_docs = max(1, len(self.chunks))
        tf_map = Counter(chunk.tokens)
        dl = len(chunk.tokens)
        k1, b = 1.5, 0.75
        score = 0.0
        for tok in query_tokens:
            tf = tf_map.get(tok, 0)
            if tf == 0:
                continue
            df = self._doc_freq.get(tok, 0)
            idf = math.log(1.0 + (n_docs - df + 0.5) / (df + 0.5))
            denom = tf + k1 * (1.0 - b + b * (dl / self._avg_dl))
            score += idf * (tf * (k1 + 1.0) / denom)
        return score

    def _rerank_parents(
        self,
        expanded_query: str,
        parent_candidates: List[Tuple[ParentChunk, float]],
        disease_key: Optional[str] = None,
    ) -> List[Tuple[ParentChunk, float]]:
        if not parent_candidates:
            return []

        # Optional neural Cross-Encoder reranker (e.g. BAAI/bge-reranker-v2-m3)
        if self._cross_encoder is not None:
            try:
                pairs = [[expanded_query, p.text[:1200]] for p, _ in parent_candidates]
                scores = self._cross_encoder.predict(pairs)
                reranked = [(parent_candidates[i][0], float(scores[i])) for i in range(len(parent_candidates))]
                reranked.sort(key=lambda x: x[1], reverse=True)
                return reranked
            except Exception:
                pass

        # Fast local Stage-2 reranker: token coverage + title match + exact disease metadata alignment
        q_tokens = set(_tokenize(expanded_query))
        reranked: List[Tuple[ParentChunk, float]] = []
        for parent, rrf_score in parent_candidates:
            p_tokens = set(_tokenize(parent.text))
            title_tokens = set(_tokenize(parent.title))
            overlap = len(q_tokens & p_tokens) / max(1, len(q_tokens))
            title_hit = len(q_tokens & title_tokens) / max(1, len(title_tokens))
            meta_boost = 0.25 if (disease_key and disease_key in parent.disease_codes) else 0.0
            final_score = (rrf_score * 15.0) + (overlap * 0.45) + (title_hit * 0.35) + meta_boost
            reranked.append((parent, final_score))
        reranked.sort(key=lambda x: x[1], reverse=True)
        return reranked

    def _search_once(
        self,
        query: str,
        disease_key: Optional[str],
        crop: Optional[str],
        top_k: int,
    ) -> List[Tuple[ParentChunk, float]]:
        q_tokens = _tokenize(query)
        use_vector = self._ensure_embeddings()
        q_vec = self._embed_text(query) if use_vector else None

        # Metadata pre-filtering (soft fallback if filter yields empty)
        candidates = self.chunks
        if crop:
            crop_filtered = [c for c in candidates if c.crop in (crop.lower(), "umum")]
            if crop_filtered:
                candidates = crop_filtered
        if disease_key:
            dis_filtered = [
                c for c in candidates if (disease_key in c.disease_codes or not c.disease_codes)
            ]
            if dis_filtered:
                candidates = dis_filtered

        bm25_ranked = sorted(
            ((c, self._bm25_score(q_tokens, c)) for c in candidates),
            key=lambda x: x[1],
            reverse=True,
        )
        bm25_pos = {c.child_id: rank + 1 for rank, (c, sc) in enumerate(bm25_ranked) if sc > 0}

        vec_pos: Dict[str, int] = {}
        if q_vec is not None:
            if self.qdrant.enabled and self._qdrant_synced:
                q_hits = self.qdrant.search_text(
                    query_vec=q_vec,
                    crop=crop,
                    disease_key=disease_key,
                    limit=max(12, top_k * 4),
                )
                vec_pos = {cid: rank + 1 for rank, (cid, sc) in enumerate(q_hits) if sc > 0.15}
            else:
                vec_ranked = sorted(
                    ((c, _cosine_similarity(q_vec, c.embedding or [])) for c in candidates),
                    key=lambda x: x[1],
                    reverse=True,
                )
                vec_pos = {c.child_id: rank + 1 for rank, (c, sc) in enumerate(vec_ranked) if sc > 0.15}

        # Reciprocal Rank Fusion (RRF) on child chunks -> aggregate to ParentChunks
        parent_scores: Dict[str, float] = {}
        for ch in candidates:
            rrf = 0.0
            if ch.child_id in bm25_pos:
                rrf += 1.0 / (RRF_K + bm25_pos[ch.child_id])
            if ch.child_id in vec_pos:
                rrf += 1.0 / (RRF_K + vec_pos[ch.child_id])
            if rrf > 0:
                parent_scores[ch.parent_id] = max(parent_scores.get(ch.parent_id, 0.0), rrf)

        top_parents = sorted(
            ((self.parents[pid], sc) for pid, sc in parent_scores.items() if pid in self.parents),
            key=lambda x: x[1],
            reverse=True,
        )[: max(8, top_k * 3)]

        return self._rerank_parents(query, top_parents, disease_key=disease_key)[:top_k]

    def retrieve_rich(
        self,
        query: str,
        disease_key: Optional[str] = None,
        crop: Optional[str] = None,
        telemetry: Optional[Dict[str, Any]] = None,
        top_k: int = 3,
    ) -> Dict[str, Any]:
        """Full SOTA v2 retrieval: Expansion -> RRF -> Parent-Child -> Reranker -> CRAG -> GraphRAG."""
        expanded_query = expand_agronomy_query(query, disease_key)
        ranked = self._search_once(expanded_query, disease_key=disease_key, crop=crop, top_k=top_k)

        crag_retried = False
        top_score = ranked[0][1] if ranked else 0.0
        if not ranked or top_score < CRAG_MIN_SCORE:
            # Corrective RAG (CRAG): relax metadata filter & retry with broad expanded query
            crag_retried = True
            retry_query = expand_agronomy_query(f"{query} gejala pengendalian penanganan", disease_key)
            ranked = self._search_once(retry_query, disease_key=None, crop=None, top_k=top_k)

        docs = [
            {
                "id": parent.parent_id,
                "source": parent.source,
                "title": parent.title,
                "crop": parent.crop,
                "disease_codes": parent.disease_codes,
                "score": round(score, 4),
                "text": parent.text,
            }
            for parent, score in ranked
        ]

        graph_result = self.graph.query_multihop(
            query_text=expanded_query,
            disease_code=disease_key,
            telemetry=telemetry,
        )

        return {
            "documents": docs,
            "expanded_query": expanded_query,
            "crag_retried": crag_retried,
            "graph": graph_result,
            "citations": [f"[{d['title']} — {d['source']}]" for d in docs],
        }

    def retrieve(self, query: str, disease_key: Optional[str] = None, top_k: int = 3) -> List[Dict[str, Any]]:
        """Backward-compatible wrapper returning top-k parent documents."""
        return self.retrieve_rich(query=query, disease_key=disease_key, top_k=top_k)["documents"]

    def synthesize_with_ollama(
        self,
        *,
        class_key: str,
        confidence: float,
        lesion_count: int,
        affected_area_pct: float,
        severity: str,
        telemetry: Dict[str, Any],
        rag_docs: List[Dict[str, Any]],
        kb_fallback: Dict[str, Any],
        graph_context: Optional[Dict[str, Any]] = None,
    ) -> Optional[Dict[str, Any]]:
        """Generate dynamic treatment notes & actions via Ollama with RAG + GraphRAG + Guardrail."""
        ok, models = self.is_ollama_reachable()
        if not ok:
            return None

        chosen_model = OLLAMA_MODEL
        if models and not any(OLLAMA_MODEL in m for m in models):
            chosen_model = models[0]

        rag_context = "\n".join(
            f"[{d['title']}]: {d['text'][:360]}" for d in rag_docs[:2]
        )
        graph_lines = ""
        if graph_context:
            warnings = graph_context.get("warnings", [])
            facts = graph_context.get("facts", [])[:4]
            graph_lines = "\n".join(warnings + facts)

        telemetry_bits = []
        if telemetry.get("block_name"):
            telemetry_bits.append(f"Blok={telemetry['block_name']}")
        if telemetry.get("leaf_moisture") is not None:
            telemetry_bits.append(f"Daun={telemetry['leaf_moisture']}%")
        if telemetry.get("ambient_temp") is not None:
            telemetry_bits.append(f"Suhu={telemetry['ambient_temp']}C")
        if telemetry.get("air_humidity") is not None:
            telemetry_bits.append(f"RH={telemetry['air_humidity']}%")
        telemetry_str = ", ".join(telemetry_bits) if telemetry_bits else "Tidak ada"

        prompt = (
            "Anda ahli agronomi Indonesia. Berikan JSON valid SAJA tanpa teks lain.\n"
            f"Kasus: {kb_fallback.get('disease_name', class_key)} ({class_key}), "
            f"keyakinan={round(confidence * 100)}%, bercak={lesion_count}, luas={affected_area_pct}%, "
            f"keparahan={severity}, sensor=({telemetry_str}).\n"
            f"Fakta GraphRAG & Larangan:\n{graph_lines}\n"
            f"SOP RAG:\n{rag_context}\n"
            "ATURAN WAJIB: Patuhi LARANGAN KLINIS di atas. Jangan sarankan fungisida untuk virus/bakteri.\n"
            'Format JSON: {"treatment_notes":"2 kalimat ringkas sesuai keparahan & iklim","limitations":"1 kalimat","actions":[{"letter":"A","title":"...","description":"..."},{"letter":"B","title":"...","description":"..."},{"letter":"C","title":"...","description":"..."}]}'
        )

        try:
            resp = requests.post(
                f"{OLLAMA_BASE_URL}/api/generate",
                json={
                    "model": chosen_model,
                    "prompt": prompt,
                    "stream": False,
                    "format": "json",
                    "keep_alive": "15m",
                    "options": {
                        "temperature": 0.25,
                        "num_predict": 300,
                    },
                },
                timeout=OLLAMA_TIMEOUT,
            )
            if resp.status_code != 200:
                return None

            raw_text = resp.json().get("response", "").strip()
            parsed = json.loads(raw_text)
            if not isinstance(parsed, dict) or not parsed.get("treatment_notes"):
                return None

            actions = parsed.get("actions") if isinstance(parsed.get("actions"), list) and parsed["actions"] else kb_fallback.get("actions", [])
            guard = validate_agronomic_output(
                text=str(parsed.get("treatment_notes", "")),
                disease_code=class_key,
                actions=actions,
            )

            return {
                "disease_name": kb_fallback.get("disease_name", class_key),
                "latin_name": kb_fallback.get("latin_name"),
                "category": kb_fallback.get("category", "Deteksi Computer Vision"),
                "limitations": parsed.get("limitations") or kb_fallback.get("limitations", ""),
                "treatment_notes": guard["sanitized_text"],
                "symptoms": kb_fallback.get("symptoms", []),
                "actions": actions,
                "_llm_model": chosen_model,
                "_guardrail": guard,
            }
        except Exception:
            return None


rag_engine = LocalHybridRAG()
