# AgriVision Computer Vision Service (YOLO11)

Microservice FastAPI untuk menjalankan inferensi model YOLO (`best.pt` atau `best.onnx`) pada gambar daun padi.

## 1. Letakkan File Model
Unduh `best.pt` (atau `best.onnx`) dari Google Drive hasil training Colab (`AgriVision/Models/agrivision_padi_v1/weights/`) dan simpan ke:
- `cv-service/weights/best.pt`

## 2. Install & Jalankan
```bash
cd cv-service
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8001
```

Cek status: `http://127.0.0.1:8001/health`
