# Product Requirements Document (PRD) — AgriVision

> Dokumen ini merupakan spesifikasi kebutuhan produk AgriVision yang disusun berdasarkan dokumen awal proyek dan audit implementasi aktual. Digunakan sebagai acuan pengembangan fitur dan evaluasi progres.

---

## 1. Ringkasan Produk

| Aspek | Detail |
|-------|--------|
| **Nama Produk** | AgriVision |
| **Jenis Aplikasi** | AI-powered Plant Disease Detection (Aplikasi Web) |
| **Tujuan** | Membantu petani dan praktisi pertanian mengidentifikasi penyakit tanaman melalui analisis gambar daun menggunakan AI |
| **Target Pengguna** | Petani lapangan, agronomis, petugas penyuluh pertanian |
| **Platform** | Web (responsive, dioptimasi untuk mobile browser) |

---

## 2. Latar Belakang

Penyakit tanaman merupakan salah satu penyebab utama penurunan produktivitas pertanian di Indonesia. Identifikasi yang terlambat atau tidak tepat menyebabkan kerugian signifikan. Proses diagnosis konvensional memerlukan keahlian fitopatologi yang tidak selalu tersedia di tingkat lapangan.

AgriVision hadir sebagai solusi teknologi yang memanfaatkan **Google Gemini AI** untuk memberikan diagnosis penyakit tanaman secara cepat melalui analisis gambar daun, dilengkapi rekomendasi penanganan awal.

---

## 3. Fitur Utama

### 3.1 Autentikasi dan Akun Pengguna

**Deskripsi:** Sistem registrasi, login, logout, dan manajemen sesi pengguna.

**Kebutuhan:**
- Registrasi dengan nama, email, password, dan konfirmasi password.
- Field opsional: peran (farmer, agronomist, field_officer), lokasi, nama lahan.
- Login berbasis email dan password.
- Token-based authentication (Laravel Sanctum).
- Logout dengan penghapusan token.
- Endpoint `/auth/me` untuk mendapatkan data pengguna aktif.
- Proteksi route di frontend: halaman utama hanya dapat diakses setelah login.
- Redirect otomatis ke login untuk pengguna yang belum terautentikasi.

**Status Implementasi:** ✅ Implemented

---

### 3.2 Dashboard

**Deskripsi:** Halaman utama yang menjadi titik masuk pengguna setelah login.

**Kebutuhan:**
- Area upload gambar daun tanaman dengan panduan penggunaan.
- Validasi tipe file (JPEG, PNG, WebP) dan ukuran (maks. 5MB).
- Preview gambar sebelum pengiriman.
- Tombol untuk memulai proses diagnosis.
- API ringkasan statistik: total scan, diagnosis terverifikasi, diagnosis terbaru, dan ringkasan risiko.

**Status Implementasi:** ✅ Implemented

---

### 3.3 Diagnosis Penyakit Tanaman Berbasis AI

**Deskripsi:** Analisis gambar daun tanaman menggunakan Google Gemini AI untuk mengidentifikasi penyakit.

**Kebutuhan:**
- Upload gambar melalui endpoint `POST /diagnoses`.
- Pemrosesan asinkron melalui Laravel Queue (job: `ProcessDiagnosisJob`).
- Dukungan dua driver AI:
  - `gemini` — menggunakan Google Gemini 2.0 Flash API.
  - `mock` — mengembalikan data statis untuk pengembangan.
- Output diagnosis terstruktur dalam JSON:
  - Validasi gambar (apakah benar-benar daun tanaman).
  - Nama penyakit, nama latin, kategori.
  - Skor kepercayaan (0.0 – 1.0).
  - Gejala visual yang teridentifikasi (maks. 5).
  - Rekomendasi tindakan penanganan (2–4 langkah).
  - Catatan pengobatan.
  - Keterbatasan analisis (wajib disertakan).
- Polling status diagnosis dari frontend setiap 3 detik.
- Pemetaan status: `pending` → `processing` → `completed` / `failed` / `low_confidence` / `unknown`.

**Status Implementasi:** ✅ Implemented

---

### 3.4 Riwayat Diagnosis

**Deskripsi:** Daftar seluruh diagnosis yang pernah dilakukan pengguna.

**Kebutuhan:**
- Endpoint `GET /diagnoses` dengan pagination.
- Filter berdasarkan status dan blok lahan.
- Tampilan daftar dengan: gambar, nama penyakit, status, tanggal, skor kepercayaan.
- Navigasi ke detail diagnosis dengan klik.
- Pesan khusus jika riwayat kosong.

**Status Implementasi:** ✅ Implemented

---

### 3.5 Detail dan Tindak Lanjut Diagnosis

**Deskripsi:** Halaman detail lengkap hasil diagnosis dengan opsi verifikasi.

**Kebutuhan:**
- Endpoint `GET /diagnoses/{id}` dengan relasi gambar, gejala, tindakan, dan verifikasi.
- Tampilan lengkap: gambar, nama penyakit, nama latin, kategori, skor kepercayaan, waktu pemrosesan.
- Daftar gejala visual teridentifikasi.
- Daftar rekomendasi tindakan.
- Catatan pengobatan dan keterbatasan analisis.
- Polling otomatis untuk status `pending` / `processing`.
- Fitur verifikasi pengguna: `confirmed`, `uncertain`, `different` dengan catatan opsional.
- Endpoint `POST /diagnoses/{id}/verify`.

**Status Implementasi:** ✅ Implemented

---

### 3.6 Ensiklopedia Penyakit Tanaman (Edukasi)

**Deskripsi:** Modul edukasi berisi informasi penyakit tanaman, panduan penanganan, dan kuis interaktif.

**Kebutuhan:**
- Backend API untuk daftar dan detail modul edukasi (`GET /education`, `GET /education/{module}`).
- Model `EducationModule` dengan status, tanggal publikasi, dan konten.
- Frontend: tampilan daftar modul, detail modul, dan kuis interaktif.
- Integrasi frontend dengan backend API (bukan data mock).

**Status Implementasi:** ⚠️ Partially Implemented
- Backend: API endpoint dan model tersedia.
- Frontend: Komponen `EducationScreen` ada tetapi menggunakan data mock dari `mockData.ts`. Belum terintegrasi dengan API backend.

---

### 3.7 Manajemen Lahan dan Blok

**Deskripsi:** CRUD untuk data lahan dan blok lahan pengguna.

**Kebutuhan:**
- Endpoint `GET /farm`, `PUT /farm`.
- CRUD endpoint untuk farm blocks (`GET/POST/PUT/DELETE /farm/blocks`).
- Relasi diagnosis dengan blok lahan.

**Status Implementasi:** ✅ Implemented (backend API)

---

### 3.8 Ekspor Laporan

**Deskripsi:** Kemampuan mengekspor data diagnosis ke format PDF dan CSV.

**Kebutuhan:**
- Ekspor riwayat diagnosis ke PDF dengan ringkasan per record.
- Ekspor data ke CSV dengan kolom lengkap.
- Library `jsPDF` untuk generasi PDF di sisi frontend.

**Status Implementasi:** ⚠️ Partially Implemented
- Utilitas `exportReport.ts` tersedia dengan fungsi `exportToCSV` dan `exportToPDF`.
- Belum terintegrasi ke halaman aktif (Dashboard/History/Detail).

---

### 3.9 Telemetri Sensor

**Deskripsi:** Data sensor lingkungan dari perangkat IoT di lahan.

**Kebutuhan:**
- Endpoint `GET /telemetry` dan `GET /telemetry/latest`.
- Model `SensorTelemetry` untuk data suhu, kelembapan, kelembapan tanah, intensitas cahaya, pH.
- Integrasi dengan perangkat sensor fisik.

**Status Implementasi:** ⚠️ Partially Implemented
- Backend API dan model tersedia.
- Belum ada integrasi perangkat sensor nyata.

---

### 3.10 Visualisasi Data D3.js

**Deskripsi:** Visualisasi data real-time menggunakan library D3.js.

**Status Implementasi:** ❌ Deprecated
- Fitur ini **telah diputuskan untuk dihapus** dari pengembangan utama.
- Referensi masih ditemukan di beberapa komponen lama yang tidak di-route-kan.

---

## 4. Arsitektur Teknis

### Frontend
- **Framework:** React 19 + TypeScript 7.x
- **Build Tool:** Vite 8.x
- **Styling:** Tailwind CSS 4.x
- **Routing:** React Router DOM 7.x
- **HTTP Client:** Axios 1.x
- **State Management:** React Context API

### Backend
- **Framework:** Laravel 13.x (PHP ≥ 8.3)
- **Authentication:** Laravel Sanctum 4.x
- **Database:** SQLite (development), mendukung MySQL/PostgreSQL
- **Queue:** Laravel Queue (database driver)
- **AI Service:** Google Gemini API (v1beta) dengan strategy pattern

### AI
- **Model:** Google Gemini 2.0 Flash
- **Interface:** `AiDiagnosisServiceInterface` dengan implementasi Gemini dan Mock
- **Processing:** Asinkron melalui Queue Job
- **Output:** JSON terstruktur dengan schema yang ditentukan

---

## 5. Keamanan

- Token-based authentication (Sanctum, Bearer token).
- Password di-hash menggunakan bcrypt.
- CORS dikonfigurasi untuk frontend origin.
- API key Gemini disimpan di server (tidak pernah di-expose ke frontend).
- Sanitasi log untuk mencegah kebocoran API key.
- Validasi input di setiap endpoint.
- Ownership check: pengguna hanya dapat mengakses diagnosis miliknya.

---

## 6. Keterbatasan Produk

- Diagnosis AI merupakan **indikasi awal**, bukan pengganti pemeriksaan ahli fitopatologi.
- Skor kepercayaan bukan probabilitas terkalibrasi atau hasil evaluasi laboratorium.
- Belum ada dataset benchmark atau evaluasi akurasi formal.
- Analisis hanya berdasarkan satu sisi daun yang terfoto.
- Kualitas gambar sangat mempengaruhi hasil diagnosis.

---

## 7. Referensi

- [README.md](../README.md) — Dokumentasi utama proyek
- [docs/API.md](API.md) — Dokumentasi endpoint API
- [docs/BACKEND_INTEGRATION_AUDIT.md](BACKEND_INTEGRATION_AUDIT.md) — Audit integrasi backend
- [docs/BLACK_BOX_TEST_REPORT.md](BLACK_BOX_TEST_REPORT.md) — Laporan pengujian Black Box (50 kasus uji)
- [docs/MOBILE_MANUAL_TEST_REPORT.md](MOBILE_MANUAL_TEST_REPORT.md) — Laporan pengujian manual mobile
- [docs/WHITE_BOX_TEST_REPORT.md](WHITE_BOX_TEST_REPORT.md) — Laporan pengujian White Box (37 unit/feature tests)
