import json
import math
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import requests

BASE_DIR = Path(__file__).resolve().parent
KB_DIR = BASE_DIR / "knowledge_base"
DISEASE_KB_PATH = BASE_DIR / "disease_kb.json"

OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434").rstrip("/")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:3b")
OLLAMA_EMBED_MODEL = os.getenv("OLLAMA_EMBED_MODEL", "nomic-embed-text")
OLLAMA_TIMEOUT = int(os.getenv("OLLAMA_TIMEOUT", "90"))


def _tokenize(text: str) -> List[str]:
    return re.findall(r"[a-z0-9_]+", text.lower())


class LocalAgronomyRAG:
    """
    Lightweight local Hybrid RAG engine (BM25 + optional Ollama vector embeddings)
    requiring only numpy + requests.
    """

    def __init__(self) -> None:
        self.chunks: List[Dict[str, Any]] = []
        self.doc_freqs: Dict[str, int] = {}
        self.avg_doc_len: float = 1.0
        self.embeddings: Optional[np.ndarray] = None
        self._load_documents()

    def _load_documents(self) -> None:
        self.chunks = []

        # 1. Load curated Markdown documents from knowledge_base/
        if KB_DIR.exists():
            for md_file in sorted(KB_DIR.glob("*.md")):
                raw = md_file.read_text(encoding="utf-8")
                sections = re.split(r"\n(?=##\s+)", raw)
                for idx, sec in enumerate(sections):
                    text = sec.strip()
                    if not text or len(text) < 40:
                        continue
                    first_line = text.splitlines()[0].lstrip("#").strip()
                    disease_match = re.search(r"(rice_[a-z_]+)", text.lower())
                    self.chunks.append(
                        {
                            "id": f"{md_file.stem}_{idx}",
                            "source": md_file.name,
                            "title": first_line,
                            "disease_key": disease_match.group(1) if disease_match else None,
                            "text": text,
                            "tokens": _tokenize(text),
                        }
                    )

        # 2. Also index structured entries from disease_kb.json
        if DISEASE_KB_PATH.exists():
            try:
                kb = json.loads(DISEASE_KB_PATH.read_text(encoding="utf-8"))
                for key, entry in kb.items():
                    symptoms_txt = "; ".join(
                        f"{s.get('title', '')}: {s.get('description', '')}"
                        for s in entry.get("symptoms", [])
                    )
                    actions_txt = "; ".join(
                        f"{a.get('title', '')}: {a.get('description', '')}"
                        for a in entry.get("actions", [])
                    )
                    combined = (
                        f"{entry.get('disease_name', key)} ({entry.get('latin_name', '')}) [{key}]. "
                        f"Kategori: {entry.get('category', '')}. "
                        f"Gejala: {symptoms_txt}. "
                        f"Tindakan: {actions_txt}. "
                        f"Pengobatan: {entry.get('treatment_notes', '')}."
                    )
                    self.chunks.append(
                        {
                            "id": f"kb_{key}",
                            "source": "disease_kb.json",
                            "title": entry.get("disease_name", key),
                            "disease_key": key,
                            "text": combined,
                            "tokens": _tokenize(combined),
                        }
                    )
            except Exception:
                pass

        # Build BM25 statistics
        self.doc_freqs = {}
        total_len = 0
        for ch in self.chunks:
            tokens = ch["tokens"]
            total_len += len(tokens)
            for term in set(tokens):
                self.doc_freqs[term] = self.doc_freqs.get(term, 0) + 1
        self.avg_doc_len = (total_len / len(self.chunks)) if self.chunks else 1.0

    def is_ollama_reachable(self) -> Tuple[bool, List[str]]:
        try:
            resp = requests.get(f"{OLLAMA_BASE_URL}/api/tags", timeout=2)
            if resp.status_code == 200:
                models = [m.get("name", "") for m in resp.json().get("models", [])]
                return True, models
        except Exception:
            pass
        return False, []

    def _embed_text(self, text: str) -> Optional[np.ndarray]:
        try:
            resp = requests.post(
                f"{OLLAMA_BASE_URL}/api/embeddings",
                json={"model": OLLAMA_EMBED_MODEL, "prompt": text},
                timeout=8,
            )
            if resp.status_code == 200:
                emb = resp.json().get("embedding")
                if emb:
                    vec = np.array(emb, dtype=np.float32)
                    norm = np.linalg.norm(vec)
                    return vec / norm if norm > 0 else vec
        except Exception:
            pass
        return None

    def _ensure_embeddings(self) -> bool:
        if self.embeddings is not None:
            return True
        reachable, models = self.is_ollama_reachable()
        if not reachable:
            return False
        if not any(OLLAMA_EMBED_MODEL.split(":")[0] in m for m in models):
            return False

        vecs = []
        for ch in self.chunks:
            v = self._embed_text(ch["text"][:1500])
            if v is None:
                return False
            vecs.append(v)
        if vecs:
            self.embeddings = np.vstack(vecs)
            return True
        return False

    def retrieve(
        self,
        query: str,
        disease_key: Optional[str] = None,
        top_k: int = 3,
    ) -> List[Dict[str, Any]]:
        if not self.chunks:
            return []

        q_tokens = _tokenize(query)
        n_docs = len(self.chunks)
        k1 = 1.5
        b = 0.75

        bm25_scores = np.zeros(n_docs, dtype=np.float32)
        for idx, ch in enumerate(self.chunks):
            tokens = ch["tokens"]
            doc_len = max(1, len(tokens))
            tf_map: Dict[str, int] = {}
            for t in tokens:
                tf_map[t] = tf_map.get(t, 0) + 1
            score = 0.0
            for qt in q_tokens:
                tf = tf_map.get(qt, 0)
                if tf == 0:
                    continue
                df = self.doc_freqs.get(qt, 0)
                idf = math.log((n_docs - df + 0.5) / (df + 0.5) + 1.0)
                score += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (doc_len / self.avg_doc_len))))
            # Boost exact disease_key metadata match
            if disease_key and ch.get("disease_key") == disease_key:
                score += 4.0
            bm25_scores[idx] = score

        # Normalize BM25 to 0..1
        max_bm25 = float(np.max(bm25_scores))
        if max_bm25 > 0:
            bm25_norm = bm25_scores / max_bm25
        else:
            bm25_norm = bm25_scores

        # Optional vector cosine similarity when Ollama embedding model is available
        final_scores = bm25_norm
        if self._ensure_embeddings() and self.embeddings is not None:
            q_vec = self._embed_text(query)
            if q_vec is not None:
                cos_scores = np.dot(self.embeddings, q_vec)
                final_scores = 0.45 * bm25_norm + 0.55 * np.clip(cos_scores, 0.0, 1.0)

        top_indices = np.argsort(final_scores)[::-1][:top_k]
        results = []
        for idx in top_indices:
            ch = self.chunks[int(idx)]
            results.append(
                {
                    "id": ch["id"],
                    "source": ch["source"],
                    "title": ch["title"],
                    "disease_key": ch["disease_key"],
                    "score": round(float(final_scores[int(idx)]), 4),
                    "text": ch["text"],
                }
            )
        return results

    def synthesize_with_ollama(
        self,
        class_key: str,
        confidence: float,
        lesion_count: int,
        affected_area_pct: float,
        severity: str,
        telemetry: Dict[str, Any],
        rag_docs: List[Dict[str, Any]],
        kb_fallback: Dict[str, Any],
    ) -> Optional[Dict[str, Any]]:
        """
        Calls local Ollama LLM to generate a contextual, non-monotonous structured JSON
        diagnosis grounded strictly in YOLO stats + field telemetry + RAG documents.
        """
        reachable, models = self.is_ollama_reachable()
        if not reachable:
            return None

        # Choose configured OLLAMA_MODEL or fallback to first available non-embed model
        chosen_model = OLLAMA_MODEL
        if not any(OLLAMA_MODEL.split(":")[0] in m for m in models):
            chat_models = [m for m in models if "embed" not in m.lower()]
            if not chat_models:
                return None
            chosen_model = chat_models[0]

        rag_context = "\n---\n".join(
            f"[{d['title']}] {d['text'][:380]}" for d in rag_docs[:2]
        )

        telemetry_str = (
            f"Basah daun {telemetry.get('leaf_moisture', '-')}% | "
            f"Suhu {telemetry.get('ambient_temp', '-')}C | "
            f"Blok {telemetry.get('block_name', '-')}"
        )

        system_prompt = (
            "Kamu asisten agronomi AgriVision. Tulis saran singkat, praktis, tidak monoton dalam bahasa Indonesia "
            "berdasarkan referensi RAG. Jangan mengarang dosis kimia. "
            "Jawab HANYA JSON valid dengan kunci: "
            "treatment_notes (2 kalimat kontekstual menyebut keparahan & cuaca), "
            "limitations (1 kalimat), "
            "actions (array 3 objek {letter: 'A'|'B'|'C', title: string singkat, description: 1 kalimat})."
        )

        user_prompt = (
            f"Deteksi YOLO: {kb_fallback.get('disease_name', class_key)} ({round(confidence * 100)}%), "
            f"{lesion_count} area ({affected_area_pct}%, keparahan {severity}).\n"
            f"Iklim: {telemetry_str}.\n"
            f"Referensi RAG:\n{rag_context}"
        )

        try:
            resp = requests.post(
                f"{OLLAMA_BASE_URL}/api/chat",
                json={
                    "model": chosen_model,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                    "format": "json",
                    "stream": False,
                    "keep_alive": "15m",
                    "options": {"temperature": 0.4, "num_predict": 280},
                },
                timeout=OLLAMA_TIMEOUT,
            )
            if resp.status_code != 200:
                return None

            content = resp.json().get("message", {}).get("content", "")
            parsed = json.loads(content)
            if isinstance(parsed, dict) and parsed.get("treatment_notes") and parsed.get("actions"):
                return {
                    "disease_name": kb_fallback.get("disease_name", class_key),
                    "latin_name": kb_fallback.get("latin_name"),
                    "category": kb_fallback.get("category", "Deteksi Computer Vision"),
                    "treatment_notes": parsed.get("treatment_notes"),
                    "limitations": parsed.get("limitations") or kb_fallback.get("limitations"),
                    "symptoms": kb_fallback.get("symptoms", []),
                    "actions": parsed.get("actions", kb_fallback.get("actions", [])),
                    "_llm_model": chosen_model,
                }
        except Exception:
            return None

        return None


rag_engine = LocalAgronomyRAG()
