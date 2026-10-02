<<<<<<< HEAD

=======
<div align="center">

# 🌿 AgriVision

**Deteksi Penyakit Tanaman Berbasis AI**

Aplikasi web untuk membantu petani dan praktisi pertanian mengidentifikasi penyakit tanaman melalui analisis gambar daun menggunakan Google Gemini AI, melihat hasil diagnosis lengkap, menyimpan riwayat, serta memperoleh rekomendasi penanganan.

[![Laravel](https://img.shields.io/badge/Laravel-13.x-FF2D20?style=flat-square&logo=laravel&logoColor=white)](https://laravel.com)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.x-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Gemini AI](https://img.shields.io/badge/Gemini-2.0--flash-4285F4?style=flat-square&logo=google&logoColor=white)](https://ai.google.dev)

</div>

---

## Daftar Isi

- [Ikhtisar Proyek](#ikhtisar-proyek)
- [Fitur Utama](#fitur-utama)
- [Tampilan Aplikasi](#tampilan-aplikasi)
- [Arsitektur Sistem](#arsitektur-sistem)
- [Technology Stack](#technology-stack)
- [Struktur Proyek](#struktur-proyek)
- [Prasyarat](#prasyarat)
- [Instalasi](#instalasi)
- [Konfigurasi Environment](#konfigurasi-environment)
- [Menjalankan Aplikasi](#menjalankan-aplikasi)
- [Dokumentasi API](#dokumentasi-api)
- [Database](#database)
- [Model AI](#model-ai)
- [Pengujian](#pengujian)
- [Deployment](#deployment)
- [Roadmap](#roadmap)
- [Keterbatasan yang Diketahui](#keterbatasan-yang-diketahui)
- [Kontribusi](#kontribusi)
- [Lisensi](#lisensi)

---

## Ikhtisar Proyek

### Latar Belakang

Penyakit tanaman merupakan salah satu penyebab utama penurunan produktivitas pertanian. Identifikasi yang terlambat atau tidak tepat dapat menyebabkan kerugian signifikan bagi petani. Proses diagnosis konvensional memerlukan keahlian fitopatologi yang tidak selalu tersedia di tingkat lapangan.

### Permasalahan

- Keterbatasan akses petani terhadap ahli penyakit tanaman.
- Diagnosis manual yang lambat dan seringkali tidak akurat.
- Minimnya dokumentasi riwayat penyakit untuk evaluasi pengelolaan lahan.

### Solusi

AgriVision memanfaatkan teknologi **Google Gemini AI** untuk menganalisis gambar daun tanaman secara otomatis. Pengguna cukup mengunggah foto daun yang terindikasi sakit, dan sistem akan memberikan diagnosis penyakit beserta rekomendasi penanganan awal.

### Target Pengguna

- **Petani lapangan** (*farmer*) yang membutuhkan alat bantu identifikasi penyakit secara cepat.
- **Agronomis** yang memerlukan data pendukung untuk keputusan pengelolaan tanaman.
- **Petugas penyuluh pertanian** (*field officer*) yang bertugas mendampingi petani di lapangan.

### Dokumentasi Tambahan

| Dokumen | Deskripsi |
|---------|----------|
| [docs/PRD.md](docs/PRD.md) | Product Requirements Document — spesifikasi kebutuhan produk lengkap |
| [docs/API.md](docs/API.md) | Dokumentasi endpoint API |
| [docs/BACKEND_INTEGRATION_AUDIT.md](docs/BACKEND_INTEGRATION_AUDIT.md) | Audit integrasi backend |
| [docs/MOBILE_MANUAL_TEST_REPORT.md](docs/MOBILE_MANUAL_TEST_REPORT.md) | Laporan pengujian manual mobile |

---

## Fitur Utama

| # | Fitur | Status | Keterangan |
|---|-------|--------|------------|
| 1 | **Autentikasi Pengguna** | ✅ Implemented | Register, login, logout, dan manajemen sesi menggunakan Laravel Sanctum. Mendukung peran pengguna (*farmer*, *agronomist*, *field_officer*). |
| 2 | **Dashboard & Upload Gambar** | ✅ Implemented | Halaman utama untuk mengunggah foto daun tanaman dan memulai proses diagnosis AI. Validasi tipe dan ukuran file (maks. 5MB). |
| 3 | **Diagnosis Penyakit Berbasis AI** | ✅ Implemented | Analisis gambar menggunakan Google Gemini 2.0 Flash. Pemrosesan asinkron melalui Laravel Queue. Menghasilkan nama penyakit, skor kepercayaan, gejala visual, dan rekomendasi tindakan. |
| 4 | **Riwayat Diagnosis** | ✅ Implemented | Daftar seluruh diagnosis yang pernah dilakukan pengguna dengan pagination. Menampilkan status, tanggal, dan ringkasan hasil. |
| 5 | **Detail & Tindak Lanjut Diagnosis** | ✅ Implemented | Halaman detail lengkap dengan gejala teridentifikasi, langkah penanganan, catatan pengobatan, keterbatasan analisis, dan fitur polling otomatis untuk status diagnosis yang masih diproses. |
| 6 | **Verifikasi & Umpan Balik** | ✅ Implemented | Pengguna dapat memberikan verifikasi terhadap hasil diagnosis (*confirmed*, *uncertain*, *different*) beserta catatan tambahan. |
| 7 | **Ensiklopedia Penyakit Tanaman** | ⚠️ Partially Implemented | Backend API untuk modul edukasi tersedia (`GET /education`). Komponen frontend `EducationScreen` ada tetapi menggunakan data mock lokal, belum terintegrasi dengan API backend. |
| 8 | **Ekspor Laporan (PDF/CSV)** | ⚠️ Partially Implemented | Utilitas ekspor (`exportReport.ts`) tersedia di frontend dengan library `jsPDF`, tetapi belum terintegrasi ke halaman utama yang aktif. |
| 9 | **Dashboard Ringkasan** | ✅ Implemented | API backend (`GET /dashboard`) memberikan statistik total scan, diagnosis terverifikasi, dan diagnosis terbaru. |
| 10 | **Manajemen Lahan & Blok** | ✅ Implemented | API CRUD untuk farm dan farm blocks tersedia di backend. |
| 11 | **Telemetri Sensor** | ⚠️ Partially Implemented | API backend untuk data telemetri tersedia, model database ada, tetapi integrasi perangkat sensor belum tersedia. |
| 12 | **Visualisasi D3.js** | ❌ Deprecated | Fitur visualisasi data D3.js **tidak lagi menjadi bagian dari pengembangan aktif**. Referensi D3.js masih ditemukan di beberapa komponen lama (`HomeScreen`, `Navbar`, `BottomNav`) tetapi tidak digunakan dalam routing utama. |

---

## Tampilan Aplikasi

> **Catatan:** Screenshot aplikasi belum tersedia di repository. Berikut daftar screenshot yang direkomendasikan untuk ditambahkan:

| Screenshot | Deskripsi |
|-----------|-----------|
| `docs/screenshots/login.png` | Halaman login pengguna |
| `docs/screenshots/register.png` | Halaman registrasi pengguna |
| `docs/screenshots/dashboard.png` | Dashboard utama (upload gambar) |
| `docs/screenshots/diagnosis-processing.png` | Proses analisis AI sedang berjalan |
| `docs/screenshots/diagnosis-detail.png` | Detail hasil diagnosis lengkap |
| `docs/screenshots/history.png` | Halaman riwayat diagnosis |
| `docs/screenshots/verification.png` | Panel verifikasi/umpan balik pengguna |

---

## Arsitektur Sistem

```mermaid
graph TB
    subgraph "Frontend (React + Vite)"
        UI["React 19 + TypeScript"]
        Router["React Router DOM v7"]
        AuthCtx["AuthContext (Sanctum Token)"]
        ApiSvc["API Service Layer (Axios)"]
    end

    subgraph "Backend (Laravel 13)"
        API["REST API v1"]
        Auth["Laravel Sanctum"]
        Controllers["API Controllers"]
        Jobs["Queue Jobs"]
        AIService["AI Service Layer"]
    end

    subgraph "AI Provider"
        Mock["MockAiDiagnosisService"]
        Gemini["GeminiAiDiagnosisService"]
        GeminiAPI["Google Gemini API"]
    end

    subgraph "Data Layer"
        SQLite["SQLite Database"]
        Storage["Local File Storage"]
    end

    UI --> Router
    UI --> AuthCtx
    AuthCtx --> ApiSvc
    ApiSvc -->|"HTTP REST"| API

    API --> Auth
    API --> Controllers
    Controllers -->|"Dispatch"| Jobs
    Jobs --> AIService

    AIService -->|"AI_DRIVER=mock"| Mock
    AIService -->|"AI_DRIVER=gemini"| Gemini
    Gemini -->|"HTTP POST"| GeminiAPI

    Controllers --> SQLite
    Controllers --> Storage
    Jobs --> SQLite

    style UI fill:#61DAFB,color:#000
    style API fill:#FF2D20,color:#FFF
    style GeminiAPI fill:#4285F4,color:#FFF
    style SQLite fill:#003B57,color:#FFF
```

### Alur Diagnosis

```mermaid
sequenceDiagram
    participant U as Pengguna
    participant FE as Frontend
    participant BE as Backend API
    participant Q as Queue Worker
    participant AI as Gemini AI

    U->>FE: Upload foto daun
    FE->>BE: POST /api/v1/diagnoses (multipart/form-data)
    BE->>BE: Validasi & simpan gambar
    BE->>Q: Dispatch ProcessDiagnosisJob
    BE-->>FE: 202 Accepted (diagnosis_id, status: pending)

    FE->>FE: Polling status setiap 3 detik

    Q->>AI: Kirim gambar (base64) + system prompt
    AI-->>Q: JSON terstruktur (penyakit, gejala, tindakan)
    Q->>Q: Simpan hasil ke database

    FE->>BE: GET /api/v1/diagnoses/{id}
    BE-->>FE: Detail diagnosis lengkap
    FE->>U: Tampilkan hasil diagnosis
```

---

## Technology Stack

### Frontend

| Teknologi | Versi | Fungsi |
|-----------|-------|--------|
| React | 19.x | Library UI |
| TypeScript | 7.x | Type-safe JavaScript |
| Vite | 8.x | Build tool & dev server |
| React Router DOM | 7.x | Client-side routing |
| Tailwind CSS | 4.x | Utility-first CSS framework |
| Axios | 1.x | HTTP client |
| Lucide React | 0.546.x | Icon library |
| Motion | 12.x | Animasi |
| date-fns | 4.x | Manipulasi tanggal |
| jsPDF | 4.x | Ekspor laporan ke PDF |

### Backend

| Teknologi | Versi | Fungsi |
|-----------|-------|--------|
| PHP | ≥ 8.3 | Bahasa pemrograman server |
| Laravel | 13.x | Framework backend |
| Laravel Sanctum | 4.x | Autentikasi API token |
| SQLite | - | Database (default) |
| Laravel Queue | - | Pemrosesan asinkron |

### AI & External Service

| Teknologi | Fungsi |
|-----------|--------|
| Google Gemini 2.0 Flash | Model AI untuk analisis gambar tanaman |
| Gemini API (v1beta) | Endpoint inference |

### Tools Pengembangan

| Teknologi | Fungsi |
|-----------|--------|
| PHPUnit | Testing backend |
| Faker | Data factory untuk testing |
| Laravel Pint | PHP code linter |
| ESBuild | JavaScript bundler |

### Deployment

| Platform | Target |
|----------|--------|
| Vercel | Frontend (konfigurasi tersedia: `vercel.json`) |
| Railway / Nixpacks | Backend (konfigurasi tersedia: `nixpacks.toml`) |

---

## Struktur Proyek

```
AgriVision/
├── index.html                      # Entry point HTML
├── package.json                    # Dependency frontend
├── vite.config.ts                  # Konfigurasi Vite + Tailwind
├── tsconfig.json                   # Konfigurasi TypeScript
├── vercel.json                     # Konfigurasi deployment Vercel
├── .env.example                    # Template environment frontend
│
├── src/                            # Source code frontend
│   ├── main.tsx                    # React entry point
│   ├── App.tsx                     # Root component, routing, protected routes
│   ├── types.ts                    # TypeScript type definitions
│   ├── index.css                   # Global styles
│   │
│   ├── pages/                      # Halaman utama (React Router)
│   │   ├── Login.tsx               # Halaman login
│   │   ├── Register.tsx            # Halaman registrasi
│   │   ├── Dashboard.tsx           # Dashboard upload gambar
│   │   ├── History.tsx             # Riwayat diagnosis
│   │   └── DiagnosisDetail.tsx     # Detail hasil diagnosis + verifikasi
│   │
│   ├── components/                 # Komponen UI
│   │   ├── layout/
│   │   │   └── Navbar.tsx          # Navigasi utama
│   │   ├── ScanScreen.tsx          # Komponen scan (legacy, komponen otonom)
│   │   ├── EducationScreen.tsx     # Ensiklopedia penyakit (mock data)
│   │   ├── HomeScreen.tsx          # Home screen (legacy)
│   │   ├── AuthScreen.tsx          # Auth screen (legacy)
│   │   └── DetailScreen.tsx        # Detail screen (legacy)
│   │
│   ├── contexts/
│   │   └── AuthContext.tsx         # Context autentikasi (login, register, logout)
│   │
│   ├── services/
│   │   └── api.ts                  # API client (Axios) — auth & diagnosis
│   │
│   ├── utils/
│   │   ├── api.ts                  # API client alternatif (fetch) — diagnosis
│   │   └── exportReport.ts         # Utilitas ekspor PDF/CSV
│   │
│   └── data/
│       └── mockData.ts             # Data mock untuk development
│
├── backend/                        # Source code backend (Laravel 13)
│   ├── artisan                     # Laravel CLI
│   ├── composer.json               # Dependency PHP
│   ├── nixpacks.toml               # Konfigurasi deployment Railway
│   ├── phpunit.xml                 # Konfigurasi PHPUnit
│   ├── .env.example                # Template environment backend
│   │
│   ├── app/
│   │   ├── Http/Controllers/Api/V1/
│   │   │   ├── AuthController.php       # Register, login, logout, me
│   │   │   ├── DiagnosisController.php  # CRUD diagnosis + verifikasi
│   │   │   ├── DashboardController.php  # Ringkasan dashboard
│   │   │   ├── EducationController.php  # Modul edukasi
│   │   │   ├── FarmController.php       # Manajemen lahan
│   │   │   ├── FarmBlockController.php  # Manajemen blok lahan
│   │   │   └── TelemetryController.php  # Data telemetri sensor
│   │   │
│   │   ├── Models/
│   │   │   ├── User.php                 # Model pengguna
│   │   │   ├── Diagnosis.php            # Model diagnosis utama
│   │   │   ├── DiagnosisImage.php       # Model gambar diagnosis
│   │   │   ├── DiagnosisSymptom.php     # Model gejala diagnosis
│   │   │   ├── DiagnosisAction.php      # Model tindakan diagnosis
│   │   │   ├── DiagnosisVerification.php # Model verifikasi
│   │   │   ├── Farm.php                 # Model lahan
│   │   │   ├── FarmBlock.php            # Model blok lahan
│   │   │   ├── Crop.php                 # Model tanaman
│   │   │   ├── EducationModule.php      # Model modul edukasi
│   │   │   └── SensorTelemetry.php      # Model telemetri
│   │   │
│   │   ├── Services/AI/
│   │   │   ├── AiDiagnosisServiceInterface.php  # Interface AI service
│   │   │   ├── AiDiagnosisResult.php            # DTO hasil diagnosis
│   │   │   ├── GeminiAiDiagnosisService.php     # Implementasi Gemini AI
│   │   │   └── MockAiDiagnosisService.php       # Implementasi mock (dev)
│   │   │
│   │   ├── Jobs/
│   │   │   └── ProcessDiagnosisJob.php  # Job pemrosesan AI asinkron
│   │   │
│   │   └── Providers/
│   │       └── AppServiceProvider.php   # Binding AI service driver
│   │
│   ├── config/
│   │   ├── ai.php                  # Konfigurasi AI driver & Gemini
│   │   ├── cors.php                # Konfigurasi CORS
│   │   └── ...                     # Konfigurasi Laravel standar
│   │
│   ├── database/
│   │   ├── migrations/             # 15 file migration
│   │   ├── factories/              # Model factories
│   │   ├── seeders/                # Database seeders
│   │   └── database.sqlite         # Database SQLite (development)
│   │
│   ├── routes/
│   │   └── api.php                 # Definisi seluruh API routes
│   │
│   └── tests/
│       ├── Feature/
│       │   └── DiagnosisFlowTest.php        # Test alur diagnosis end-to-end
│       └── Unit/
│           └── GeminiAiDiagnosisServiceTest.php  # Unit test Gemini service
│
└── docs/                           # Dokumentasi tambahan
    ├── API.md                      # Dokumentasi API
    ├── BACKEND_INTEGRATION_AUDIT.md # Audit integrasi backend
    ├── BLACK_BOX_TEST_REPORT.md    # Laporan pengujian Black Box (50 kasus uji)
    ├── MOBILE_MANUAL_TEST_REPORT.md # Laporan pengujian manual
    ├── PRD.md                      # Product Requirements Document
    └── WHITE_BOX_TEST_REPORT.md    # Laporan pengujian White Box (37 unit/feature tests)
```

---

## Prasyarat

Pastikan perangkat lunak berikut telah terinstal:

| Perangkat Lunak | Versi Minimum | Keterangan |
|----------------|---------------|------------|
| **Node.js** | ≥ 18.x | Untuk menjalankan frontend |
| **npm** | ≥ 9.x | Package manager frontend |
| **PHP** | ≥ 8.3 | Untuk menjalankan backend Laravel |
| **Composer** | ≥ 2.x | Package manager PHP |
| **SQLite** | ≥ 3.x | Database (sudah termasuk dalam PHP secara default) |
| **Git** | ≥ 2.x | Version control |

**Opsional:**

| Perangkat Lunak | Keterangan |
|----------------|------------|
| **Google Gemini API Key** | Diperlukan untuk diagnosis AI menggunakan Gemini. Tanpa ini, sistem menggunakan mock service. |

---

## Instalasi

### 1. Clone Repository

```bash
git clone https://github.com/AHTURRR/AgriVision.git
cd AgriVision
```

### 2. Instal Dependency Frontend

```bash
npm install
```

### 3. Instal Dependency Backend

```bash
cd backend
composer install
```

### 4. Konfigurasi Environment Backend

```bash
# Masih di direktori backend/
cp .env.example .env
php artisan key:generate
```

### 5. Siapkan Database

```bash
# SQLite sudah menjadi default. Pastikan file database ada:
touch database/database.sqlite    # Linux/macOS
# Atau buat file kosong secara manual di Windows

# Jalankan migration:
php artisan migrate
```

### 6. Konfigurasi Environment Frontend

```bash
# Kembali ke root project
cd ..
cp .env.example .env
```

Edit file `.env` di root dan sesuaikan `VITE_API_BASE_URL` jika diperlukan.

### 7. Konfigurasi AI (Opsional)

Untuk menggunakan diagnosis AI yang sesungguhnya (bukan mock):

1. Dapatkan API key dari [Google AI Studio](https://aistudio.google.com/).
2. Pada file `backend/.env`, ubah:
   ```
   AI_DRIVER=gemini
   GEMINI_API_KEY=your_api_key_here
   ```

Tanpa langkah ini, sistem akan menggunakan `MockAiDiagnosisService` yang mengembalikan data diagnosis statis untuk keperluan pengembangan.

---

## Konfigurasi Environment

### Frontend (`.env` di root)

| Variabel | Deskripsi | Contoh Nilai |
|----------|-----------|-------------|
| `GEMINI_API_KEY` | API key Google Gemini (untuk AI Studio mode) | `your_gemini_api_key` |
| `VITE_API_BASE_URL` | URL base API backend | `http://localhost:8000/api/v1` |
| `APP_URL` | URL tempat frontend di-host | `http://localhost:3000` |

### Backend (`backend/.env`)

| Variabel | Deskripsi | Contoh Nilai |
|----------|-----------|-------------|
| `APP_NAME` | Nama aplikasi | `AgriVision` |
| `APP_ENV` | Lingkungan aplikasi | `local` |
| `APP_KEY` | Key enkripsi (dihasilkan `php artisan key:generate`) | Auto-generated |
| `APP_DEBUG` | Mode debug | `true` |
| `APP_URL` | URL backend | `http://localhost:8000` |
| `DB_CONNECTION` | Driver database | `sqlite` |
| `QUEUE_CONNECTION` | Driver antrian | `database` |
| `AI_DRIVER` | Driver AI: `mock` atau `gemini` | `mock` |
| `GEMINI_API_KEY` | API key Google Gemini | `your_api_key` |
| `GEMINI_MODEL` | Model Gemini yang digunakan | `gemini-2.0-flash` |
| `GEMINI_TIMEOUT` | Timeout request ke Gemini (detik) | `60` |
| `GEMINI_RETRY_TIMES` | Jumlah retry jika gagal | `2` |
| `GEMINI_RETRY_SLEEP_MS` | Delay antar retry (ms) | `1000` |

> ⚠️ **Jangan commit file `.env` dengan nilai API key, password, atau kredensial asli ke repository.**

---

## Menjalankan Aplikasi

### Urutan Menjalankan Layanan

1. **Backend terlebih dahulu** — agar API tersedia untuk frontend.
2. **Queue Worker** — agar job diagnosis AI dapat diproses.
3. **Frontend** — setelah backend berjalan.

### 1. Jalankan Backend

```bash
cd backend
php artisan serve
```

Backend akan berjalan di `http://localhost:8000`.

### 2. Jalankan Queue Worker

Buka terminal baru:

```bash
cd backend
php artisan queue:work
```

> **Penting:** Queue worker diperlukan agar proses diagnosis AI berjalan. Tanpa ini, diagnosis akan tetap berstatus `pending`.

### 3. Jalankan Frontend

Buka terminal baru:

```bash
# Dari root project
npm run dev
```

Frontend akan berjalan di `http://localhost:3000`.

### 4. Akses Aplikasi

Buka browser dan akses `http://localhost:3000`. Daftar akun baru atau login untuk mulai menggunakan aplikasi.

---

## Dokumentasi API

Base URL: `/api/v1`

Dokumentasi API lengkap tersedia di [docs/API.md](docs/API.md). Spesifikasi kebutuhan produk tersedia di [docs/PRD.md](docs/PRD.md).

### Ringkasan Endpoint

#### Autentikasi

| Method | Endpoint | Auth | Deskripsi |
|--------|----------|------|-----------|
| `POST` | `/auth/register` | ❌ | Registrasi pengguna baru |
| `POST` | `/auth/login` | ❌ | Login dan mendapatkan token |
| `GET` | `/auth/me` | ✅ | Data pengguna yang sedang login |
| `POST` | `/auth/logout` | ✅ | Logout dan hapus token |

#### Diagnosis

| Method | Endpoint | Auth | Deskripsi |
|--------|----------|------|-----------|
| `POST` | `/diagnoses` | ✅* | Upload gambar dan mulai diagnosis |
| `GET` | `/diagnoses` | ✅* | Riwayat diagnosis (paginated) |
| `GET` | `/diagnoses/{id}` | ✅* | Detail diagnosis lengkap |
| `GET` | `/diagnoses/{id}/status` | ✅* | Cek status diagnosis |
| `POST` | `/diagnoses/{id}/verify` | ✅* | Kirim verifikasi/umpan balik |

> \* Endpoint diagnosis saat ini dapat diakses tanpa autentikasi untuk keperluan pengujian. Akan diamankan dengan middleware `auth:sanctum` di production.

#### Lahan & Blok

| Method | Endpoint | Auth | Deskripsi |
|--------|----------|------|-----------|
| `GET` | `/farm` | ✅ | Data lahan pengguna |
| `PUT` | `/farm` | ✅ | Update data lahan |
| `GET/POST/PUT/DELETE` | `/farm/blocks` | ✅ | CRUD blok lahan |

#### Telemetri

| Method | Endpoint | Auth | Deskripsi |
|--------|----------|------|-----------|
| `GET` | `/telemetry` | ✅ | Data telemetri |
| `GET` | `/telemetry/latest` | ✅ | Telemetri terbaru |

#### Dashboard

| Method | Endpoint | Auth | Deskripsi |
|--------|----------|------|-----------|
| `GET` | `/dashboard` | ✅ | Ringkasan statistik pengguna |

#### Edukasi

| Method | Endpoint | Auth | Deskripsi |
|--------|----------|------|-----------|
| `GET` | `/education` | ❌ | Daftar modul edukasi |
| `GET` | `/education/{module}` | ❌ | Detail modul edukasi |

### Contoh Request & Response

#### Upload Diagnosis

**Request:**
```bash
curl -X POST http://localhost:8000/api/v1/diagnoses \
  -H "Authorization: Bearer {token}" \
  -F "image=@leaf_photo.jpg"
```

**Response (202 Accepted):**
```json
{
  "success": true,
  "message": "Image uploaded and diagnosis started.",
  "data": {
    "id": 1,
    "user_id": 1,
    "status": "pending",
    "created_at": "2026-10-01T12:00:00.000000Z",
    "image": {
      "id": 1,
      "path": "diagnoses_images/abc123.jpg",
      "original_name": "leaf_photo.jpg",
      "mime_type": "image/jpeg",
      "file_size": 245760
    }
  }
}
```

#### Detail Diagnosis (Setelah Selesai)

**Request:**
```bash
curl http://localhost:8000/api/v1/diagnoses/1 \
  -H "Authorization: Bearer {token}"
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "status": "completed",
    "disease_name": "Bercak Daun Cercospora",
    "latin_name": "Cercospora capsici",
    "category": "Jamur Patogenik Lapangan",
    "confidence_score": 0.875,
    "ai_provider": "gemini",
    "ai_model_version": "gemini-2.0-flash",
    "processing_time_ms": 4200,
    "limitations": "AI baru menganalisis satu sisi permukaan daun...",
    "treatment_notes": "Pemangkasan daun bawah & aplikasi fungisida hayati...",
    "symptoms": [
      {
        "number": 1,
        "title": "Pusat Bercak Memucat (Abu-abu)",
        "description": "Jaringan tengah daun mulai kering..."
      }
    ],
    "actions": [
      {
        "letter": "A",
        "title": "Cek Tanaman Tetangga",
        "description": "Periksa 3–5 tanaman di bedengan samping..."
      }
    ],
    "verifications": [],
    "image": {
      "path": "diagnoses_images/abc123.jpg"
    }
  }
}
```

---

## Database

### Diagram Entitas

```mermaid
erDiagram
    users ||--o{ diagnoses : "memiliki"
    users ||--o{ farms : "memiliki"
    farms ||--o{ farm_blocks : "memiliki"
    farm_blocks ||--o{ crops : "ditanam di"
    diagnoses ||--|| diagnosis_images : "memiliki"
    diagnoses ||--o{ diagnosis_symptoms : "memiliki"
    diagnoses ||--o{ diagnosis_actions : "memiliki"
    diagnoses ||--o{ diagnosis_verifications : "memiliki"
    diagnoses }o--o| farm_blocks : "terkait"
    diagnoses }o--o| crops : "terkait"

    users {
        bigint id PK
        string name
        string email UK
        string password
        string role
        string location
        string farm_name
        string avatar
        timestamp email_verified_at
        timestamps created_at
    }

    diagnoses {
        bigint id PK
        bigint user_id FK
        bigint farm_block_id FK
        bigint crop_id FK
        string status
        string ai_model_version
        string ai_provider
        int processing_time_ms
        decimal confidence_score
        string disease_name
        string latin_name
        string category
        text limitations
        text treatment_notes
        timestamps created_at
    }

    diagnosis_images {
        bigint id PK
        bigint diagnosis_id FK
        string path
        string original_name
        string mime_type
        int file_size
    }

    diagnosis_symptoms {
        bigint id PK
        bigint diagnosis_id FK
        int number
        string title
        text description
    }

    diagnosis_actions {
        bigint id PK
        bigint diagnosis_id FK
        string letter
        string title
        text description
    }

    diagnosis_verifications {
        bigint id PK
        bigint diagnosis_id FK
        bigint user_id FK
        string status
        text note
        timestamp created_at
    }
```

### Menjalankan Migration

```bash
cd backend
php artisan migrate
```

### Mereset Database

```bash
php artisan migrate:fresh
```

### Database yang Didukung

- **SQLite** (default) — cocok untuk pengembangan lokal.
- **MySQL/PostgreSQL** — dapat dikonfigurasi melalui `backend/.env` dengan mengubah `DB_CONNECTION`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, dan `DB_PASSWORD`.

---

## Model AI

### Arsitektur AI Service

AgriVision menggunakan pola **Strategy Pattern** untuk AI service:

- **Interface:** `AiDiagnosisServiceInterface` — kontrak yang harus dipenuhi semua implementasi AI.
- **Implementasi Gemini:** `GeminiAiDiagnosisService` — menggunakan Google Gemini API.
- **Implementasi Mock:** `MockAiDiagnosisService` — mengembalikan data statis untuk pengembangan.
- **Switching:** Diatur melalui environment variable `AI_DRIVER` (`mock` atau `gemini`).

### Google Gemini 2.0 Flash

| Aspek | Detail |
|-------|--------|
| **Model** | `gemini-2.0-flash` (dapat dikonfigurasi) |
| **Metode** | Gemini `generateContent` API dengan structured output |
| **Input** | Gambar base64 (JPEG, PNG, WebP, maks 10MB) |
| **Output** | JSON terstruktur sesuai schema yang ditentukan |
| **Temperature** | 0.2 (mendekati deterministik) |
| **Max Output Tokens** | 2.048 |
| **Retry** | Maksimal 2x retry pada error 5xx, timeout, atau rate limit (429) |
| **Timeout** | 60 detik (default) |

### Output Diagnosis

AI menghasilkan output JSON terstruktur yang meliputi:

| Field | Tipe | Deskripsi |
|-------|------|-----------|
| `is_leaf` | boolean | Apakah gambar menunjukkan daun tanaman |
| `status` | enum | `healthy`, `diseased`, `uncertain`, `not_a_leaf` |
| `plant_name` | string | Nama tanaman teridentifikasi |
| `disease_name` | string | Nama penyakit |
| `latin_name` | string | Nama latin penyakit |
| `category` | string | Kategori penyakit (Jamur, Bakteri, Virus, dll.) |
| `confidence_score` | float | Skor kepercayaan (0.0 – 1.0) |
| `symptoms` | array | Gejala visual yang teridentifikasi (maks. 5) |
| `actions` | array | Rekomendasi tindakan penanganan (2–4 langkah) |
| `limitations` | string | Keterbatasan analisis |
| `treatment_notes` | string | Catatan pengobatan umum |

### Pemetaan Status

| Status Gemini | Confidence | Status AgriVision |
|---------------|------------|-------------------|
| `healthy` / `diseased` | ≥ 0.5 | `completed` |
| `healthy` / `diseased` | < 0.5 | `low_confidence` |
| `uncertain` | - | `low_confidence` |
| `not_a_leaf` | - | `unknown` |

### Keterbatasan Model

- **Bukan diagnosis klinis** — hasil AI merupakan indikasi awal dan bukan pengganti pemeriksaan ahli fitopatologi di lapangan.
- **Skor kepercayaan bukan akurasi terukur** — `confidence_score` bukan probabilitas terkalibrasi atau hasil evaluasi laboratorium.
- **Analisis satu sisi** — AI hanya menganalisis sisi daun yang terlihat dalam foto.
- **Ketergantungan kualitas gambar** — gambar buram, terlalu gelap, atau tidak fokus pada daun akan menghasilkan hasil `uncertain`.
- **Tidak ada evaluasi formal** — belum ada dataset benchmark atau evaluasi akurasi yang dilakukan terhadap model.

---

## Pengujian

### Automated Test (Backend)

Backend memiliki test suite yang meliputi:

| File Test | Jenis | Cakupan |
|-----------|-------|---------|
| `tests/Feature/DiagnosisFlowTest.php` | Feature | Alur diagnosis end-to-end (upload, status, detail, verifikasi) |
| `tests/Unit/GeminiAiDiagnosisServiceTest.php` | Unit | Parsing response Gemini, validasi, error handling |
| `tests/Feature/ExampleTest.php` | Feature | Smoke test bawaan Laravel |
| `tests/Unit/ExampleTest.php` | Unit | Smoke test bawaan Laravel |

Test suite mencakup **30+ assertions** untuk memastikan integrasi AI dan alur diagnosis berjalan dengan benar.

**Menjalankan test:**

```bash
cd backend
php artisan test
```

Atau menggunakan PHPUnit langsung:

```bash
cd backend
./vendor/bin/phpunit
```

> **Catatan:** Test menggunakan SQLite in-memory dan `QUEUE_CONNECTION=sync` (sesuai konfigurasi `phpunit.xml`). Test ini belum dijalankan sebagai bagian dari proses audit README ini.

### Skenario Pengujian Manual

#### Autentikasi

| # | Skenario | Langkah |
|---|----------|---------|
| 1 | Registrasi berhasil | Buka `/register` → Isi nama, email, password → Klik daftar → Redirect ke dashboard |
| 2 | Login berhasil | Buka `/login` → Isi email dan password yang valid → Klik login → Redirect ke dashboard |
| 3 | Login gagal | Masukkan email/password salah → Pesan error ditampilkan |
| 4 | Logout | Klik tombol logout di Navbar → Redirect ke halaman login |
| 5 | Protected route | Akses `/` tanpa login → Redirect ke `/login` |

#### Diagnosis AI

| # | Skenario | Langkah |
|---|----------|---------|
| 1 | Upload berhasil | Login → Upload foto daun (JPG/PNG/WebP, < 5MB) → Status processing → Hasil diagnosis tampil |
| 2 | Validasi file | Upload file bukan gambar atau > 5MB → Pesan error ditampilkan |
| 3 | Mock AI | Pastikan `AI_DRIVER=mock` → Upload gambar → Hasil diagnosis mock ("Bercak Daun Cercospora") |
| 4 | Gemini AI | Pastikan `AI_DRIVER=gemini` + API key valid → Upload gambar → Hasil diagnosis real dari Gemini |

#### Riwayat & Detail

| # | Skenario | Langkah |
|---|----------|---------|
| 1 | Riwayat kosong | Login (akun baru) → Buka `/history` → Pesan "Belum ada riwayat" |
| 2 | Daftar riwayat | Setelah melakukan diagnosis → Buka `/history` → Daftar diagnosis muncul |
| 3 | Detail diagnosis | Klik item di riwayat → Halaman detail menampilkan gejala, tindakan, catatan |
| 4 | Polling status | Upload gambar → Navigasi ke detail → Status berubah dari `pending` → `processing` → `completed` |
| 5 | Verifikasi | Buka detail diagnosis → Klik tombol verifikasi (Sesuai/Ragu/Beda) → Data tersimpan |

---

## Deployment

### Frontend — Vercel

Konfigurasi deployment frontend telah tersedia di [`vercel.json`](vercel.json):

```json
{
  "version": 2,
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

**Langkah deployment:**

1. Hubungkan repository ke [Vercel](https://vercel.com).
2. Set environment variable `VITE_API_BASE_URL` ke URL backend production.
3. Deploy otomatis saat push ke branch utama.

### Backend — Railway (Nixpacks)

Konfigurasi deployment backend telah tersedia di [`backend/nixpacks.toml`](backend/nixpacks.toml):

```toml
[phases.setup]
    nixPkgs = ["php83", "php83Packages.composer"]

[phases.install]
    cmds = ["composer install --no-dev --optimize-autoloader"]

[phases.build]
    cmds = [
        "php artisan config:cache",
        "php artisan route:cache",
        "php artisan view:cache",
        "php artisan migrate --force"
    ]

[start]
    cmd = "php artisan serve --host=0.0.0.0 --port=$PORT"
```

**Langkah deployment:**

1. Buat project baru di [Railway](https://railway.app).
2. Arahkan root directory ke `backend/`.
3. Set environment variables sesuai [Konfigurasi Environment](#konfigurasi-environment).
4. Pastikan `AI_DRIVER`, `GEMINI_API_KEY`, dan `APP_URL` dikonfigurasi.
5. Untuk production, pertimbangkan menggunakan MySQL/PostgreSQL sebagai database.

> **Catatan:** Konfigurasi deployment di atas telah tersedia di repository tetapi belum terverifikasi apakah sudah pernah berhasil di-deploy ke production.

---

## Roadmap

### ✅ Selesai (Terverifikasi dari Kode)

- [x] Autentikasi pengguna (Register, Login, Logout, Session)
- [x] Protected routes dan role-based user fields
- [x] Dashboard upload gambar dengan validasi
- [x] Integrasi AI Gemini untuk diagnosis penyakit tanaman
- [x] Mock AI service untuk pengembangan
- [x] Pemrosesan diagnosis asinkron (Queue Job)
- [x] Riwayat diagnosis dengan pagination
- [x] Detail diagnosis lengkap (gejala, tindakan, keterbatasan)
- [x] Polling otomatis status diagnosis
- [x] Verifikasi dan umpan balik pengguna
- [x] API manajemen lahan dan blok
- [x] API dashboard ringkasan
- [x] Konfigurasi deployment (Vercel + Railway)
- [x] Automated tests (Feature + Unit)

### 🔨 Sedang Dikembangkan / Parsial

- [ ] Integrasi frontend ensiklopedia penyakit dengan API backend
- [ ] Integrasi utilitas ekspor PDF/CSV ke halaman aktif
- [ ] Penghapusan komponen legacy (komponen lama yang belum di-route-kan)

### 📋 Direncanakan

- [ ] Deployment production dan pengujian di lingkungan live
- [ ] Integrasi data telemetri sensor nyata
- [ ] Notifikasi dan alert penyakit
- [ ] Manajemen profil pengguna di frontend
- [ ] Database seeder untuk data edukasi
- [ ] Screenshot dan dokumentasi visual aplikasi
- [ ] Evaluasi akurasi model AI dengan dataset benchmark

### ❌ Dihentikan / Tidak Lagi Dikembangkan

- ~~Visualisasi data real-time D3.js~~
- ~~OAuth2 eksternal (saat ini menggunakan Sanctum token-based)~~

---

## Keterbatasan yang Diketahui

### Masalah yang Teridentifikasi

1. **Endpoint diagnosis belum diamankan** — Route diagnosis (`/diagnoses/*`) saat ini bersifat publik (tanpa middleware `auth:sanctum`) untuk memudahkan pengujian. Harus diamankan sebelum deployment production.

2. **Dual API client di frontend** — Terdapat dua file API client (`src/services/api.ts` menggunakan Axios dan `src/utils/api.ts` menggunakan fetch). Perlu konsolidasi ke satu pendekatan.

3. **Demo user fallback** — `DiagnosisController` membuat atau menggunakan user demo (`demo@agrivision.test`) ketika tidak ada autentikasi. Ini adalah workaround untuk pengujian dan harus dihapus di production.

4. **Komponen legacy tidak di-route-kan** — Beberapa komponen lama (`HomeScreen`, `ScanScreen`, `AuthScreen`, `DetailScreen`, `BottomNav`, `Navbar` di `components/`) masih ada di repository tetapi tidak digunakan dalam routing utama (`App.tsx`). Komponen ini merupakan sisa arsitektur sebelumnya yang berbasis tab navigation.

5. **Data edukasi mock** — `EducationScreen` menggunakan data dari `mockData.ts`, belum terhubung ke API backend `/education`.

6. **Meta description outdated** — `index.html` dan `metadata.json` masih menyebutkan "D3.js" dan "OAuth2" yang sudah deprecated.

### Potensi Risiko

- **Keamanan API key** — Pastikan `GEMINI_API_KEY` tidak pernah ter-expose di frontend atau commit ke repository.
- **Rate limiting** — Belum ada implementasi rate limiting untuk endpoint diagnosis.
- **Ukuran database** — Gambar disimpan di local storage; untuk production disarankan menggunakan cloud storage (S3, GCS).
- **Queue reliability** — Menggunakan database queue driver; untuk production pertimbangkan Redis.

---

## Kontribusi

Kami menyambut kontribusi dari komunitas. Berikut panduan umum:

1. **Fork** repository ini.
2. Buat **branch** baru untuk fitur atau perbaikan Anda:
   ```bash
   git checkout -b fitur/nama-fitur
   ```
3. Lakukan perubahan dan **commit** dengan pesan yang deskriptif.
4. **Push** ke branch Anda dan buat **Pull Request**.
5. Pastikan kode melewati test yang tersedia:
   ```bash
   cd backend && php artisan test
   ```

### Panduan Umum

- Gunakan bahasa Indonesia untuk komentar dan dokumentasi, kecuali untuk istilah teknis.
- Ikuti gaya kode yang sudah ada di repository.
- Tambahkan test untuk fitur baru jika memungkinkan.
- Jangan commit file `.env`, kredensial, atau API key.

---

## Lisensi

> ⚠️ **Lisensi belum ditentukan.** Repository ini belum memiliki file `LICENSE`. Silakan hubungi pemilik repository untuk informasi hak penggunaan dan distribusi.

---

<div align="center">

**AgriVision** — Dikembangkan dengan ❤️ untuk kemajuan pertanian Indonesia

[⬆ Kembali ke atas](#-agrivision)

</div>
>>>>>>> 67b0231 (feat: complete AgriVision overhaul - UI redesign, MultiProvider AI diagnosis with Gemini & 9Router, and comprehensive test documentation)
