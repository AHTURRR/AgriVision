lanut"""
Tahap 1: Verifikasi Environment & Backend TinyGrad untuk AgriVision.
Menguji device default, sinkronisasi 5 kelas dari cv-service/disease_kb.json,
serta 1x forward + backward + optimizer step pada tensor 2D ConvNet kecil.
"""

from __future__ import annotations

import json
import os
import time
from pathlib import Path

# Sanitize non-numeric DEBUG env var (e.g. DEBUG=WARN) before importing tinygrad
if not os.getenv("DEBUG", "0").lstrip("-").isdigit():
    os.environ["DEBUG"] = "0"

# Let tinygrad auto-select fastest native backend (GPU/OpenCL or LLVM on Windows)
if os.getenv("DEV") == "PYTHON":
    os.environ.pop("DEV", None)

from tinygrad import Device, Tensor, nn
try:
    from tinygrad.helpers import Context
except ImportError:
    Context = None


ROOT_DIR = Path(__file__).resolve().parents[2]
KB_PATH = ROOT_DIR / "cv-service" / "disease_kb.json"


class SmokeConvNet:
    def __init__(self, num_classes: int = 5) -> None:
        self.conv1 = nn.Conv2d(3, 8, kernel_size=3, padding=1)
        self.conv2 = nn.Conv2d(8, 16, kernel_size=3, padding=1)
        self.fc = nn.Linear(16, num_classes)

    def __call__(self, x: Tensor) -> Tensor:
        x = self.conv1(x).relu().max_pool2d((2, 2))
        x = self.conv2(x).relu().max_pool2d((2, 2))
        x = x.mean(axis=(2, 3))  # Global Average Pooling -> (B, 16)
        return self.fc(x)


def main() -> None:
    if KB_PATH.exists():
        kb = json.loads(KB_PATH.read_text(encoding="utf-8"))
        classes = list(kb.keys())
    else:
        classes = [
            "rice_blast",
            "rice_bacterial_leaf_blight",
            "rice_brown_spot",
            "rice_tungro",
            "rice_healthy",
        ]

    print(f"Device.DEFAULT : {Device.DEFAULT}")
    print(f"Classes ({len(classes)})   : {classes}")

    model = SmokeConvNet(num_classes=len(classes))
    opt = nn.optim.Adam(nn.state.get_parameters(model), lr=1e-3)

    x = Tensor.randn(2, 3, 64, 64)
    y = Tensor([0, 3])

    t0 = time.perf_counter()
    ctx = Tensor.train() if hasattr(Tensor, "train") else Context(TRAINING=1)
    with ctx:
        opt.zero_grad()
        logits = model(x)
        loss = logits.sparse_categorical_crossentropy(y)
        loss.backward()
        opt.step()
    loss_1 = float(loss.numpy())
    dt_step_1 = (time.perf_counter() - t0) * 1000.0

    t1 = time.perf_counter()
    ctx2 = Tensor.train() if hasattr(Tensor, "train") else Context(TRAINING=1)
    with ctx2:
        opt.zero_grad()
        logits2 = model(x)
        loss2 = logits2.sparse_categorical_crossentropy(y)
        loss2.backward()
        opt.step()
    loss_2 = float(loss2.numpy())
    dt_step_2 = (time.perf_counter() - t1) * 1000.0

    print(f"Step 1 (compile+run): loss={loss_1:.4f}, time={dt_step_1:.1f} ms")
    print(f"Step 2 (warm cache) : loss={loss_2:.4f}, time={dt_step_2:.1f} ms")
    print("STATUS: TINYGRAD_ENV_OK")


if __name__ == "__main__":
    main()
