# AgriVision — TinyGrad Experiments

Eksperimen R&D terisolasi menggunakan [tinygrad](https://github.com/tinygrad/tinygrad) untuk klasifikasi 5 kelas penyakit daun padi (`rice_blast`, `rice_bacterial_leaf_blight`, `rice_brown_spot`, `rice_tungro`, `rice_healthy`).

Environment ini terpisah dari `cv-service/.venv` agar layanan produksi tetap aman.

## Tahap 1: Setup & Verifikasi Environment
```powershell
.\.venv\Scripts\python.exe check_env.py
```

## Tahap 2: Uji Dataset Adapter
```powershell
.\.venv\Scripts\python.exe dataset.py --img-size 128 --batch-size 4
# Atau dengan folder Dataset_Processed lokal:
.\.venv\Scripts\python.exe dataset.py --data-dir "D:\path\to\Dataset_Processed" --split train
```

## Tahap 3: Model & Overfit Sanity Check / Training
```powershell
# Sanity check overfit 1 batch:
.\.venv\Scripts\python.exe train.py --overfit-one-batch --steps 10 --batch-size 4
# Training penuh dengan dataset lokal:
.\.venv\Scripts\python.exe train.py --data-dir "D:\path\to\Dataset_Processed" --epochs 15 --batch-size 8
```

## Tahap 4: Evaluasi & Benchmark Latensi
```powershell
.\.venv\Scripts\python.exe eval.py --img-size 128 --batch-size 4
```
