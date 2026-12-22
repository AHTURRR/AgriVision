"""
Tahap 4: Evaluasi Model TinyGrad (RiceTinyCNN) & Benchmark Latensi Inferensi.
Menghitung overall accuracy, 5x5 confusion matrix, dan latensi inferensi per gambar (ms).
"""

from __future__ import annotations

import argparse
import os
import time
from pathlib import Path

# Sanitasi DEBUG non-numerik sebelum import tinygrad
if not os.getenv("DEBUG", "0").lstrip("-").isdigit():
    os.environ["DEBUG"] = "0"

import numpy as np
from tinygrad import Device, Tensor

from dataset import RiceLeafDataset
from model import RiceTinyCNN, load_checkpoint


DEFAULT_CKPT = Path(__file__).resolve().parent / "checkpoints" / "rice_tiny_cnn.safetensors"


def evaluate(
    model: RiceTinyCNN,
    ds: RiceLeafDataset,
    batch_size: int = 4,
) -> dict:
    n_cls = len(ds.classes)
    conf_mat = np.zeros((n_cls, n_cls), dtype=np.int32)
    latencies_ms = []

    for x_np, y_np in ds.iter_batches(batch_size=batch_size):
        t0 = time.perf_counter()
        logits = model(Tensor(x_np)).numpy()
        dt_ms = (time.perf_counter() - t0) * 1000.0
        latencies_ms.append(dt_ms / max(1, len(y_np)))

        preds = np.argmax(logits, axis=1)
        for true_id, pred_id in zip(y_np.tolist(), preds.tolist()):
            if 0 <= true_id < n_cls and 0 <= pred_id < n_cls:
                conf_mat[true_id, pred_id] += 1

    total = int(conf_mat.sum())
    correct = int(np.trace(conf_mat))
    acc = (correct / total) if total > 0 else 0.0

    # Warm single-image latency benchmark (1x3xHxW)
    single_x = np.zeros((1, 3, ds.img_size, ds.img_size), dtype=np.float32)
    t_cold0 = time.perf_counter()
    _ = model(Tensor(single_x)).numpy()
    cold_ms = (time.perf_counter() - t_cold0) * 1000.0

    warm_times = []
    for _ in range(5):
        tw0 = time.perf_counter()
        _ = model(Tensor(single_x)).numpy()
        warm_times.append((time.perf_counter() - tw0) * 1000.0)

    return {
        "total": total,
        "correct": correct,
        "accuracy": acc,
        "confusion_matrix": conf_mat,
        "cold_single_ms": cold_ms,
        "warm_single_mean_ms": float(np.mean(warm_times)),
        "warm_single_min_ms": float(np.min(warm_times)),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate RiceTinyCNN checkpoint")
    parser.add_argument("--data-dir", type=str, default="")
    parser.add_argument("--split", type=str, default="val")
    parser.add_argument("--img-size", type=int, default=128)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--max-per-class", type=int, default=100)
    parser.add_argument("--ckpt", type=str, default=str(DEFAULT_CKPT))
    args = parser.parse_args()

    ckpt_path = Path(args.ckpt)
    if not ckpt_path.exists():
        raise FileNotFoundError(f"Checkpoint tidak ditemukan: {ckpt_path}. Jalankan train.py terlebih dahulu.")

    ds_dir = Path(args.data_dir) if args.data_dir else None
    ds, mode = RiceLeafDataset.from_auto(
        ds_dir, split=args.split, img_size=args.img_size, augment=False, balanced=False, max_per_class=args.max_per_class
    )

    model = RiceTinyCNN(num_classes=len(ds.classes))
    meta = load_checkpoint(model, ckpt_path)

    print(f"Device       : {Device.DEFAULT}")
    print(f"Checkpoint   : {ckpt_path.name} (meta={meta})")
    print(f"Dataset Mode : {mode} ({len(ds.samples)} samples)")

    res = evaluate(model, ds, batch_size=args.batch_size)
    print(f"Accuracy     : {res['accuracy'] * 100:.1f}% ({res['correct']}/{res['total']})")
    print(f"Cold 1-img   : {res['cold_single_ms']:.1f} ms")
    print(f"Warm 1-img   : {res['warm_single_mean_ms']:.1f} ms (min={res['warm_single_min_ms']:.1f} ms)")

    print("\nConfusion Matrix (rows=true, cols=pred):")
    short_names = [c.replace("rice_", "")[:10] for c in ds.classes]
    print("              " + " ".join(f"{s:>10s}" for s in short_names))
    for i, row in enumerate(res["confusion_matrix"]):
        print(f"  {short_names[i]:<11s} " + " ".join(f"{int(v):10d}" for v in row))

    print("STATUS: TINYGRAD_EVAL_OK")


if __name__ == "__main__":
    main()
