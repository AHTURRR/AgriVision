"""
AgriVision TinyGrad Patch Classifier Bridge (cv-service)
-------------------------------------------------------
Loads the RiceTinyCNN weights (.safetensors) trained in experiments/tinygrad/
and runs fast (<15ms CPU) secondary classification on full leaf or low-confidence
detection crops to cross-check YOLO11s predictions.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from PIL import Image

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_CKPT_PATH = BASE_DIR.parent / "experiments" / "tinygrad" / "checkpoints" / "rice_tiny_cnn.safetensors"


def _conv2d_nchw(x: np.ndarray, w: np.ndarray, padding: int = 1) -> np.ndarray:
    """Fast vectorized 3x3 im2col Conv2d (N, Cin, H, W) -> (N, Cout, H, W)."""
    n, c_in, h, w_in = x.shape
    c_out, _, kh, kw = w.shape
    if padding > 0:
        x_pad = np.pad(x, ((0, 0), (0, 0), (padding, padding), (padding, padding)), mode="constant")
    else:
        x_pad = x
    # Sliding window view: (N, Cin, H, W, kh, kw)
    windows = np.lib.stride_tricks.sliding_window_view(x_pad, (kh, kw), axis=(2, 3))
    # Reshape to (N*H*W, Cin*kh*kw)
    cols = windows.transpose(0, 2, 3, 1, 4, 5).reshape(n * h * w_in, c_in * kh * kw)
    w_mat = w.reshape(c_out, c_in * kh * kw).T
    out = (cols @ w_mat).reshape(n, h, w_in, c_out).transpose(0, 3, 1, 2)
    return out


def _batchnorm2d(x: np.ndarray, weight: np.ndarray, bias: np.ndarray, mean: np.ndarray, var: np.ndarray, eps: float = 1e-5) -> np.ndarray:
    inv_std = 1.0 / np.sqrt(var + eps)
    scale = (weight * inv_std).reshape(1, -1, 1, 1)
    shift = (bias - mean * weight * inv_std).reshape(1, -1, 1, 1)
    return x * scale + shift


def _maxpool2x2(x: np.ndarray) -> np.ndarray:
    n, c, h, w = x.shape
    h2, w2 = h // 2, w // 2
    x_trim = x[:, :, : h2 * 2, : w2 * 2]
    return x_trim.reshape(n, c, h2, 2, w2, 2).max(axis=(3, 5))


def _softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits)
    exps = np.exp(shifted)
    return exps / np.sum(exps)


class TinyGradPatchClassifier:
    def __init__(self, ckpt_path: Path = DEFAULT_CKPT_PATH) -> None:
        self.ckpt_path = ckpt_path
        self.weights: Dict[str, np.ndarray] = {}
        self.classes: List[str] = [
            "rice_blast",
            "rice_bacterial_leaf_blight",
            "rice_brown_spot",
            "rice_tungro",
            "rice_healthy",
        ]
        self.img_size: int = 128
        self.meta: Dict[str, Any] = {}
        self.loaded: bool = False
        self.reload()

    def reload(self) -> bool:
        if not self.ckpt_path.exists():
            self.loaded = False
            return False
        try:
            from safetensors.numpy import load_file

            self.weights = load_file(str(self.ckpt_path))
            meta_path = self.ckpt_path.with_suffix(".json")
            if meta_path.exists():
                self.meta = json.loads(meta_path.read_text(encoding="utf-8"))
                if isinstance(self.meta.get("classes"), list) and self.meta["classes"]:
                    self.classes = [str(c) for c in self.meta["classes"]]
                if self.meta.get("img_size"):
                    self.img_size = int(self.meta["img_size"])
            self.loaded = "head.weight" in self.weights
            return self.loaded
        except Exception:
            self.loaded = False
            return False

    def _forward_block(self, x: np.ndarray, prefix: str) -> np.ndarray:
        w = self.weights[f"{prefix}.conv.weight"]
        bn_w = self.weights[f"{prefix}.bn.weight"]
        bn_b = self.weights[f"{prefix}.bn.bias"]
        bn_m = self.weights[f"{prefix}.bn.running_mean"]
        bn_v = self.weights[f"{prefix}.bn.running_var"]
        x = _conv2d_nchw(x, w, padding=1)
        x = _batchnorm2d(x, bn_w, bn_b, bn_m, bn_v)
        x = np.maximum(0.0, x)
        return _maxpool2x2(x)

    def predict_image(self, pil_image: Image.Image) -> Optional[Dict[str, Any]]:
        if not self.loaded:
            return None
        rgb = pil_image.convert("RGB").resize((self.img_size, self.img_size), Image.BILINEAR)
        arr = np.asarray(rgb, dtype=np.float32) / 255.0
        x = np.transpose(arr, (2, 0, 1))[None, ...]  # (1, 3, H, W)

        for blk in ("block1", "block2", "block3", "block4"):
            x = self._forward_block(x, blk)

        gap = x.mean(axis=(2, 3))[0]  # (96,)
        logits = gap @ self.weights["head.weight"].T + self.weights["head.bias"]
        probs = _softmax(logits)
        top_idx = int(np.argmax(probs))

        return {
            "class_name": self.classes[top_idx],
            "confidence": round(float(probs[top_idx]), 4),
            "probabilities": {c: round(float(p), 4) for c, p in zip(self.classes, probs)},
        }

    def status(self) -> Dict[str, Any]:
        return {
            "loaded": self.loaded,
            "trained_with": "tinygrad",
            "checkpoint": str(self.ckpt_path) if self.loaded else None,
            "img_size": self.img_size,
            "classes": self.classes,
            "best_val_acc": self.meta.get("best_val_acc"),
        }


tinygrad_patch_classifier = TinyGradPatchClassifier()
