"""
Tahap 2: Dataset Adapter untuk Eksperimen TinyGrad AgriVision.
Mendukung 3 sumber data:
  1. YOLO format (data.yaml + train/valid/test/images & labels) -> otomatis crop patch per bounding box
  2. Folder klasifikasi (split/<class_name>/*)
  3. Smoke mode lokal (memakai active_learning_dataset + diagnoses_images lokal untuk uji pipeline cepat)
"""

from __future__ import annotations

import argparse
import json
import random
import time
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, Iterator, List, Optional, Sequence, Tuple

import numpy as np
from PIL import Image, ImageEnhance

ROOT_DIR = Path(__file__).resolve().parents[2]
KB_PATH = ROOT_DIR / "cv-service" / "disease_kb.json"
ACTIVE_MANIFEST = ROOT_DIR / "cv-service" / "active_learning_dataset" / "manifest.jsonl"
DIAG_IMG_DIR = ROOT_DIR / "backend" / "storage" / "app" / "public" / "diagnoses_images"
LOCAL_YOLO_D = Path(r"D:\Rice Disease.v1i.yolov8")
LOCAL_BD_D = Path(r"D:\RiceLeafDiseaseBD\RiceLeafDiseaseBD\Annotated images ( visual with labels)")

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}

_ALIAS_TO_CANONICAL: Dict[str, str] = {
    "rice_blast": "rice_blast",
    "blast": "rice_blast",
    "rice_bacterial_leaf_blight": "rice_bacterial_leaf_blight",
    "bacterialblight": "rice_bacterial_leaf_blight",
    "bacterial_leaf_blight": "rice_bacterial_leaf_blight",
    "blb": "rice_bacterial_leaf_blight",
    "rice_brown_spot": "rice_brown_spot",
    "brown spot": "rice_brown_spot",
    "brown_spot": "rice_brown_spot",
    "rice_tungro": "rice_tungro",
    "tungro": "rice_tungro",
    "rice tungro": "rice_tungro",
    "rice_healthy": "rice_healthy",
    "healthy": "rice_healthy",
}


def canonicalize_label(raw_name: str) -> Optional[str]:
    return _ALIAS_TO_CANONICAL.get(raw_name.strip().lower())


def load_canonical_classes() -> List[str]:
    if KB_PATH.exists():
        kb = json.loads(KB_PATH.read_text(encoding="utf-8"))
        return list(kb.keys())
    return [
        "rice_blast",
        "rice_bacterial_leaf_blight",
        "rice_brown_spot",
        "rice_tungro",
        "rice_healthy",
    ]


@dataclass(frozen=True)
class SampleItem:
    image_path: Path
    label_idx: int
    class_name: str
    # Normalized YOLO bbox (xc, yc, w, h) in [0, 1]; None means full image
    bbox_norm: Optional[Tuple[float, float, float, float]] = None


def _parse_simple_yaml_names(yaml_path: Path) -> Dict[int, str]:
    """Minimal YAML parser for data.yaml `names:` without requiring PyYAML."""
    lines = yaml_path.read_text(encoding="utf-8").splitlines()
    names: Dict[int, str] = {}
    in_names = False
    for raw in lines:
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("names:"):
            in_names = True
            inline = line.split(":", 1)[1].strip()
            if inline.startswith("[") and inline.endswith("]"):
                items = [x.strip().strip("'\"") for x in inline[1:-1].split(",") if x.strip()]
                return {i: name for i, name in enumerate(items)}
            continue
        if in_names:
            if not raw.startswith((" ", "\t", "-")):
                break
            if line.startswith("-"):
                idx = len(names)
                names[idx] = line[1:].strip().strip("'\"")
            elif ":" in line:
                k, v = line.split(":", 1)
                if k.strip().isdigit():
                    names[int(k.strip())] = v.strip().strip("'\"")
    return names


def collect_yolo_samples(
    dataset_root: Path,
    split: str = "train",
    canonical_classes: Optional[Sequence[str]] = None,
) -> List[SampleItem]:
    classes = list(canonical_classes or load_canonical_classes())
    class_to_idx = {c: i for i, c in enumerate(classes)}

    yaml_path = dataset_root / "data.yaml"
    yaml_names = _parse_simple_yaml_names(yaml_path) if yaml_path.exists() else {}

    split_dir_name = "valid" if split == "val" and (dataset_root / "valid").exists() else split
    img_dir = dataset_root / split_dir_name / "images"
    lbl_dir = dataset_root / split_dir_name / "labels"
    if not img_dir.exists() or not lbl_dir.exists():
        return []

    samples: List[SampleItem] = []
    for lbl_path in sorted(lbl_dir.glob("*.txt")):
        img_candidates = [p for p in img_dir.glob(lbl_path.stem + ".*") if p.suffix.lower() in IMAGE_EXTS]
        if not img_candidates:
            continue
        img_path = img_candidates[0]
        for row in lbl_path.read_text(encoding="utf-8").splitlines():
            parts = row.strip().split()
            if len(parts) < 5:
                continue
            cls_id = int(parts[0])
            raw_cls_name = yaml_names.get(cls_id, classes[cls_id] if cls_id < len(classes) else f"class_{cls_id}")
            cls_name = canonicalize_label(raw_cls_name)
            if not cls_name or cls_name not in class_to_idx:
                continue
            xc, yc, w, h = (float(parts[1]), float(parts[2]), float(parts[3]), float(parts[4]))
            samples.append(
                SampleItem(
                    image_path=img_path,
                    label_idx=class_to_idx[cls_name],
                    class_name=cls_name,
                    bbox_norm=(xc, yc, w, h),
                )
            )
    return samples


def collect_folder_samples(
    dataset_root: Path,
    split: str = "train",
    canonical_classes: Optional[Sequence[str]] = None,
) -> List[SampleItem]:
    classes = list(canonical_classes or load_canonical_classes())
    split_dir = dataset_root / split
    if not split_dir.exists():
        split_dir = dataset_root

    samples: List[SampleItem] = []
    for idx, cls_name in enumerate(classes):
        cls_dir = split_dir / cls_name
        if not cls_dir.exists():
            continue
        for p in sorted(cls_dir.iterdir()):
            if p.is_file() and p.suffix.lower() in IMAGE_EXTS:
                samples.append(SampleItem(image_path=p, label_idx=idx, class_name=cls_name))
    return samples


def collect_local_d_combined(
    split: str = "train",
    max_per_class: int = 120,
    val_ratio: float = 0.2,
    seed: int = 42,
    canonical_classes: Optional[Sequence[str]] = None,
) -> List[SampleItem]:
    """Combines D:\\Rice Disease.v1i.yolov8 and D:\\RiceLeafDiseaseBD into a balanced 5-class split."""
    classes = list(canonical_classes or load_canonical_classes())
    class_to_idx = {c: i for i, c in enumerate(classes)}
    by_class: Dict[str, List[SampleItem]] = {c: [] for c in classes}

    if LOCAL_YOLO_D.exists():
        for item in collect_yolo_samples(LOCAL_YOLO_D, split="train", canonical_classes=classes):
            by_class[item.class_name].append(item)

    if LOCAL_BD_D.exists():
        for sub in sorted(LOCAL_BD_D.iterdir()):
            if not sub.is_dir():
                continue
            canon = canonicalize_label(sub.name)
            if not canon or canon not in class_to_idx:
                continue
            for p in sorted(sub.rglob("*")):
                if p.is_file() and p.suffix.lower() in IMAGE_EXTS:
                    by_class[canon].append(SampleItem(image_path=p, label_idx=class_to_idx[canon], class_name=canon))

    rng = random.Random(seed)
    selected: List[SampleItem] = []
    for c in classes:
        pool = list(by_class[c])
        if not pool:
            continue
        rng.shuffle(pool)
        cap = min(len(pool), max(10, int(max_per_class / (1.0 - val_ratio))))
        pool = pool[:cap]
        split_idx = max(1, int(len(pool) * (1.0 - val_ratio)))
        part = pool[:split_idx] if split == "train" else pool[split_idx:]
        selected.extend(part)
    return selected


def collect_smoke_samples(canonical_classes: Optional[Sequence[str]] = None) -> List[SampleItem]:
    """Builds a lightweight local smoke-test sample list from repo images."""
    classes = list(canonical_classes or load_canonical_classes())
    class_to_idx = {c: i for i, c in enumerate(classes)}
    samples: List[SampleItem] = []

    if ACTIVE_MANIFEST.exists():
        for line in ACTIVE_MANIFEST.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            rec = json.loads(line)
            p = Path(rec.get("image_path", ""))
            code = rec.get("disease_code", "")
            if p.exists() and code in class_to_idx:
                samples.append(SampleItem(image_path=p, label_idx=class_to_idx[code], class_name=code))

    if DIAG_IMG_DIR.exists():
        local_imgs = [p for p in sorted(DIAG_IMG_DIR.iterdir()) if p.is_file() and p.suffix.lower() in IMAGE_EXTS]
        for i, p in enumerate(local_imgs):
            # Assign deterministic pseudo-labels across the 5 classes purely for pipeline smoke testing
            idx = i % len(classes)
            samples.append(SampleItem(image_path=p, label_idx=idx, class_name=classes[idx]))

    return samples


def _crop_and_preprocess(
    item: SampleItem,
    img_size: int = 128,
    bbox_pad: float = 0.12,
    augment: bool = False,
    rng: Optional[random.Random] = None,
) -> np.ndarray:
    rng = rng or random
    with Image.open(item.image_path) as im:
        rgb = im.convert("RGB")
        w_img, h_img = rgb.size

        if item.bbox_norm is not None:
            xc, yc, bw, bh = item.bbox_norm
            pad_w = bw * (1.0 + bbox_pad * 2.0)
            pad_h = bh * (1.0 + bbox_pad * 2.0)
            x1 = max(0, int((xc - pad_w / 2.0) * w_img))
            y1 = max(0, int((yc - pad_h / 2.0) * h_img))
            x2 = min(w_img, int((xc + pad_w / 2.0) * w_img))
            y2 = min(h_img, int((yc + pad_h / 2.0) * h_img))
            if x2 - x1 >= 8 and y2 - y1 >= 8:
                rgb = rgb.crop((x1, y1, x2, y2))

        if augment:
            if rng.random() < 0.5:
                rgb = rgb.transpose(Image.FLIP_LEFT_RIGHT)
            if rng.random() < 0.25:
                rgb = rgb.transpose(Image.FLIP_TOP_BOTTOM)
            if rng.random() < 0.5:
                rgb = ImageEnhance.Brightness(rgb).enhance(rng.uniform(0.85, 1.15))
            if rng.random() < 0.4:
                rgb = ImageEnhance.Contrast(rgb).enhance(rng.uniform(0.88, 1.12))

        resized = rgb.resize((img_size, img_size), Image.BILINEAR)
        arr = np.asarray(resized, dtype=np.float32) / 255.0  # (H, W, 3)
        return np.transpose(arr, (2, 0, 1))  # NCHW -> (3, H, W)


class RiceLeafDataset:
    def __init__(
        self,
        samples: List[SampleItem],
        classes: List[str],
        img_size: int = 128,
        augment: bool = False,
        balanced: bool = True,
        seed: int = 42,
    ) -> None:
        self.samples = samples
        self.classes = classes
        self.img_size = img_size
        self.augment = augment
        self.balanced = balanced
        self.rng = random.Random(seed)

    @classmethod
    def from_auto(
        cls,
        dataset_dir: Optional[Path] = None,
        split: str = "train",
        img_size: int = 128,
        augment: bool = False,
        balanced: bool = True,
        max_per_class: int = 120,
        seed: int = 42,
    ) -> Tuple["RiceLeafDataset", str]:
        classes = load_canonical_classes()
        if dataset_dir is not None and dataset_dir.exists():
            yolo_samples = collect_yolo_samples(dataset_dir, split=split, canonical_classes=classes)
            if yolo_samples:
                return cls(yolo_samples, classes, img_size=img_size, augment=augment, balanced=balanced, seed=seed), "yolo"
            folder_samples = collect_folder_samples(dataset_dir, split=split, canonical_classes=classes)
            if folder_samples:
                return cls(folder_samples, classes, img_size=img_size, augment=augment, balanced=balanced, seed=seed), "folder"

        if dataset_dir is None and (LOCAL_YOLO_D.exists() or LOCAL_BD_D.exists()):
            d_samples = collect_local_d_combined(
                split=split,
                max_per_class=max_per_class,
                seed=seed,
                canonical_classes=classes,
            )
            if d_samples:
                return cls(d_samples, classes, img_size=img_size, augment=augment, balanced=balanced, seed=seed), "local_d_combined"

        smoke_samples = collect_smoke_samples(canonical_classes=classes)
        return cls(smoke_samples, classes, img_size=img_size, augment=augment, balanced=balanced, seed=seed), "smoke_local"

    def class_counts(self) -> Dict[str, int]:
        counts = Counter(s.class_name for s in self.samples)
        return {c: counts.get(c, 0) for c in self.classes}

    def iter_batches(self, batch_size: int = 8) -> Iterator[Tuple[np.ndarray, np.ndarray]]:
        if not self.samples:
            return

        if self.balanced and self.augment:
            by_cls: Dict[int, List[SampleItem]] = {}
            for s in self.samples:
                by_cls.setdefault(s.label_idx, []).append(s)
            max_n = max(len(v) for v in by_cls.values())
            ordered: List[SampleItem] = []
            for items in by_cls.values():
                if len(items) < max_n:
                    ordered.extend(items + self.rng.choices(items, k=max_n - len(items)))
                else:
                    ordered.extend(items)
        else:
            ordered = list(self.samples)

        if self.augment:
            self.rng.shuffle(ordered)

        for start in range(0, len(ordered), batch_size):
            batch_items = ordered[start : start + batch_size]
            xs = np.stack(
                [_crop_and_preprocess(it, img_size=self.img_size, augment=self.augment, rng=self.rng) for it in batch_items],
                axis=0,
            ).astype(np.float32)
            ys = np.array([it.label_idx for it in batch_items], dtype=np.int32)
            yield xs, ys


def main() -> None:
    parser = argparse.ArgumentParser(description="Test AgriVision TinyGrad Dataset Adapter")
    parser.add_argument("--data-dir", type=str, default="", help="Optional path ke Dataset_Processed")
    parser.add_argument("--split", type=str, default="train")
    parser.add_argument("--img-size", type=int, default=128)
    parser.add_argument("--batch-size", type=int, default=4)
    args = parser.parse_args()

    t0 = time.perf_counter()
    ds_dir = Path(args.data_dir) if args.data_dir else None
    ds, mode = RiceLeafDataset.from_auto(ds_dir, split=args.split, img_size=args.img_size, augment=True, balanced=True)
    print(f"Dataset Mode  : {mode}")
    print(f"Total Samples : {len(ds.samples)}")
    print(f"Class Counts  : {ds.class_counts()}")

    batches = list(ds.iter_batches(batch_size=args.batch_size))
    dt_ms = (time.perf_counter() - t0) * 1000.0
    if batches:
        x0, y0 = batches[0]
        print(f"Total Batches : {len(batches)}")
        print(f"Batch 0 X     : shape={x0.shape}, dtype={x0.dtype}, min={x0.min():.3f}, max={x0.max():.3f}")
        print(f"Batch 0 Y     : shape={y0.shape}, dtype={y0.dtype}, labels={y0.tolist()}")
    print(f"Load Elapsed  : {dt_ms:.1f} ms")
    print("STATUS: DATASET_ADAPTER_OK")


if __name__ == "__main__":
    main()
