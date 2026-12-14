# PRD AgriVision (Revisi v2.0)

## 1. Tujuan Produk

AgriVision adalah platform pemantauan kesehatan tanaman dan kondisi kebun berbasis web (desktop & mobile-responsive) yang mengintegrasikan:
1. **Inspeksi Visual AI** untuk deteksi penyakit/gejala tanaman melalui model visi yang di-host proyek sendiri.
2. **Pemantauan Kondisi Lapangan IoT** secara terintegrasi dari perangkat sensor per blok kebun.
3. **Edukasi & Jurnal Agronomi Terkait** yang terhubung langsung dengan hasil analisis AI.
4. **Asisten AI / LLM Agronomi (AI Agent)** untuk tanya-jawab interaktif, interpretasi hasil diagnosis, pembacaan kondisi sensor lapangan, serta rekomendasi tindakan berbasis konteks kebun pengguna.

API Laravel dan database relasional menjadi sumber kebenaran utama (*single source of truth*) untuk data pengguna, kebun, blok, perangkat IoT, telemetri, diagnosis, edukasi/jurnal, serta interaksi AI Agent.

---

## 2. Arsitektur Sistem

### 2.1 Frontend (React + Vite + Tailwind CSS + D3.js)
- Aplikasi single-page responsive dengan navigasi utama **5 area inti** plus **AI Agent Drawer**:
  1. **Overview** (`beranda`): Ringkasan eksekutif kebun, status perangkat IoT, ringkasan hasil analisis AI terbaru, dan akses cepat ke Asisten AI.
  2. **Kondisi Lapangan (IoT)** (`visualisasi`): Pemantauan telemetri sensor real-time dari perangkat IoT terintegrasi, status perangkat online/offline, perbandingan antar blok, impor data CSV/JSON manual, serta ekspor laporan PDF/CSV.
  3. **Analisis AI** (terdiri dari 3 alur/halaman terpadu):
     - **Scan / Deteksi Daun** (`scan`): Pengambilan foto kamera langsung atau unggah gambar daun untuk analisis model.
     - **Riwayat Analisis** (`riwayat`): Daftar histori inspeksi AI, filter blok/status, pencarian, dan ringkasan kondisi.
     - **Detail & Verifikasi Hasil** (`detail`): Visualisasi area terdampak (*heatmap*), skor confidence, gejala, langkah perawatan, feedback petani (`Sesuai`/`Ragu`/`Beda`), tautan ke **Jurnal Terkait**, dan tombol **Tanya AI Agent**.
  4. **Edukasi & Jurnal Terkait** (`edukasi`): Katalog jurnal ilmiah/agronomi dan panduan praktis yang otomatis menyoroti/memfilter jurnal yang relevan dengan hasil analisis AI terbaru atau diagnosis yang dipilih, dilengkapi studi kasus interaktif.
  5. **Pengaturan** (`akun` / `pengaturan`): Manajemen akun pengguna (Login/Register/Profil), manajemen Kebun & Blok Lahan, manajemen Perangkat IoT & Token, konfigurasi Asisten AI / LLM, serta preferensi tampilan (termasuk mode pratinjau Mobile Frame).
- **Asisten AI (LLM Agent)**: Panel/drawer tanya-jawab mengambang (*floating assistant*) yang dapat diakses dari halaman mana saja dan membawa konteks otomatis (diagnosis terbaru, telemetri IoT terkini, blok aktif).

### 2.2 Backend (Laravel + Sanctum + Queue + AI Adapters)
- **Autentikasi & Otorisasi**: Laravel Sanctum Bearer Token. Setiap pengguna hanya dapat mengakses farm, blok, perangkat, diagnosis, dan telemetri miliknya.
- **Vision Diagnosis Pipeline**: Gambar diproses secara asinkron melalui `ProcessDiagnosisJob` menuju adapter model visi milik proyek (`AI_DRIVER=local`). Jika model visi belum dikonfigurasi/tersedia, status diagnosis dikembalikan secara jujur sebagai `unavailable` tanpa fabrikasi prediksi.
- **IoT Telemetry Intake**: Perangkat terdaftar mengirim pembacaan ke `POST /api/v1/telemetry/ingest` dengan token perangkat yang di-hash (`sha256`). Pembacaan menyimpan `sensor_device_id`, `farm_block_id`, `measured_at`, `received_at`, `sensor_type`, `value`, `unit`, dan `source`.
- **LLM / AI Agent Service (`AiAgentController` & `AiAgentService`)**:
  - Endpoint `POST /api/v1/agent/chat` menerima pertanyaan pengguna beserta konteks opsional (`diagnosis_id`, `block_name`, riwayat percakapan).
  - Mendukung integrasi provider LLM eksternal atau lokal yang kompatibel OpenAI/Gemini/Ollama melalui konfigurasi `.env` (`AI_AGENT_PROVIDER`, `AI_AGENT_API_URL`, `AI_AGENT_API_KEY`, `AI_AGENT_MODEL`).
  - Menyediakan **Agronomy Context Engine (Fallback Lokal Terstruktur)** apabila API key/endpoint LLM belum dikonfigurasi, sehingga fitur tanya-jawab tetap dapat menjawab pertanyaan seputar hasil diagnosis pengguna, status sensor IoT, dan rekomendasi jurnal tanpa error. Mode respons (`llm` vs `local_knowledge`) ditampilkan secara transparan di UI.

---

## 3. Persyaratan Fungsional

### 3.1 Autentikasi, Kebun, & Pengaturan
1. Pengguna dapat melakukan register, login, logout, dan memperbarui informasi kebun (`name`, `location`) serta mengelola blok kebun (`CRUD /api/v1/farm/blocks`).
2. Halaman Pengaturan menyediakan tab/bagian terstruktur:
   - Akun & Profil Pengguna
   - Kebun & Daftar Blok Lahan
   - Manajemen Perangkat IoT (registrasi perangkat per blok, status aktif/nonaktif, tampilkan token perangkat satu kali saat pembuatan)
   - Preferensi Asisten AI (model/gaya jawaban) & Tampilan Aplikasi.

### 3.2 Overview (Beranda)
3. Menampilkan ringkasan terpadu: jumlah total scan, diagnosis terverifikasi, status koneksi perangkat IoT (jumlah perangkat aktif/online & pembacaan sensor terakhir), hasil analisis AI terbaru, serta tombol cepat menuju Analisis AI, Kondisi Lapangan IoT, Jurnal Terkait, dan Asisten AI.

### 3.3 Kondisi Lapangan (IoT & Telemetri)
4. Menampilkan data lapangan dari perangkat IoT yang terintegrasi (`source=device`) secara terpisah atau terfilter dari data impor manual (`source=import`) dan legacy.
5. Menampilkan status masing-masing perangkat IoT (aktif/nonaktif, blok terkait, waktu terakhir mengirim data / `last_seen_at`), kartu metrik sensor terbaru, grafik deret waktu (*real-time D3 chart*), perbandingan antar blok, serta status kosong/error backend yang jelas.
6. Mendukung registrasi perangkat baru per blok langsung dari halaman Kondisi Lapangan atau Pengaturan, serta impor data CSV/JSON (`source=import`) dan ekspor laporan PDF/CSV.

### 3.4 Analisis AI (3 Sub-Halaman Terpadu: Scan, Riwayat, Detail)
7. Navigasi Analisis AI memfasilitasi alur lengkap 3 sub-halaman:
   - **Scan**: Kamera langsung + unggah foto daun, validasi format/ukuran file, pemilihan blok lahan, antrean job asinkron, dan status progres.
   - **Riwayat**: Daftar seluruh hasil analisis AI dengan filter berdasarkan status/penyakit/blok, serta aksi lihat detail atau hapus.
   - **Detail**: Menampilkan foto & overlay area gejala, confidence score, versi model, gejala, langkah penanganan, keterbatasan model, verifikasi/feedback petani (`Sesuai`/`Ragu`/`Beda`), tombol langsung **"Baca Jurnal Terkait"** (mengarah ke Edukasi terfilter), dan tombol **"Tanyakan ke AI Agent"**.

### 3.5 Edukasi & Jurnal Terkait Hasil Analisis
8. Halaman Edukasi menampilkan **Jurnal & Referensi Agronomi** yang terhubung dengan hasil analisis AI:
   - Setiap jurnal/artikel memiliki metadata: judul, penulis/institusi, tahun terbit, sumber/DOI atau referensi, kategori penyakit/topik terkait (`disease_tags`), ringkasan abstrak, poin temuan utama, serta rekomendasi tindakan lapangan.
   - Jika pengguna memiliki hasil analisis AI terbaru (atau datang dari tombol "Baca Jurnal Terkait" di halaman Detail), halaman Edukasi otomatis menyoroti/memfilter jurnal yang relevan dengan penyakit atau gejala tersebut, disertai opsi untuk melihat semua jurnal atau mencari berdasarkan kata kunci.
   - Tetap menyediakan latihan studi kasus interaktif untuk petani/petugas PPL.

### 3.6 LLM / AI Agent (Asisten Agronomi Interaktif)
9. Pengguna dapat membuka **Asisten AI AgriVision** dari tombol mengambang di setiap halaman maupun dari halaman Overview/Detail/IoT/Edukasi.
10. AI Agent mendukung:
    - Tanya jawab bebas (*free-form Q&A*) seputar penyakit tanaman, cara perawatan, interpretasi angka sensor IoT (kelembaban daun, suhu, kelembaban udara, intensitas cahaya), dan ringkasan jurnal.
    - *Context injection* otomatis dari backend/frontend: AI Agent mengetahui hasil diagnosis terbaru/terpilih pengguna, ringkasan pembacaan sensor IoT terbaru, dan blok kebun pengguna.
    - *Quick prompts* (saran pertanyaan cepat) agar petani mudah bertanya tanpa harus mengetik panjang.
    - Transparansi sumber respons (menampilkan apakah jawaban berasal dari LLM terkonfigurasi atau mesin pengetahuan agronomi lokal, serta disclaimer bahwa keputusan penyemprotan/dosis tetap perlu konfirmasi petugas PPL untuk kasus berat).

---

## 4. Batasan Implementasi & Kejujuran Teknis

- **Model Visi**: Adapter inference lokal (`AI_DRIVER=local`) tetap mempertahankan status `unavailable` bila checkpoint/server model visi belum dijalankan.
- **Perangkat IoT Fisik**: Kontrak HTTP intake (`POST /api/v1/telemetry/ingest`) tersedia dengan autentikasi token perangkat ter-hash, namun firmware perangkat fisik spesifik tetap bergantung pada perangkat keras yang dipilih pengguna.
- **LLM / AI Agent**: Jika `AI_AGENT_API_KEY` / `AI_AGENT_API_URL` belum diisi di `.env`, backend menggunakan *Agronomy Context Engine* lokal berbasis aturan & data kontekstual kebun sehingga aplikasi tetap berfungsi penuh secara offline/lokal tanpa error, dan siap dihubungkan ke OpenAI/Gemini/Ollama kapan saja melalui `.env`.

---

## 5. Prioritas Eksekusi (v2.0)

1. **Perbaikan PRD** (`docs/PRD.md`) sebagai acuan arsitektur & fitur.
2. **Backend API**:
   - Tambah `AiAgentService` & `AiAgentController` (`POST /api/v1/agent/chat`, `GET /api/v1/agent/suggestions`).
   - Perkaya `EducationController` / data jurnal dengan metadata jurnal & relasi tag penyakit.
3. **Revisi UI Frontend (5 Halaman Inti + AI Agent)**:
   - Pembaruan `Navbar` & `BottomNav` dengan 5 menu utama yang jelas (**Overview**, **Kondisi Lapangan**, **Analisis AI**, **Edukasi & Jurnal**, **Pengaturan**).
   - Revisi `HomeScreen` (Overview), `DataVisualizationScreen` (Kondisi Lapangan IoT), integrasi sub-navigasi 3 halaman **Analisis AI** (`Scan`, `Riwayat`, `Detail`), `EducationScreen` (Jurnal Terkait Hasil Analisis), dan `AuthScreen` -> `SettingsScreen` (Pengaturan lengkap: Akun, Kebun & Blok, Perangkat IoT, AI Agent & Tampilan).
   - Implementasi `AiAgentDrawer` (Asisten LLM interaktif dengan konteks diagnosis & IoT).
4. **Verifikasi**: Uji type-check (`npm run lint`), production build (`npm run build`), dan verifikasi endpoint/sintaks backend.
