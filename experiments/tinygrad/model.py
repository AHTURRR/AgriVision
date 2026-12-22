"""
Tahap 3: Arsitektur CNN Ringan (RiceTinyCNN) di TinyGrad
untuk klasifikasi 5 kelas penyakit daun padi (input 128x128 atau 224x224).
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Dict, List

import numpy as np
from tinygrad import Tensor, nn
from tinygrad.nn.state import get_state_dict, load_state_dict, safe_load, safe_save


class ConvBlock:
    def __init__(self, in_ch: int, out_ch: int, pool: bool = True) -> None:
        self.conv = nn.Conv2d(in_ch, out_ch, kernel_size=3, padding=1, bias=False)
        self.bn = nn.BatchNorm2d(out_ch)
        self.pool = pool

    def __call__(self, x: Tensor) -> Tensor:
        x = self.bn(self.conv(x)).relu()
        if self.pool:
            x = x.max_pool2d((2, 2))
        return x


class RiceTinyCNN:
    """4-stage compact CNN with Global Average Pooling (~85K parameters)."""

    def __init__(self, num_classes: int = 5) -> None:
        self.block1 = ConvBlock(3, 16, pool=True)
        self.block2 = ConvBlock(16, 32, pool=True)
        self.block3 = ConvBlock(32, 64, pool=True)
        self.block4 = ConvBlock(64, 96, pool=True)
        self.head = nn.Linear(96, num_classes)

    def __call__(self, x: Tensor) -> Tensor:
        x = self.block1(x)
        x = self.block2(x)
        x = self.block3(x)
        x = self.block4(x)
        x = x.mean(axis=(2, 3))  # Global Average Pooling -> (B, 96)
        x = x.dropout(0.2)
        return self.head(x)


def count_parameters(model: RiceTinyCNN) -> int:
    return sum(p.numel() for p in nn.state.get_parameters(model))


def save_checkpoint(model: RiceTinyCNN, out_path: Path, classes: List[str], meta: Dict) -> None:
    """Write standard .safetensors directly without leaving Windows mmap locks."""
    import struct

    out_path.parent.mkdir(parents=True, exist_ok=True)
    state = get_state_dict(model)
    arrays = {k: np.ascontiguousarray(v.numpy()) for k, v in state.items()}

    dtype_map = {
        "float32": "F32",
        "float16": "F16",
        "int32": "I32",
        "int64": "I64",
        "uint8": "U8",
        "bool": "BOOL",
    }
    header: Dict[str, Dict] = {}
    offset = 0
    chunks: List[bytes] = []
    for name, arr in arrays.items():
        raw = arr.tobytes()
        dt_name = dtype_map.get(str(arr.dtype), "F32")
        header[name] = {
            "dtype": dt_name,
            "shape": list(arr.shape),
            "data_offsets": [offset, offset + len(raw)],
        }
        offset += len(raw)
        chunks.append(raw)

    hdr_bytes = json.dumps(header, separators=(",", ":")).encode("utf-8")
    pad = (-len(hdr_bytes)) % 8
    hdr_bytes += b" " * pad

    with open(out_path, "wb") as f:
        f.write(struct.pack("<Q", len(hdr_bytes)))
        f.write(hdr_bytes)
        for ch in chunks:
            f.write(ch)

    meta_path = out_path.with_suffix(".json")
    meta_payload = {"classes": classes, **meta}
    meta_path.write_text(json.dumps(meta_payload, indent=2), encoding="utf-8")


def load_checkpoint(model: RiceTinyCNN, ckpt_path: Path) -> Dict:
    state = safe_load(str(ckpt_path))
    load_state_dict(model, state)
    meta_path = ckpt_path.with_suffix(".json")
    if meta_path.exists():
        return json.loads(meta_path.read_text(encoding="utf-8"))
    return {}
