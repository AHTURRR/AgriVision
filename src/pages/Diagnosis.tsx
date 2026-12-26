import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { cropApi, diagnosisApi } from '../services/api';
import { captureNativeLeafPhoto, isNativeApp } from '../utils/camera';
import { LiveCameraScanner } from '../components/LiveCameraScanner';
import { 
  Upload, 
  X, 
  Sparkles, 
  Camera, 
  AlertCircle, 
  CheckCircle2, 
  Lightbulb, 
  Image as ImageIcon,
  ShieldCheck,
  RefreshCw,
  Loader2
} from 'lucide-react';
import { Card, CardBody } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';

export const Diagnosis: React.FC = () => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [crops, setCrops] = useState<Array<{ id: number; name: string; latin_name?: string; type?: string }>>([]);
  const [selectedCropId, setSelectedCropId] = useState<number | undefined>(undefined);
  const [scanMode, setScanMode] = useState<'live' | 'upload'>('live');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const handleCameraCapture = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setError(null);
    if (isNativeApp()) {
      try {
        const file = await captureNativeLeafPhoto('camera');
        if (file) {
          handleFile(file);
        }
      } catch (err: any) {
        setError(err?.message || 'Gagal membuka kamera perangkat. Pastikan izin kamera telah diberikan.');
      }
      return;
    }
    cameraInputRef.current?.click();
  };

  const handleGallerySelect = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setError(null);
    if (isNativeApp()) {
      try {
        const file = await captureNativeLeafPhoto('gallery');
        if (file) {
          handleFile(file);
        }
      } catch (err: any) {
        setError(err?.message || 'Gagal membuka galeri foto perangkat.');
      }
      return;
    }
    fileInputRef.current?.click();
  };

  useEffect(() => {
    cropApi
      .getAll()
      .then((items) => {
        setCrops(items);
        if (items.length > 0) {
          setSelectedCropId(items[0].id);
        }
      })
      .catch(() => {
        // Silent fallback if crops endpoint is unavailable
      });
  }, []);

  const handleFile = (file: File) => {
    setError(null);

    // Validate size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setError('Ukuran file foto melebihi batas 5MB. Silakan pilih foto dengan ukuran lebih kecil.');
      return;
    }

    // Validate type
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!validTypes.includes(file.type)) {
      setError('Format file tidak didukung. Harap unggah format JPG, JPEG, PNG, atau WebP.');
      return;
    }

    setSelectedFile(file);
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFile(file);
    }
  };

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFile(file);
    }
  }, []);

  const handleReset = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const submitFileForDiagnosis = async (file: File) => {
    setIsAnalyzing(true);
    setError(null);

    try {
      const result = await diagnosisApi.upload(file, undefined, selectedCropId);
      if (result?.id) {
        navigate(`/diagnosis/${result.id}`);
      } else {
        navigate('/history');
      }
    } catch (err: any) {
      const message =
        err.response?.data?.message ||
        err.message ||
        'Terjadi kesalahan saat memproses gambar ke server AI. Periksa koneksi internet Anda.';
      setError(message);
      setIsAnalyzing(false);
    }
  };

  const handleSubmit = async () => {
    if (!selectedFile) return;
    await submitFileForDiagnosis(selectedFile);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="text-center space-y-2 max-w-2xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100/80 text-[#14532D] text-xs font-semibold">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Computer Vision AI — YOLO</span>
        </div>
        <h1 className="text-2xl sm:text-4xl font-extrabold text-gray-900 tracking-tight">
          Diagnosis Penyakit Daun Tanaman
        </h1>
        <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">
          Unggah foto daun yang bergejala penyakit. Model Computer Vision akan melokalisasi bercak, mendeteksi jenis patogen, dan memberikan rekomendasi penanganan awal.
        </p>
      </div>

      {/* Main Upload Card */}
      <Card className="overflow-hidden border-2 border-emerald-100 shadow-md">
        <CardBody className="p-6 sm:p-10">
          {crops.length > 0 && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-[#F0FDF4]/60 px-4 py-3">
              <div className="text-xs sm:text-sm font-semibold text-[#14532D]">
                Komoditas Tanaman
              </div>
              <div className="flex flex-wrap gap-2">
                {crops.map((crop) => (
                  <button
                    key={crop.id}
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => setSelectedCropId(crop.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      selectedCropId === crop.id
                        ? 'bg-[#14532D] text-white shadow-xs'
                        : 'bg-white text-slate-600 border border-slate-200 hover:border-emerald-300'
                    }`}
                  >
                    {crop.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          {error && (
            <Alert type="error" onClose={() => setError(null)} className="mb-6">
              {error}
            </Alert>
          )}

          {/* Mode Switcher: Live Camera vs Upload File */}
          <div className="mb-6 grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => setScanMode('live')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                scanMode === 'live'
                  ? 'bg-[#14532D] text-white shadow-xs'
                  : 'text-slate-600 hover:text-gray-900'
              }`}
            >
              <Camera className="w-4 h-4" />
              <span>Kamera Live (Otomatis)</span>
            </button>
            <button
              type="button"
              onClick={() => setScanMode('upload')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                scanMode === 'upload'
                  ? 'bg-[#14532D] text-white shadow-xs'
                  : 'text-slate-600 hover:text-gray-900'
              }`}
            >
              <Upload className="w-4 h-4" />
              <span>Upload / Galeri Foto</span>
            </button>
          </div>

          {scanMode === 'live' ? (
            <LiveCameraScanner
              cropId={selectedCropId}
              cropName={crops.find((c) => c.id === selectedCropId)?.name}
              isSaving={isAnalyzing}
              onCaptureAndSave={submitFileForDiagnosis}
            />
          ) : !previewUrl ? (
            /* Upload Drop Area */
            <div
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-3 border-dashed rounded-3xl p-8 sm:p-12 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-200 min-h-[320px] ${
                dragActive
                  ? 'border-[#14532D] bg-[#DCFCE7]/40 scale-[0.99]'
                  : 'border-emerald-200 hover:border-emerald-400 hover:bg-[#F0FDF4]/50 bg-white'
              }`}
            >
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-[#14532D] flex items-center justify-center mb-4 border border-emerald-100 shadow-2xs">
                <Upload className="w-8 h-8 text-[#14532D]" />
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-gray-900 mb-1">
                Pilih atau Tarik Foto Daun ke Sini
              </h3>
              <p className="text-xs sm:text-sm text-[#64748B] max-w-sm mb-6">
                Format yang didukung: JPG, PNG, atau WebP (ukuran maksimal 5 MB).
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3">
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={handleCameraCapture}
                  leftIcon={<Camera className="w-4 h-4" />}
                >
                  Ambil Foto Kamera
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  onClick={handleGallerySelect}
                  leftIcon={<ImageIcon className="w-4 h-4" />}
                >
                  Pilih dari Galeri
                </Button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/jpg,image/webp"
                className="hidden"
                onChange={handleInputChange}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleInputChange}
              />
            </div>
          ) : (
            /* Image Preview & Action */
            <div className="space-y-6">
              <div className="relative rounded-2xl overflow-hidden bg-slate-900/5 flex items-center justify-center min-h-[300px] max-h-[460px] border border-slate-200">
                <img
                  src={previewUrl}
                  alt="Pratinjau Daun"
                  className="max-h-[440px] w-auto object-contain rounded-xl"
                />

                {!isAnalyzing && (
                  <button
                    onClick={handleReset}
                    className="absolute top-4 right-4 bg-white/90 hover:bg-white text-slate-700 hover:text-rose-600 p-2.5 rounded-full shadow-md transition-colors cursor-pointer"
                    title="Ganti atau Hapus Foto"
                  >
                    <X className="w-5 h-5" />
                  </button>
                )}

                {isAnalyzing && (
                  <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs flex flex-col items-center justify-center text-white p-6 text-center animate-in fade-in">
                    <div className="w-14 h-14 rounded-full bg-[#14532D] text-white flex items-center justify-center mb-3 shadow-lg shadow-emerald-950/40">
                      <Loader2 className="w-7 h-7 animate-spin text-[#DCFCE7]" />
                    </div>
                    <h3 className="text-lg font-bold mb-1">Menganalisis Citra Daun dengan YOLO...</h3>
                    <p className="text-xs text-emerald-100 max-w-sm">
                      Model Computer Vision sedang melokalisasi bercak daun, menghitung tingkat keyakinan, dan menyiapkan saran penanganan.
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2 text-xs text-[#64748B] w-full sm:w-auto">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="truncate max-w-xs">{selectedFile?.name}</span>
                  <span className="text-slate-400">
                    ({(selectedFile?.size ? selectedFile.size / 1024 / 1024 : 0).toFixed(2)} MB)
                  </span>
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    onClick={handleReset}
                    disabled={isAnalyzing}
                  >
                    Ganti Foto
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    isLoading={isAnalyzing}
                    onClick={handleSubmit}
                    leftIcon={<Sparkles className="w-4 h-4" />}
                  >
                    Mulai Analisis AI
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Guide & Best Practices */}
      <div className="grid sm:grid-cols-3 gap-4 sm:gap-6">
        <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-2xs space-y-2">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#14532D] flex items-center justify-center font-bold">
            1
          </div>
          <h4 className="text-sm font-bold text-gray-900">Pencahayaan Jelas</h4>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Ambil foto di bawah cahaya matahari alami atau pencahayaan terang tanpa bayangan tebal.
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-2xs space-y-2">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#14532D] flex items-center justify-center font-bold">
            2
          </div>
          <h4 className="text-sm font-bold text-gray-900">Fokus Pada Gejala</h4>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Pastikan bercak, perubahan warna, atau lubang daun terlihat tajam di tengah bingkai foto.
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-2xs space-y-2">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#14532D] flex items-center justify-center font-bold">
            3
          </div>
          <h4 className="text-sm font-bold text-gray-900">Satu Daun Dominan</h4>
          <p className="text-xs text-[#64748B] leading-relaxed">
            Hindari kerumunan dedaunan yang tumpang tindih agar analisis patologi akurat dan spesifik.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Diagnosis;
