import React, { useRef, useState } from 'react';
import { ASSETS } from '../data/mockData';
import { ActiveTab, DiagnosticRecord } from '../types';
import { submitDiagnosis, pollDiagnosisUntilDone } from '../utils/api';

interface Props {
  setActiveTab: (tab: ActiveTab) => void;
  onNewScan: (newRecord: DiagnosticRecord) => void;
}

const USE_API = !!(import.meta.env.VITE_API_BASE_URL);
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

export const ScanScreen: React.FC<Props> = ({ setActiveTab, onNewScan }) => {
  const [flashOn, setFlashOn] = useState(false);
  const [gridOn, setGridOn] = useState(true);
  const [isSampleModalOpen, setIsSampleModalOpen] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStatus, setAnalysisStatus] = useState<string>('');
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [customImage, setCustomImage] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [isCameraActive, setIsCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = React.useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  }, []);

  const startCamera = React.useCallback(
    async (preferredFacing: 'environment' | 'user' = facingMode) => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setIsCameraActive(false);
        setCameraNotice('Kamera langsung belum aktif. Gunakan tombol Kamera HP atau Pilih Foto.');
        return;
      }

      stopCamera();
      setCameraNotice(null);

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: preferredFacing },
              width: { ideal: 1280 },
              height: { ideal: 960 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCustomImage(null);
        setSelectedFile(null);
        setIsCameraActive(true);
      } catch {
        setIsCameraActive(false);
        setCameraNotice('Izin kamera belum aktif. Tekan Pilih Foto atau Kamera HP.');
      }
    },
    [facingMode, stopCamera]
  );

  React.useEffect(() => {
    startCamera('environment');
    return () => {
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggleFlash = async () => {
    const nextFlash = !flashOn;
    setFlashOn(nextFlash);

    if (streamRef.current) {
      const [videoTrack] = streamRef.current.getVideoTracks();
      if (videoTrack && typeof videoTrack.applyConstraints === 'function') {
        try {
          await videoTrack.applyConstraints({
            advanced: [{ torch: nextFlash } as any],
          });
        } catch {
          // Unsupported hardware torch
        }
      }
    }
  };

  const handleSwitchCamera = () => {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextMode);
    startCamera(nextMode);
  };

  const captureFrameFromVideo = async (): Promise<{ file: File; dataUrl: string } | null> => {
    const video = videoRef.current;
    if (!isCameraActive || !video || video.readyState < 2) return null;

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 960;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
    );
    if (!blob) return null;

    const file = new File([blob], `agrivision-scan-${Date.now()}.jpg`, {
      type: 'image/jpeg',
    });

    return { file, dataUrl };
  };

  const mapApiResultToRecord = (data: any, imageUrl: string): DiagnosticRecord => {
    const confidence = Math.round((data.confidence_score || 0) * 100);
    return {
      id: `diag-${data.id || Date.now().toString().slice(-4)}`,
      sessionTitle: data.disease_name || 'Hasil Pemeriksaan',
      block: data.farm_block_id ? `Blok ${data.farm_block_id}` : 'Petak Kebun',
      crop: data.crop_id ? `Tanaman #${data.crop_id}` : 'Tanaman Kebun',
      dateStr:
        'Hari Ini, ' +
        new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) +
        ' WIB',
      timeAgo: 'Baru Saja',
      diseaseName: data.disease_name || 'Belum Dapat Dipastikan',
      latinName: data.latin_name || '-',
      category: data.category || '-',
      confidence,
      accuracyLabel: `Kemiripan ${confidence}%`,
      isVerified: false,
      image: imageUrl,
      heatmapCoords: {
        top: '38%',
        left: '42%',
        width: '96px',
        height: '96px',
        label: 'Titik Gejala',
      },
      symptoms: (data.symptoms || []).map((s: any) => ({
        number: s.number,
        title: s.title,
        description: s.description,
      })),
      limitations:
        data.limitations ||
        'Hasil ini merupakan dugaan awal dari foto dan bukan pengganti pemeriksaan langsung di kebun.',
      steps: (data.actions || []).map((a: any) => ({
        letter: a.letter,
        title: a.title,
        description: a.description,
      })),
      treatmentNotes: data.treatment_notes || '-',
      feedback: undefined,
    };
  };

  const handleCapture = async () => {
    setIsAnalyzing(true);
    setAnalysisError(null);
    setAnalysisStatus('Menyiapkan foto...');

    let fileToUpload = selectedFile;
    let previewUrl = customImage;

    if (isCameraActive && !fileToUpload) {
      const captured = await captureFrameFromVideo();
      if (captured) {
        fileToUpload = captured.file;
        previewUrl = captured.dataUrl;
        setCustomImage(captured.dataUrl);
        setSelectedFile(captured.file);
        stopCamera();
      }
    }

    if (USE_API && fileToUpload) {
      try {
        setAnalysisStatus('Mengirim foto...');
        const token = localStorage.getItem('agrivision_auth_token') || undefined;
        const uploadResult = await submitDiagnosis(fileToUpload, { token });

        if (!uploadResult.success) {
          throw new Error(uploadResult.message || 'Gagal mengirim foto');
        }

        const diagnosisId = uploadResult.data.id;
        setAnalysisStatus('Memeriksa bercak daun...');

        const result = await pollDiagnosisUntilDone(diagnosisId, {
          token,
          intervalMs: 2000,
          maxAttempts: 60,
        });

        if (result.status === 'failed') {
          setAnalysisError(result.limitations || 'Pemeriksaan belum berhasil. Coba foto ulang.');
          setIsAnalyzing(false);
          setAnalysisStatus('');
          return;
        }

        const record = mapApiResultToRecord(result, previewUrl || ASSETS.chiliLeafInField);
        onNewScan(record);
        setIsAnalyzing(false);
        setAnalysisStatus('');
        setActiveTab('detail');
        return;
      } catch (err: any) {
        console.error('API diagnosis error:', err);
        setAnalysisError(err.message || 'Server tidak terhubung. Menampilkan contoh hasil.');
      }
    }

    setAnalysisStatus('Memeriksa bercak daun...');
    setTimeout(() => {
      setIsAnalyzing(false);
      setAnalysisStatus('');
      setAnalysisError(null);
      const record: DiagnosticRecord = {
        id: `diag-${Date.now().toString().slice(-4)}`,
        sessionTitle: 'Blok B, Cabai Rawit Merah',
        block: 'Blok B',
        crop: 'Cabai Rawit Merah (Capsicum frutescens)',
        dateStr:
          'Hari Ini, ' +
          new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) +
          ' WIB',
        timeAgo: 'Baru Saja',
        diseaseName: 'Bercak Daun Cercospora',
        latinName: 'Cercospora capsici • Jamur Daun',
        category: 'Penyakit Jamur Lapangan',
        confidence: 87,
        accuracyLabel: 'Kemiripan 87%',
        isVerified: false,
        image: previewUrl || ASSETS.chiliLeafInField,
        heatmapCoords: {
          top: '38%',
          left: '42%',
          width: '96px',
          height: '96px',
          label: 'Titik Bercak',
        },
        symptoms: [
          {
            number: 1,
            title: 'Tengah Bercak Abu-abu Pucat',
            description: 'Bagian tengah mengering selebar 3 sampai 5 milimeter.',
          },
          {
            number: 2,
            title: 'Pinggiran Bercak Menguning',
            description: 'Ada lingkaran kuning di sekeliling bercak cokelat.',
          },
          {
            number: 3,
            title: 'Tulang Daun Utama Masih Utuh',
            description: 'Bercak belum merusak tulang daun utama (tahap awal).',
          },
        ],
        limitations:
          'Aplikasi baru melihat satu sisi daun. Batang, bawah daun, dan akar tetap perlu dicek langsung.',
        steps: [
          {
            letter: 'A',
            title: 'Periksa Tanaman di Sebelahnya',
            description: 'Cek 3 sampai 5 pohon di dekatnya apakah bercak sudah menular.',
          },
          {
            letter: 'B',
            title: 'Petik dan Buang Daun Sakit',
            description: 'Masukkan daun bercak ke kantong tertutup, jangan jatuh di bedengan.',
          },
          {
            letter: 'C',
            title: 'Tunda Semprot Obat Kimia Keras',
            description: 'Gunakan perawatan hayati dulu atau tanyakan ke petugas PPL.',
          },
        ],
        treatmentNotes: 'Pangkas daun bawah yang sakit dan gunakan Trichoderma sp.',
      };

      onNewScan(record);
      setActiveTab('detail');
    }, 1000);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const hasValidExtension = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    const hasValidMime = ALLOWED_MIME_TYPES.includes(file.type);

    if (!hasValidMime || !hasValidExtension) {
      setAnalysisError('File bukan foto. Pilih foto daun berformat JPG atau PNG.');
      e.target.value = '';
      return;
    }

    if (file.size === 0) {
      setAnalysisError('File foto kosong. Pilih foto lain.');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setAnalysisError('Ukuran foto lebih dari 5 MB. Pilih foto lain yang lebih ringan.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      setAnalysisError('Foto gagal dibaca. Coba pilih foto lain.');
      e.target.value = '';
    };
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (!dataUrl || !dataUrl.startsWith('data:image/')) {
        setAnalysisError('File tersebut bukan foto daun yang valid.');
        e.target.value = '';
        return;
      }

      const testImg = new Image();
      testImg.onload = () => {
        if (testImg.naturalWidth <= 0 || testImg.naturalHeight <= 0) {
          setAnalysisError('File foto rusak dan tidak bisa dibuka.');
          e.target.value = '';
          return;
        }
        stopCamera();
        setAnalysisError(null);
        setSelectedFile(file);
        setCustomImage(dataUrl);
      };
      testImg.onerror = () => {
        setAnalysisError('File foto rusak. Pilih foto daun lain yang jelas.');
        e.target.value = '';
      };
      testImg.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="w-full max-w-4xl mx-auto pb-4">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileUpload}
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
      />
      <input
        type="file"
        ref={nativeCameraInputRef}
        onChange={handleFileUpload}
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="hidden"
      />

      {/* Responsive Split on Desktop, Zero-Scroll Stack on Mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        {/* Left: Compact Camera Viewfinder */}
        <div className="lg:col-span-7 flex flex-col gap-2">
          <div className="relative w-full h-[270px] sm:h-[340px] bg-[#14261C] rounded-2xl overflow-hidden flex flex-col justify-between shadow-[0_3px_12px_rgba(20,38,28,0.12)] border border-[#2C3E32]">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`absolute inset-0 w-full h-full object-cover z-0 ${
                isCameraActive && !customImage ? 'block' : 'hidden'
              }`}
            />

            {(!isCameraActive || customImage) && (
              <img
                alt="Pratinjau foto daun"
                className="absolute inset-0 w-full h-full object-cover z-0"
                src={customImage || ASSETS.chiliLeafInField}
              />
            )}

            <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/65 pointer-events-none z-10"></div>

            {flashOn && (
              <div className="absolute inset-0 bg-white/15 pointer-events-none z-15"></div>
            )}

            {gridOn && (
              <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none z-10 opacity-30">
                <div className="border-r border-b border-white"></div>
                <div className="border-r border-b border-white"></div>
                <div className="border-b border-white"></div>
                <div className="border-r border-b border-white"></div>
                <div className="border-r border-b border-white"></div>
                <div className="border-b border-white"></div>
                <div className="border-r border-white"></div>
                <div className="border-r border-white"></div>
                <div></div>
              </div>
            )}

            {/* Target Box */}
            <div className="absolute inset-0 flex items-center justify-center p-6 pointer-events-none z-10">
              <div className="relative w-44 h-44 sm:w-52 sm:h-52 rounded-2xl">
                <div className="absolute top-0 left-0 w-7 h-7 rounded-tl-xl border-t-3 border-l-3 border-[#A7F3B9]"></div>
                <div className="absolute top-0 right-0 w-7 h-7 rounded-tr-xl border-t-3 border-r-3 border-[#A7F3B9]"></div>
                <div className="absolute bottom-0 left-0 w-7 h-7 rounded-bl-xl border-b-3 border-l-3 border-[#A7F3B9]"></div>
                <div className="absolute bottom-0 right-0 w-7 h-7 rounded-br-xl border-b-3 border-r-3 border-[#A7F3B9]"></div>
              </div>
            </div>

            {/* Top Viewfinder Bar */}
            <div className="relative z-20 flex items-center justify-between p-2.5 gap-2">
              <button
                type="button"
                onClick={handleToggleFlash}
                className="h-9 flex items-center gap-1.5 px-3 rounded-xl bg-black/75 text-white text-xs font-semibold btn-press"
              >
                <span
                  aria-hidden="true"
                  className={`material-symbols-outlined text-[18px] ${
                    flashOn ? 'text-amber-300' : 'text-white'
                  }`}
                >
                  {flashOn ? 'flash_on' : 'flash_off'}
                </span>
                <span>Lampu: {flashOn ? 'Nyala' : 'Mati'}</span>
              </button>

              <div className="flex items-center gap-1.5">
                {customImage ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomImage(null);
                      setSelectedFile(null);
                      startCamera(facingMode);
                    }}
                    className="h-9 flex items-center gap-1 px-3 rounded-xl bg-black/75 text-[#A7F3B9] text-xs font-semibold btn-press"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                      replay
                    </span>
                    <span>Foto Ulang</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      isCameraActive ? handleSwitchCamera() : nativeCameraInputRef.current?.click()
                    }
                    className="h-9 flex items-center gap-1 px-3 rounded-xl bg-black/75 text-white text-xs font-semibold btn-press"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-[#A7F3B9]">
                      {isCameraActive ? 'cameraswitch' : 'photo_camera'}
                    </span>
                    <span>{isCameraActive ? 'Putar' : 'Kamera HP'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setGridOn(!gridOn)}
                  aria-label={gridOn ? 'Matikan garis bantu' : 'Nyalakan garis bantu'}
                  className={`h-9 w-9 rounded-xl bg-black/75 flex items-center justify-center btn-press ${
                    gridOn ? 'text-[#A7F3B9]' : 'text-white/70'
                  }`}
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                    grid_4x4
                  </span>
                </button>
              </div>
            </div>

            {/* Bottom Viewfinder Prompt */}
            <div className="relative z-20 p-2.5">
              <p className="px-3 py-1.5 rounded-xl bg-black/80 text-white text-xs font-medium text-center">
                {customImage
                  ? 'Foto siap diperiksa. Tekan tombol hijau.'
                  : 'Paskan 1 helai daun sakit (jarak sejengkal tangan).'}
              </p>
            </div>
          </div>
        </div>

        {/* Right: Actions & Compact Tips */}
        <div className="lg:col-span-5 flex flex-col gap-2.5">
          {analysisError && (
            <div
              role="alert"
              className="flex items-center gap-2 p-3 rounded-xl bg-[#FDEBEC] border border-[#F3C2C5] text-[#8A1F1D] text-xs font-medium"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[18px] flex-shrink-0">
                error
              </span>
              <span className="flex-1">{analysisError}</span>
              <button
                type="button"
                onClick={() => setAnalysisError(null)}
                aria-label="Tutup pesan"
                className="w-7 h-7 flex items-center justify-center rounded-lg"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                  close
                </span>
              </button>
            </div>
          )}

          <div className="bg-white rounded-2xl p-3.5 border border-[#DCE2DA] shadow-[0_1px_2px_rgba(20,38,28,0.06)] flex flex-col gap-2.5">
            <button
              type="button"
              onClick={handleCapture}
              disabled={isAnalyzing}
              id="shutter-btn"
              className="w-full h-12 px-4 rounded-xl bg-[#123F23] text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 [@media(hover:hover)]:hover:bg-[#0D2E19] disabled:opacity-60 btn-press shadow-[0_2px_6px_rgba(18,63,35,0.22)]"
            >
              <span
                aria-hidden="true"
                className={`material-symbols-outlined text-[22px] ${isAnalyzing ? 'animate-spin' : ''}`}
              >
                {isAnalyzing ? 'progress_activity' : 'photo_camera'}
              </span>
              <span>
                {isAnalyzing
                  ? analysisStatus || 'Memeriksa daun...'
                  : customImage
                    ? 'Periksa Foto Ini'
                    : 'Jepret & Periksa Daun'}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isAnalyzing}
                className="h-10 px-3 rounded-xl bg-[#F6F5F0] border border-[#DCE2DA] text-[#14261C] text-xs font-bold flex items-center justify-center gap-1.5 [@media(hover:hover)]:hover:bg-[#ECEAE2] btn-press"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-[#123F23]">
                  photo_library
                </span>
                <span>Pilih Foto HP</span>
              </button>

              <button
                type="button"
                onClick={() => setIsSampleModalOpen(true)}
                className="h-10 px-3 rounded-xl bg-[#F6F5F0] border border-[#DCE2DA] text-[#14261C] text-xs font-bold flex items-center justify-center gap-1.5 [@media(hover:hover)]:hover:bg-[#ECEAE2] btn-press"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-[#123F23]">
                  help
                </span>
                <span>Contoh Foto</span>
              </button>
            </div>

            {cameraNotice && !customImage && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FBF3DB] border border-[#E6D095] text-[#5C3B00] text-xs">
                <span className="line-clamp-2">{cameraNotice}</span>
                <button
                  type="button"
                  onClick={() => nativeCameraInputRef.current?.click()}
                  className="h-8 px-2.5 rounded-lg bg-[#123F23] text-white text-[11px] font-bold flex-shrink-0 btn-press"
                >
                  Kamera HP
                </button>
              </div>
            )}
          </div>

          {/* Compact Tips: Collapsible on Mobile, Open-Friendly */}
          <details className="bg-white rounded-2xl border border-[#DCE2DA] overflow-hidden group" open>
            <summary className="h-10 px-3.5 cursor-pointer list-none flex items-center justify-between text-xs font-bold text-[#14261C]">
              <span>3 Tips Agar Foto Daun Jelas</span>
              <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-[#4A5A4E] group-open:rotate-180">
                expand_more
              </span>
            </summary>
            <ul className="px-3.5 pb-3 pt-1 border-t border-[#E6EAE4] flex flex-col gap-1.5 text-xs text-[#2C3E32]">
              <li className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#EDF5EE] text-[#123F23] font-bold text-[11px] flex items-center justify-center flex-shrink-0">1</span>
                <span>Pegang tangkai daun agar tidak goyang.</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#EDF5EE] text-[#123F23] font-bold text-[11px] flex items-center justify-center flex-shrink-0">2</span>
                <span>Fokuskan ke bagian bercak atau kuning.</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-[#EDF5EE] text-[#123F23] font-bold text-[11px] flex items-center justify-center flex-shrink-0">3</span>
                <span>Hindari tertutup bayangan tangan.</span>
              </li>
            </ul>
          </details>
        </div>
      </div>

      {/* Good vs Bad Photo Example Modal */}
      {isSampleModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="contoh-foto-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 overscroll-contain"
        >
          <div className="w-full max-w-md bg-white rounded-2xl p-4 flex flex-col gap-3 shadow-xl border border-[#DCE2DA]">
            <div className="flex items-center justify-between pb-2 border-b border-[#E6EAE4]">
              <h3 id="contoh-foto-title" className="text-base font-bold text-[#14261C]">
                Contoh Cara Memotret Daun
              </h3>
              <button
                type="button"
                onClick={() => setIsSampleModalOpen(false)}
                aria-label="Tutup contoh foto"
                className="w-8 h-8 rounded-lg bg-[#F6F5F0] flex items-center justify-center text-[#3E5244] btn-press"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                  close
                </span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex flex-col gap-1.5 p-2 rounded-xl bg-[#EDF5EE] border border-[#C8DEC9]">
                <div className="relative w-full aspect-square rounded-lg overflow-hidden bg-[#ECEAE2]">
                  <img
                    className="w-full h-full object-cover"
                    alt="Contoh foto daun benar"
                    src={ASSETS.goodPhoto}
                  />
                  <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-[#123F23] text-white text-[11px] font-bold">
                    Benar
                  </span>
                </div>
                <span className="text-xs text-[#123F23] font-bold text-center">
                  1 Daun Jelas & Terang
                </span>
              </div>

              <div className="flex flex-col gap-1.5 p-2 rounded-xl bg-[#FDEBEC] border border-[#F3C2C5]">
                <div className="relative w-full aspect-square rounded-lg overflow-hidden bg-[#ECEAE2]">
                  <img
                    className="w-full h-full object-cover opacity-85"
                    alt="Contoh foto daun salah"
                    src={ASSETS.badPhoto}
                  />
                  <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded bg-[#8A1F1D] text-white text-[11px] font-bold">
                    Salah
                  </span>
                </div>
                <span className="text-xs text-[#8A1F1D] font-bold text-center">
                  Buram & Gelap
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsSampleModalOpen(false)}
              className="w-full h-10 rounded-xl bg-[#123F23] text-white text-xs sm:text-sm font-bold flex items-center justify-center btn-press"
            >
              Mengerti, Siap Memotret
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
