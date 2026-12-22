"""
Tahap 3: Training & Overfit Sanity Check untuk RiceTinyCNN (TinyGrad OpenCL GPU).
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
from tinygrad import Device, Tensor, nn

from dataset import RiceLeafDataset
from model import RiceTinyCNN, count_parameters, save_checkpoint


DEFAULT_CKPT = Path(__file__).resolve().parent / "checkpoints" / "rice_tiny_cnn.safetensors"


def batch_accuracy(logits_np: np.ndarray, targets_np: np.ndarray) -> float:
    preds = np.argmax(logits_np, axis=1)
    return float(np.mean(preds == targets_np))


def run_overfit_one_batch(
    ds: RiceLeafDataset,
    model: RiceTinyCNN,
    opt: nn.optim.Adam,
    batch_size: int,
    steps: int,
) -> dict:
    batches = list(ds.iter_batches(batch_size=batch_size))
    if not batches:
        raise RuntimeError("Dataset kosong, tidak ada batch untuk diuji.")

    x_np, y_np = batches[0]
    x_t = Tensor(x_np)
    y_t = Tensor(y_np)

    print(f"Overfit Sanity Check on 1 batch (shape={x_np.shape}, labels={y_np.tolist()})")
    losses = []
    accs = []
    t_start = time.perf_counter()

    for step in range(1, steps + 1):
        t0 = time.perf_counter()
        with Tensor.train():
            opt.zero_grad()
            logits = model(x_t)
            loss = logits.sparse_categorical_crossentropy(y_t)
            loss.backward()
            opt.step()

        loss_val = float(loss.numpy())
        acc_val = batch_accuracy(logits.numpy(), y_np)
        dt_ms = (time.perf_counter() - t0) * 1000.0
        losses.append(loss_val)
        accs.append(acc_val)
        print(f"  step {step:02d}/{steps} | loss={loss_val:.4f} | acc={acc_val * 100:5.1f}% | {dt_ms:7.1f} ms")

    total_s = time.perf_counter() - t_start
    return {
        "mode": "overfit_one_batch",
        "steps": steps,
        "initial_loss": round(losses[0], 4),
        "final_loss": round(losses[-1], 4),
        "final_acc": round(accs[-1], 4),
        "total_sec": round(total_s, 2),
    }


def run_epochs(
    ds_train: RiceLeafDataset,
    ds_val: RiceLeafDataset,
    model: RiceTinyCNN,
    opt: nn.optim.Adam,
    batch_size: int,
    epochs: int,
    ckpt_path: Path,
) -> dict:
    best_acc = -1.0
    history = []

    for ep in range(1, epochs + 1):
        t0 = time.perf_counter()
        ep_losses = []
        ep_accs = []

        for x_np, y_np in ds_train.iter_batches(batch_size=batch_size):
            x_t = Tensor(x_np)
            y_t = Tensor(y_np)
            with Tensor.train():
                opt.zero_grad()
                logits = model(x_t)
                loss = logits.sparse_categorical_crossentropy(y_t)
                loss.backward()
                opt.step()
            ep_losses.append(float(loss.numpy()))
            ep_accs.append(batch_accuracy(logits.numpy(), y_np))

        val_accs = []
        for x_np, y_np in ds_val.iter_batches(batch_size=batch_size):
            logits = model(Tensor(x_np))
            val_accs.append(batch_accuracy(logits.numpy(), y_np))

        train_loss = float(np.mean(ep_losses)) if ep_losses else 0.0
        train_acc = float(np.mean(ep_accs)) if ep_accs else 0.0
        val_acc = float(np.mean(val_accs)) if val_accs else train_acc
        dt_s = time.perf_counter() - t0
        history.append({"epoch": ep, "train_loss": train_loss, "train_acc": train_acc, "val_acc": val_acc})
        print(f"Epoch {ep:02d}/{epochs} | loss={train_loss:.4f} | train_acc={train_acc*100:.1f}% | val_acc={val_acc*100:.1f}% | {dt_s:.1f}s")

        if val_acc >= best_acc:
            best_acc = val_acc
            save_checkpoint(
                model,
                ckpt_path,
                classes=ds_train.classes,
                meta={"best_val_acc": round(best_acc, 4), "epochs": ep, "img_size": ds_train.img_size},
            )

    return {"mode": "train_epochs", "best_val_acc": round(best_acc, 4), "history": history}


def main() -> None:
    parser = argparse.ArgumentParser(description="Train RiceTinyCNN with TinyGrad")
    parser.add_argument("--data-dir", type=str, default="")
    parser.add_argument("--img-size", type=int, default=128)
    parser.add_argument("--batch-size", type=int, default=4)
    parser.add_argument("--lr", type=float, default=3e-3)
    parser.add_argument("--epochs", type=int, default=8)
    parser.add_argument("--max-per-class", type=int, default=100)
    parser.add_argument("--overfit-one-batch", action="store_true")
    parser.add_argument("--steps", type=int, default=10)
    parser.add_argument("--ckpt", type=str, default=str(DEFAULT_CKPT))
    args = parser.parse_args()

    ds_dir = Path(args.data_dir) if args.data_dir else None
    ds_train, mode = RiceLeafDataset.from_auto(
        ds_dir, split="train", img_size=args.img_size, augment=not args.overfit_one_batch, balanced=True, max_per_class=args.max_per_class
    )
    ds_val, _ = RiceLeafDataset.from_auto(
        ds_dir, split="val", img_size=args.img_size, augment=False, balanced=False, max_per_class=args.max_per_class
    )

    model = RiceTinyCNN(num_classes=len(ds_train.classes))
    opt = nn.optim.Adam(nn.state.get_parameters(model), lr=args.lr)

    print(f"Device        : {Device.DEFAULT}")
    print(f"Dataset Mode  : {mode} ({len(ds_train.samples)} train samples)")
    print(f"Parameters    : {count_parameters(model):,}")

    ckpt_path = Path(args.ckpt)
    if args.overfit_one_batch:
        summary = run_overfit_one_batch(ds_train, model, opt, batch_size=args.batch_size, steps=args.steps)
        save_checkpoint(model, ckpt_path, classes=ds_train.classes, meta=summary)
    else:
        summary = run_epochs(ds_train, ds_val, model, opt, batch_size=args.batch_size, epochs=args.epochs, ckpt_path=ckpt_path)

    print("Checkpoint    :", ckpt_path)
    print("Summary       :", summary)
    print("STATUS: TINYGRAD_TRAIN_OK")


if __name__ == "__main__":
    main()
