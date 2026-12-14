# Product Requirements Document (PRD) — Model AI Computer Vision (YOLO) AgriVision

> Dokumen ini merupakan spesifikasi teknis dan produk untuk pembangunan, pelatihan (*training*), evaluasi, dan integrasi model **Computer Vision (Object Detection — YOLO)** buatan sendiri pada aplikasi **AgriVision**, dengan prioritas utama deteksi penyakit **daun padi** dan rencana ekspansi ke **daun cabai**.

---

## 1. Ringkasan Dokumen

| Aspek | Detail |
|-------|--------|
| **Nama Modul** | AgriVision Custom Computer Vision Engine (`yolo_cv`) |
| **Pendekatan AI** | Object Detection berbasis **YOLO (YOLO11 / YOLOv8)** dengan *Transfer Learning* |
| **Prioritas Komoditas** | **Fase 1:** Daun Padi *(prioritas utama)* · **Fase 2:** Daun Cabai |
| **Target Integrasi** | Backend Laravel (`AiDiagnosisServiceInterface`) melalui Python Microservice (**FastAPI**) |
| **Status** | 📝 Perencanaan (Siap Eksekusi Training) |

---

## 2. Latar Belakang & Tujuan

### 2.1 Masalah
Saat ini AgriVision bergantung pada provider eksternal berbasis LLM (`gemini`, `ninerouter`) atau simulasi (`mock`). Ketergantungan penuh pada API pihak ketiga menimbulkan beberapa kendala:
- Biaya pemanggilan API per gambar (*token/request cost*) yang meningkat seiring jumlah pengguna.
- Ketergantungan pada kuota, latensi jaringan eksternal, dan ketersediaan layanan pihak ketiga.
- Koordinat sorotan gejala (`heatmapCoords`) dari LLM bersifat estimasi teks, bukan lokalisasi spasial yang presisi.

### 2.2 Tujuan
1. Membangun **model Computer Vision buatan sendiri** yang mampu mendeteksi penyakit pada daun tanaman secara mandiri (*self-hosted*).
2. Menghasilkan **bounding box presisi** untuk lokasi bercak/gejala yang langsung dipetakan ke `heatmapCoords` pada antarmuka AgriVision.
3. Mengintegrasikan model ke arsitektur backend Laravel yang sudah ada melalui kontrak `AiDiagnosisServiceInterface` tanpa mengubah alur frontend.

### 2.3 Alasan Pemilihan YOLO (Object Detection)
- **Tahan terhadap latar belakang lapangan (sawah/kebun):** Mampu melokalisasi daun/bercak di tengah background lumpur, air, gulma, atau daun lain.
- **Lokalisasi spasial nyata:** Bounding box `(x1, y1, x2, y2)` langsung menjadi koordinat visual di UI.
- **Deteksi multi-gejala:** Dapat mendeteksi lebih dari satu bercak atau gejala berbeda dalam satu foto.
- **Penolakan otomatis objek non-target:** Foto blur, tanah, atau objek acak tidak akan memicu deteksi di atas ambang batas *confidence*.

---

## 3. Ruang Lingkup & Daftar Kelas Target

### 3.1 Fase 1 — Daun Padi (Prioritas Utama)
Model `agrivision-padi-v1` ditargetkan mendeteksi penyakit utama pada daun padi serta kondisi daun sehat:

| ID | Nama Kelas (`class_name`) | Nama Penyakit (ID) | Nama Ilmiah / Kategori |
|----|---------------------------|---------------------|------------------------|
| 0 | `rice_blast` | Blas Daun Padi | *Pyricularia oryzae* (Jamur) |
| 1 | `rice_bacterial_leaf_blight` | Hawar Daun Bakteri (Kresek) | *Xanthomonas oryzae* (Bakteri) |
| 2 | `rice_brown_spot` | Bercak Coklat | *Bipolaris oryzae* (Jamur) |
| 3 | `rice_tungro` | Penyakit Tungro | *Rice Tungro Virus* (Virus) |
| 4 | `rice_healthy` | Daun Padi Sehat | Normal / Tidak Bergejala |

> **Catatan Opsional:** Kelas tambahan seperti `rice_leaf_scald` (*Microdochium oryzae*) atau `rice_hispa` (*Dicladispa armigera*) dapat ditambahkan pada iterasi v1.1 sesuai ketersediaan dataset yang memadai.

### 3.2 Fase 2 — Daun Cabai (Ekspansi Berikutnya)
Setelah model padi stabil dan terintegrasi, dibuat model terpisah `agrivision-cabai-v1` (agar akurasi tiap komoditas tetap tinggi dan routing dilakukan otomatis berdasarkan `crop_id` dari Laravel):
- `chili_cercospora_leaf_spot` (Bercak Daun Cercospora)
- `chili_yellow_leaf_curl` (Virus Kuning / Gemini / Keriting)
- `chili_anthracnose` (Antraknosa / Patek)
- `chili_powdery_mildew` (Embun Tepung)
- `chili_healthy` (Daun Cabai Sehat)

---

## 4. Spesifikasi Dataset & Standar Anotasi

### 4.1 Sumber & Volume Data
- **Sumber:** Kombinasi dataset publik penyakit daun padi (Kaggle, Roboflow Universe, Mendeley) dan **foto lapangan asli** dari sawah lokal.
- **Target Volume per Kelas:**
  - **Minimum MVP:** 150–300 gambar per kelas (total ±750–1.500 gambar untuk 5 kelas).
  - **Target Produksi:** ≥ 500 gambar per kelas dengan variasi pencahayaan (pagi, siang terik, mendung), jarak, dan sudut kamera.
- **Proporsi Pembagian (*Split*):**
  - `train`: **80%**
  - `val`: **10%**
  - `test`: **10%** *(wajib berisi foto yang tidak pernah muncul saat training maupun validasi, termasuk foto lapangan asli)*.

### 4.2 Pedoman Anotasi Bounding Box
Agar model tidak bingung saat belajar, aturan pelabelan harus konsisten:
1. **Gejala berupa bercak/lesi jelas** (`rice_blast`, `rice_brown_spot`): Kotakkan area bercak atau kelompok bercak yang jelas pada helai daun.
2. **Gejala menyebar di sepanjang helai daun** (`rice_bacterial_leaf_blight`, `rice_tungro`): Kotakkan **segmen helai daun yang bergejala** (jangan mengkotakkan titik-titik kecil secara acak).
3. **Daun sehat** (`rice_healthy`): Kotakkan helai daun sehat yang terlihat jelas agar model belajar membedakan daun sehat dan sakit.
4. **Background/Negatif:** Sertakan ±5–10% gambar latar belakang sawah/objek acak tanpa label (*empty label file*) agar mengurangi *false positive*.
5. **Tools Anotasi yang Disarankan:** **Roboflow** (web-based, mendukung export langsung format YOLO) atau **Label Studio / CVAT**.

### 4.3 Preprocessing & Augmentasi
- **Preprocessing:** *Auto-Orient* + *Resize* ke `640×640`.
- **Augmentasi yang Diizinkan:** Flip horizontal/vertikal, rotasi ±15°, variasi kecerahan/eksposur ±15%, sedikit blur/noise kamera.
- **Augmentasi yang Dihindari:** Perubahan *hue* / warna ekstrem (karena warna kuning, coklat, dan abu-abu merupakan ciri diagnostik utama penyakit daun).

### 4.4 Struktur Direktori Dataset & `data.yaml`
```text
dataset_padi/
├── data.yaml
├── train/
│   ├── images/
│   └── labels/
├── valid/
│   ├── images/
│   └── labels/
└── test/
    ├── images/
    └── labels/
```

Contoh `data.yaml`:
```yaml
path: /content/dataset_padi
train: train/images
val: valid/images
test: test/images

nc: 5
names:
  0: rice_blast
  1: rice_bacterial_leaf_blight
  2: rice_brown_spot
  3: rice_tungro
  4: rice_healthy
```

---

## 5. Arsitektur Model & Pipeline Training

### 5.1 Strategi Transfer Learning
Model **tidak dilatih dari nol**, melainkan menggunakan *Transfer Learning* dari bobot pretrained COCO milik Ultralytics:
- **Model Utama:** `yolo11s.pt` (atau `yolov8s.pt`) — keseimbangan terbaik antara akurasi dan kecepatan.
- **Model Alternatif Ringan (CPU terbatas):** `yolo11n.pt` (nano).

### 5.2 Lingkungan & Hyperparameter Baseline
- **Lingkungan Training:** Google Colab (GPU T4) atau PC lokal dengan GPU NVIDIA (CUDA) + Python 3.10+ + `ultralytics`.
- **Konfigurasi Awal:**
  - `imgsz`: `640`
  - `epochs`: `80` (dengan `patience=15` untuk *early stopping*)
  - `batch`: `16` (atau `8` jika VRAM terbatas)
  - `optimizer`: `auto` (AdamW/SGD bawaan Ultralytics)
  - `freeze`: `0` (default *full fine-tuning*) atau `freeze=10` jika dataset masih < 100 gambar/kelas.

### 5.3 Artefak & Versioning Model
Setiap hasil training yang lolos evaluasi disimpan dengan penamaan terstruktur:
- Format PyTorch: `weights/agrivision_padi_yolo11s_v1.0.0.pt`
- Format ONNX (untuk inferensi CPU lebih cepat di server produksi): `weights/agrivision_padi_yolo11s_v1.0.0.onnx`
- Metadata training: simpan `results.csv`, `confusion_matrix.png`, dan `args.yaml` sebagai dokumentasi audit model.

---

## 6. Kriteria Evaluasi & Acceptance Criteria

Model dinyatakan **layak masuk tahap integrasi** apabila memenuhi kriteria berikut pada split **`test`**:

| Metrik | Target Minimum (MVP) | Target Produksi |
|--------|----------------------|-----------------|
| **mAP@50** | ≥ 0.75 | ≥ 0.85 |
| **mAP@50-95** | ≥ 0.45 | ≥ 0.60 |
| **Precision (rata-rata)** | ≥ 0.75 | ≥ 0.85 |
| **Recall (rata-rata)** | ≥ 0.75 | ≥ 0.85 |
| **Recall per kelas terendah** | ≥ 0.65 | ≥ 0.75 |
| **Latensi Inferensi (1 gambar)** | < 1.500 ms (CPU) / < 300 ms (GPU) | < 500 ms |

### Pengujian Kualitatif (*Field Sanity Check*)
- Minimal 20 foto sawah nyata di luar dataset publik diuji manual.
- Foto objek non-daun (tangan, tanah, dinding) tidak menghasilkan diagnosis penyakit dengan `confidence >= 0.35`.
- Bounding box yang dihasilkan tepat berada pada area daun/bercak yang sakit.

---

## 7. Arsitektur Integrasi dengan AgriVision

### 7.1 Alur Sistem End-to-End
```mermaid
flowchart LR
    FE["Frontend React (Upload Foto)"] --> API["Laravel API (/api/v1/diagnoses)"]
    API --> Q["Laravel Queue (ProcessDiagnosisJob)"]
    Q --> SVC["YoloCvAiDiagnosisService (PHP)"]
    SVC -- "HTTP POST /predict (multipart)" --> PY["FastAPI CV Service (Python :8001)"]
    PY --> YOLO["Model YOLO (.pt / .onnx)"]
    PY --> KB["Knowledge Base (disease_kb.json)"]
    PY -- "JSON Terstruktur" --> SVC
    SVC --> RES["AiDiagnosisResult -> Database"]
```

### 7.2 Microservice Python (`cv-service/` — FastAPI)
Berjalan terpisah di port `8001` dengan dua endpoint utama:
1. **`GET /health`** — mengembalikan status service, nama model aktif, versi model, dan daftar kelas.
2. **`POST /predict`** — menerima `image` (`multipart/form-data`) dan opsional `crop_id` / `crop_type`.

#### Aturan Logika Inferensi:
- Jalankan prediksi YOLO dengan `conf_threshold = 0.35` dan `iou = 0.45`.
- **Deteksi Tunggal / Multi-deteksi:**
  - Pilih deteksi dengan **`confidence` tertinggi** sebagai diagnosis utama.
  - Jika ada kelas penyakit lain yang terdeteksi di atas ambang batas, tambahkan catatan ringkas pada `limitations` atau `symptoms`.
  - Konversi bounding box utama `(x1, y1, x2, y2)` terhadap ukuran gambar asli `(W, H)` menjadi `heatmap_coords` dalam persentase:
    - `left = (x1 / W) * 100%`
    - `top = (y1 / H) * 100%`
    - `width = ((x2 - x1) / W) * 100%`
    - `height = ((y2 - y1) / H) * 100%`
- **Mapping Knowledge Base (`disease_kb.json`):**
  - Menerjemahkan `class_name` hasil YOLO ke field lengkap yang dibutuhkan AgriVision: `disease_name`, `latin_name`, `category`, `limitations`, `treatment_notes`, `symptoms[]`, dan `actions[]`.
- **Tidak Ada Deteksi (`detections == []`):**
  - Kembalikan `status: "failed"` (atau respons khusus `no_detection`) beserta pesan agar pengguna mengambil ulang foto lebih dekat dan fokus ke permukaan daun.

#### Kontrak Response JSON (`POST /predict`):
```json
{
  "provider": "yolo_cv",
  "model_version": "yolo11s-padi-v1.0.0",
  "status": "completed",
  "confidence_score": 0.8924,
  "disease_name": "Blas Daun Padi",
  "latin_name": "Pyricularia oryzae",
  "category": "Jamur Patogenik Lapangan",
  "limitations": "Analisis difokuskan pada bercak visual di permukaan daun. Pastikan memeriksa pangkal batang dan kelembapan petak sawah.",
  "treatment_notes": "Kurangi pupuk nitrogen berlebih, atur jarak tanam/drainase, dan pertimbangkan fungisida sesuai rekomendasi PPL.",
  "symptoms": [
    {
      "number": 1,
      "title": "Bercak Berbentuk Belah Ketupat",
      "description": "Terdapat lesi memanjang dengan ujung meruncing berwarna abu-abu di tengah dan tepian coklat."
    }
  ],
  "actions": [
    {
      "letter": "A",
      "title": "Pantau Penyebaran di Petak",
      "description": "Periksa rumpun padi sekitar terutama saat kelembapan tinggi atau embun pagi."
    }
  ],
  "heatmap_coords": {
    "top": "34.2%",
    "left": "41.5%",
    "width": "22.8%",
    "height": "18.4%",
    "label": "Blas Daun Padi (89%)"
  }
}
```

### 7.3 Integrasi ke Backend Laravel (`backend/`)
1. **Adapter Baru:** Buat `backend/app/Services/AI/YoloCvAiDiagnosisService.php` yang mengimplementasikan `AiDiagnosisServiceInterface` dan mengembalikan `AiDiagnosisResult`.
2. **Konfigurasi (`backend/config/ai.php`):** Tambahkan blok `'yolo_cv'` (`url`, `timeout`, `conf_threshold`).
3. **Service Binding (`backend/app/Providers/AppServiceProvider.php`):** Daftarkan driver `'yolo_cv'` dan opsional masukkan sebagai prioritas pertama pada mode `'multiprovider'` (Urutan: `YOLO CV → Gemini → Mock`).
4. **Environment (`backend/.env`):**
   ```env
   AI_DRIVER=yolo_cv
   YOLO_CV_URL=http://127.0.0.1:8001/predict
   YOLO_CV_TIMEOUT=30
   ```

---

## 8. Kebutuhan Non-Fungsional & *Continuous Improvement*

- **Keamanan & Validasi:** Tolak file selain `JPEG/PNG/WebP` atau ukuran > 5 MB di sisi FastAPI (sebagai lapis kedua setelah validasi Laravel).
- **Reliabilitas:** Jika service FastAPI tidak aktif atau timeout, Laravel dapat mencatat log error dan (jika menggunakan `multiprovider`) melakukan *fallback* aman tanpa membuat aplikasi crash.
- **Active Learning Loop (Keunggulan AgriVision):** Tabel `diagnosis_verifications` yang sudah ada di database AgriVision mencatat verifikasi dari agronomis (`confirmed`, `uncertain`, `different`). Foto-foto yang dikoreksi agronomis dapat dikumpulkan secara berkala untuk **melatih ulang model v1.1 / v2.0** agar akurasi terus meningkat di kondisi sawah nyata.

---

## 9. Risiko & Mitigasi

| Risiko | Dampak | Mitigasi |
|--------|--------|----------|
| Dataset terlalu bersih (studio) | Akurasi turun drastis saat dipakai petani di sawah | Wajib campur foto lapangan asli + augmentasi pencahayaan/rotasi |
| Ketidakseimbangan jumlah foto antar kelas | Model bias ke kelas yang fotonya paling banyak | Jaga rasio antar kelas maksimal 1:2; tambah foto kelas minoritas |
| Gejala Blas & Bercak Coklat mirip | Sering tertukar di *Confusion Matrix* | Perketat kualitas anotasi & tambah sampel kasus perbatasan (*hard examples*) |
| Server produksi tanpa GPU | Inferensi PyTorch `.pt` lambat | Export ke **ONNX (`best.onnx`)** dengan `onnxruntime` CPU |

---

## 10. Rencana Eksekusi & Milestone

- [ ] **Milestone 1 — Dataset Padi v1:** Pengumpulan foto, anotasi bounding box di Roboflow/Label Studio, split 80/10/10, dan verifikasi `data.yaml`.
- [ ] **Milestone 2 — Training & Evaluasi Model:** Training `yolo11s.pt` di Google Colab GPU, cek `mAP50 >= 0.75` dan `confusion_matrix.png`, export `best.pt` & `best.onnx`.
- [ ] **Milestone 3 — Microservice FastAPI (`cv-service/`):** Bangun endpoint `/health`, `/predict`, konversi `heatmap_coords`, dan lengkapi `disease_kb.json` untuk 5 kelas padi.
- [ ] **Milestone 4 — Integrasi Laravel:** Implementasi `YoloCvAiDiagnosisService.php`, update `config/ai.php`, `AppServiceProvider.php`, dan `.env`.
- [ ] **Milestone 5 — Uji End-to-End & Deploy:** Uji upload foto daun padi dari UI AgriVision sampai hasil diagnosis + kotak sorotan muncul akurat.
- [ ] **Milestone 6 — Ekspansi Cabai (Fase 2):** Ulangi Milestone 1–3 untuk dataset daun cabai dan aktifkan routing berbasis `crop_id`.
