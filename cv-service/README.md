# AgriVision Unified Backend & Computer Vision Service (FastAPI)

Satu server Python tunggal yang menangani seluruh API AgriVision (`/api/v1/*`, `/storage/*`) sekaligus inferensi Computer Vision (**YOLO11 + CLIP Gatekeeper + Qdrant RAG**).

## 1. Letakkan File Model
Unduh `best.pt` (dan opsional `best_cls.pt` dari notebook v2) ke:
- `cv-service/weights/best.pt`

## 2. Konfigurasi `.env`
Salin `.env.example` ke `.env`. Default mode produksi ringan:
- `ENABLE_OLLAMA_SYNTHESIS=false` (inferensi cepat < 1–2 detik memakai `disease_kb.json` + severity + telemetri)
- `ENABLE_QDRANT_RAG=true`
- `ENABLE_CLIP_GATEKEEPER=true`

## 3. Install & Jalankan
```powershell
cd cv-service
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```

Atau dari root proyek:
```powershell
npm run backend:py
```

- Health check: `http://127.0.0.1:8000/health`
- Swagger API Docs: `http://127.0.0.1:8000/docs`
