"""
AgriVision Two-Layer Rice-Leaf Gatekeeper (OOD Rejection)
---------------------------------------------------------
Layer 1 (<15ms CPU): Fast HSV vegetation ratio & non-plant pre-filter.
Layer 2 (~150ms CPU): Zero-Shot CLIP (openai/clip-vit-base-patch32) classifier
  distinguishing with balanced 4-4-4 prompts:
    - rice_leaf   : narrow paddy rice leaves (healthy or diseased)
    - other_plant : broad leaves of chili, tomato, mango, trees, flowers, fruits
    - non_plant   : humans, indoor scenes, screenshots, text, vehicles, soil, objects
"""

from __future__ import annotations

import os
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from PIL import Image

CLIP_MODEL_ID = os.getenv("GATEKEEPER_CLIP_MODEL", "openai/clip-vit-base-patch32")
MIN_VEGETATION_RATIO = float(os.getenv("GATEKEEPER_MIN_VEG_RATIO", "0.10"))

_PROMPT_GROUPS: List[Tuple[str, str]] = [
    ("rice_leaf", "a narrow grass-like rice paddy leaf blade"),
    ("rice_leaf", "slender elongated monocot rice plant foliage in a paddy field"),
    ("rice_leaf", "close-up of narrow parallel-veined rice plant leaves"),
    ("other_plant", "a broad wide dicot leaf of a chili pepper, tomato, or eggplant"),
    ("other_plant", "a wide oval or heart-shaped leaf of a tree, mango, cassava, or garden shrub"),
    ("other_plant", "a flower, fruit, vegetable, or broad-leaved ornamental houseplant"),
    ("non_plant", "a non-plant object, person, human hand, face, or animal"),
    ("non_plant", "an indoor room, furniture, table, floor, vehicle, or building"),
    ("non_plant", "a computer screen, text document, webpage screenshot, bare soil, or rock"),
]


class RiceLeafGatekeeper:
    def __init__(self, model_id: str = CLIP_MODEL_ID) -> None:
        self.model_id = model_id
        self._processor: Any = None
        self._model: Any = None
        self._torch: Any = None
        self._clip_ready: bool = False
        self._clip_error: Optional[str] = None
        self._load_clip()

    def _load_clip(self) -> None:
        try:
            import torch
            from transformers import CLIPModel, CLIPProcessor

            try:
                self._processor = CLIPProcessor.from_pretrained(self.model_id, local_files_only=True)
                self._model = CLIPModel.from_pretrained(self.model_id, local_files_only=True).eval()
            except Exception:
                self._processor = CLIPProcessor.from_pretrained(self.model_id)
                self._model = CLIPModel.from_pretrained(self.model_id).eval()

            self._torch = torch
            self._clip_ready = True
            self._clip_error = None
        except Exception as exc:
            self._clip_ready = False
            self._clip_error = str(exc)

    def _layer1_foliage_check(self, pil_image: Image.Image) -> Dict[str, Any]:
        """Fast <15ms HSV organic foliage check."""
        hsv = np.asarray(pil_image.convert("RGB").resize((160, 160)).convert("HSV"), dtype=np.float32)
        h, s, v = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]

        # Pillow HSV: H in [0..255] where 0=red, 42=yellow, 85=green, 170=blue
        green_mask = (h >= 34) & (h <= 122) & (s >= 32) & (v >= 30)
        yellow_brown_leaf = (h >= 12) & (h < 34) & (s >= 40) & (v >= 35) & (v <= 235)
        veg_ratio = float(np.mean(green_mask | yellow_brown_leaf))
        green_ratio = float(np.mean(green_mask))

        blue_purple_ratio = float(np.mean((h >= 130) & (h <= 215) & (s >= 45)))
        monochrome_ratio = float(np.mean(s < 22))

        return {
            "vegetation_ratio": round(veg_ratio, 4),
            "green_ratio": round(green_ratio, 4),
            "blue_purple_ratio": round(blue_purple_ratio, 4),
            "monochrome_ratio": round(monochrome_ratio, 4),
            "passed": veg_ratio >= MIN_VEGETATION_RATIO and monochrome_ratio < 0.88,
        }

    def _layer2_clip_check(self, pil_image: Image.Image) -> Optional[Dict[str, Any]]:
        if not self._clip_ready:
            self._load_clip()
        if not self._clip_ready:
            return None
        try:
            texts = [prompt for _, prompt in _PROMPT_GROUPS]
            inputs = self._processor(
                text=texts,
                images=pil_image.convert("RGB"),
                return_tensors="pt",
                padding=True,
            )
            with self._torch.no_grad():
                outputs = self._model(**inputs)
                probs = outputs.logits_per_image.softmax(dim=1)[0].cpu().tolist()

            group_scores: Dict[str, float] = {"rice_leaf": 0.0, "other_plant": 0.0, "non_plant": 0.0}
            for (group, _), p in zip(_PROMPT_GROUPS, probs):
                group_scores[group] += float(p)

            return {
                "rice_leaf": round(group_scores["rice_leaf"], 4),
                "other_plant": round(group_scores["other_plant"], 4),
                "non_plant": round(group_scores["non_plant"], 4),
            }
        except Exception as exc:
            self._clip_error = str(exc)
            return None

    def check(self, pil_image: Image.Image) -> Dict[str, Any]:
        l1 = self._layer1_foliage_check(pil_image)
        if not l1["passed"]:
            return {
                "is_rice_leaf": False,
                "rejected_by": "layer1_foliage_gate",
                "detected_type": "non_plant",
                "title": "Objek Bukan Daun Tanaman",
                "reason": (
                    f"Foto tidak memiliki ciri visual daun tanaman yang memadai "
                    f"(rasio vegetasi={round(l1['vegetation_ratio'] * 100)}%). "
                    "Pastikan kamera diarahkan langsung ke helai daun padi."
                ),
                "layer1": l1,
                "layer2": None,
            }

        l2 = self._layer2_clip_check(pil_image)
        if l2 is not None:
            p_rice = l2["rice_leaf"]
            p_other = l2["other_plant"]
            p_non = l2["non_plant"]

            if p_non >= 0.40 or (p_non > p_rice + 0.08):
                return {
                    "is_rice_leaf": False,
                    "rejected_by": "layer2_clip_zero_shot",
                    "detected_type": "non_plant",
                    "title": "Objek Terdeteksi Bukan Daun Padi",
                    "reason": (
                        f"Gatekeeper visual mendeteksi objek non-tanaman "
                        f"(skor non-tanaman={round(p_non * 100)}%, daun padi={round(p_rice * 100)}%). "
                        "Silakan unggah foto fokus helai daun padi."
                    ),
                    "layer1": l1,
                    "layer2": l2,
                }

            if p_other > p_rice + 0.08 or (p_other > p_rice and p_rice < 0.40):
                return {
                    "is_rice_leaf": False,
                    "rejected_by": "layer2_clip_zero_shot",
                    "detected_type": "other_plant",
                    "title": "Terdeteksi Daun Tanaman Lain (Bukan Padi)",
                    "reason": (
                        f"Foto lebih menyerupai daun/bagian tanaman lain seperti cabai atau tanaman berdaun lebar "
                        f"(tanaman lain={round(p_other * 100)}%, daun padi={round(p_rice * 100)}%). "
                        "Model deteksi penyakit saat ini khusus untuk helai daun padi."
                    ),
                    "layer1": l1,
                    "layer2": l2,
                }

        return {
            "is_rice_leaf": True,
            "rejected_by": None,
            "detected_type": "rice_leaf",
            "title": "Daun Padi Terverifikasi",
            "reason": "Lolos verifikasi visual daun padi.",
            "layer1": l1,
            "layer2": l2,
        }

    def status(self) -> Dict[str, Any]:
        return {
            "layer1_enabled": True,
            "layer2_clip_ready": self._clip_ready,
            "clip_model": self.model_id,
            "clip_error": self._clip_error,
        }


leaf_gatekeeper = RiceLeafGatekeeper()
