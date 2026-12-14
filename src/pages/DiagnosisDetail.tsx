import React, { useEffect, useState, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { diagnosisApi, getStorageUrl } from '../services/api';
import { DiagnosisRecord } from '../types';
import { exportDiagnosesToPDF } from '../utils/exportReport';
import { useAuth } from '../contexts/AuthContext';
import { 
  ArrowLeft, 
  ShieldCheck, 
  AlertCircle, 
  Loader2, 
  CheckCircle2, 
  AlertTriangle, 
  HelpCircle, 
  Sparkles, 
  RefreshCw, 
  Calendar, 
  Clock, 
  FileText, 
  Share2, 
  Check, 
  Info,
  Maximize2,
  X
} from 'lucide-react';
import { StatusBadge } from '../components/ui/Badge';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { format } from 'date-fns';
import { id } from 'date-fns/locale';

export const DiagnosisDetail: React.FC = () => {
  const { id: diagnosisId } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [diagnosis, setDiagnosis] = useState<DiagnosisRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationNote, setVerificationNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState(false);
  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [showDetections, setShowDetections] = useState(true);

  const pollingTimerRef = useRef<any>(null);

  const fetchDetail = async (silent = false) => {
    if (!diagnosisId) return;
    if (!silent) setIsLoading(true);
    try {
      const data = await diagnosisApi.getById(diagnosisId);
      setDiagnosis(data);

      // Auto poll if processing
      if (data.status === 'pending' || data.status === 'processing') {
        pollingTimerRef.current = setTimeout(() => {
          fetchDetail(true);
        }, 3000);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Gagal memuat detail diagnosis dari server.');
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail();
    return () => {
      if (pollingTimerRef.current) clearTimeout(pollingTimerRef.current);
    };
  }, [diagnosisId]);

  const handleVerify = async (status: 'confirmed' | 'uncertain' | 'different') => {
    if (!diagnosisId) return;
    setIsVerifying(true);
    setFeedbackSuccess(false);
    try {
      await diagnosisApi.verify(diagnosisId, status, verificationNote || undefined);
      setFeedbackSuccess(true);
      await fetchDetail(true);
      setTimeout(() => setFeedbackSuccess(false), 4000);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Gagal menyimpan umpan balik verifikasi.');
    } finally {
      setIsVerifying(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-[calc(100vh-8rem)] flex flex-col items-center justify-center gap-3 p-4">
        <Loader2 className="w-10 h-10 text-[#14532D] animate-spin" />
        <p className="text-sm font-semibold text-gray-700">Memuat rincian diagnosis...</p>
      </div>
    );
  }

  if (error || !diagnosis) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-gray-900">Diagnosis Tidak Ditemukan</h2>
        <p className="text-sm text-[#64748B]">{error || 'Data pemeriksaan tidak tersedia atau telah dihapus.'}</p>
        <Button variant="primary" onClick={() => navigate('/history')}>
          Kembali ke Riwayat
        </Button>
      </div>
    );
  }

  const isProcessing = diagnosis.status === 'pending' || diagnosis.status === 'processing';
  const imageUrl = getStorageUrl(diagnosis.image?.path || diagnosis.image_path);
  const currentVerification = diagnosis.verifications?.[0]?.status;

  const detectionBoxes: Array<{
    top: string;
    left: string;
    width: string;
    height: string;
    label?: string;
    class_name?: string;
  }> =
    Array.isArray(diagnosis.detections) && diagnosis.detections.length > 0
      ? diagnosis.detections
      : diagnosis.heatmap_coords || diagnosis.heatmapCoords
        ? [diagnosis.heatmap_coords || diagnosis.heatmapCoords]
        : [];

  const confidenceScorePercent =
    diagnosis.confidence_score !== undefined && diagnosis.confidence_score !== null
      ? Math.round(
          diagnosis.confidence_score <= 1
            ? diagnosis.confidence_score * 100
            : diagnosis.confidence_score
        )
      : null;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Top Breadcrumb & Action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/history"
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#64748B] hover:text-[#14532D] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Kembali ke Riwayat
        </Link>

        <div className="flex items-center gap-2">
          {isProcessing ? (
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-3.5 py-1.5 rounded-full">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-600" />
              <span>Memproses inferensi AI...</span>
            </div>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => exportDiagnosesToPDF([diagnosis], user)}
              leftIcon={<FileText className="w-4 h-4 text-emerald-700" />}
            >
              Cetak PDF
            </Button>
          )}
        </div>
      </div>

      {/* Main Grid Layout */}
      <div className="grid md:grid-cols-3 gap-6 sm:gap-8 items-start">
        {/* Left Column (1/3): Photo Card & Meta */}
        <div className="md:col-span-1 space-y-6">
          {/* Plant Leaf Image */}
          <Card className="overflow-hidden border border-[#E2E8F0] shadow-sm">
            <div className="relative group bg-slate-100 min-h-[240px] flex items-center justify-center p-2">
              {imageUrl ? (
                <>
                  <div className="relative inline-block max-w-full">
                    <img
                      src={imageUrl}
                      alt="Foto Daun yang Diperiksa"
                      className="max-h-72 w-auto max-w-full object-contain rounded-lg cursor-pointer block"
                      onClick={() => setImageModalOpen(true)}
                    />
                    {showDetections &&
                      detectionBoxes.map((box, idx) => (
                        <div
                          key={idx}
                          style={{
                            top: box.top,
                            left: box.left,
                            width: box.width,
                            height: box.height,
                          }}
                          className={`absolute pointer-events-none rounded-md border-2 ${
                            box.class_name === 'rice_healthy'
                              ? 'border-emerald-400 bg-emerald-400/10'
                              : idx === 0
                                ? 'border-rose-500 bg-rose-500/10'
                                : 'border-amber-400 bg-amber-400/10'
                          }`}
                        >
                          {box.label && (
                            <span
                              className={`absolute -top-5 left-0 px-1.5 py-0.5 rounded text-[10px] font-bold text-white whitespace-nowrap shadow-xs ${
                                box.class_name === 'rice_healthy'
                                  ? 'bg-emerald-600'
                                  : idx === 0
                                    ? 'bg-rose-600'
                                    : 'bg-amber-600'
                              }`}
                            >
                              {box.label}
                            </span>
                          )}
                        </div>
                      ))}
                  </div>
                  {detectionBoxes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowDetections((v) => !v)}
                      className="absolute bottom-3 left-3 bg-white/90 hover:bg-white text-slate-700 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold shadow-md transition-all cursor-pointer"
                    >
                      {showDetections ? 'Sembunyikan Box' : 'Tampilkan Box'}
                    </button>
                  )}
                  <button
                    onClick={() => setImageModalOpen(true)}
                    className="absolute bottom-3 right-3 bg-white/90 hover:bg-white text-slate-700 p-2 rounded-xl shadow-md transition-all opacity-90 group-hover:opacity-100 cursor-pointer"
                    title="Perbesar Foto"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <div className="text-center p-8 text-slate-400">
                  <AlertCircle className="w-8 h-8 mx-auto mb-2" />
                  <p className="text-xs">Foto tidak tersedia</p>
                </div>
              )}
            </div>

            <CardBody className="p-4 sm:p-5 space-y-3">
              <h4 className="text-xs uppercase font-extrabold tracking-wider text-[#64748B]">
                Metadata Pemeriksaan
              </h4>

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between pb-2 border-b border-slate-100">
                  <span className="text-[#64748B]">Waktu Scan</span>
                  <span className="font-semibold text-slate-800">
                    {format(new Date(diagnosis.created_at || Date.now()), 'dd MMM yyyy, HH:mm', { locale: id })}
                  </span>
                </div>

                <div className="flex justify-between pb-2 border-b border-slate-100 items-center">
                  <span className="text-[#64748B]">Status Analisis</span>
                  <StatusBadge status={diagnosis.status || 'completed'} />
                </div>

                {confidenceScorePercent !== null && (
                  <div className="flex justify-between pb-2 border-b border-slate-100 items-center">
                    <span className="text-[#64748B]">Tingkat Keyakinan AI</span>
                    <span className="font-extrabold text-[#14532D] bg-[#DCFCE7] px-2 py-0.5 rounded-md">
                      {confidenceScorePercent}%
                    </span>
                  </div>
                )}

                {diagnosis.ai_provider && (
                  <div className="flex justify-between text-[11px] text-slate-400 pt-1">
                    <span>Engine</span>
                    <span className="font-medium text-slate-600">
                      {diagnosis.ai_provider} ({diagnosis.ai_model_version || 'yolo-cv'})
                    </span>
                  </div>
                )}
              </div>
            </CardBody>
          </Card>

          {/* Verification / Field Feedback Box */}
          {diagnosis.status === 'completed' && (
            <Card className="border border-emerald-100 bg-[#F0FDF4]/60">
              <CardBody className="p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#14532D]" />
                  <h4 className="text-sm font-bold text-[#14532D]">Validasi Petani di Lapangan</h4>
                </div>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Apakah hasil diagnosis ini sesuai dengan pengamatan langsung di kebun Anda?
                </p>

                {feedbackSuccess && (
                  <Alert type="success" className="text-xs py-2">
                    Umpan balik berhasil disimpan! Terima kasih atas kontribusi Anda.
                  </Alert>
                )}

                <div className="grid grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleVerify('confirmed')}
                    disabled={isVerifying}
                    className={`p-2.5 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                      currentVerification === 'confirmed'
                        ? 'border-emerald-600 bg-white text-emerald-800 shadow-xs ring-2 ring-emerald-500/20'
                        : 'border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Sesuai</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleVerify('uncertain')}
                    disabled={isVerifying}
                    className={`p-2.5 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                      currentVerification === 'uncertain'
                        ? 'border-amber-500 bg-white text-amber-800 shadow-xs ring-2 ring-amber-500/20'
                        : 'border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <HelpCircle className="w-4 h-4 text-amber-600" />
                    <span>Ragu-ragu</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleVerify('different')}
                    disabled={isVerifying}
                    className={`p-2.5 rounded-xl border text-xs font-semibold flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                      currentVerification === 'different'
                        ? 'border-rose-500 bg-white text-rose-800 shadow-xs ring-2 ring-rose-500/20'
                        : 'border-[#E2E8F0] bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4 text-rose-600" />
                    <span>Berbeda</span>
                  </button>
                </div>

                <div className="pt-2">
                  <textarea
                    rows={2}
                    placeholder="Catatan perkembangan atau tindak lanjut (opsional)..."
                    value={verificationNote}
                    onChange={(e) => setVerificationNote(e.target.value)}
                    className="w-full text-xs p-2.5 bg-white border border-[#E2E8F0] rounded-xl focus:outline-none focus:border-[#14532D]"
                  />
                </div>
              </CardBody>
            </Card>
          )}
        </div>

        {/* Right Column (2/3): Disease Details, Symptoms & Actions */}
        <div className="md:col-span-2 space-y-6">
          {isProcessing ? (
            <Card className="p-10 text-center space-y-4 border-2 border-emerald-100 bg-[#F0FDF4]/30">
              <div className="w-16 h-16 rounded-full bg-[#14532D] text-white flex items-center justify-center mx-auto shadow-md shadow-emerald-950/20">
                <Loader2 className="w-8 h-8 animate-spin text-[#DCFCE7]" />
              </div>
              <div className="space-y-1">
                <h3 className="text-xl font-extrabold text-gray-900">
                  Model AI Sedang Menganalisis Sampel Daun
                </h3>
                <p className="text-xs sm:text-sm text-[#64748B] max-w-md mx-auto leading-relaxed">
                  Model Computer Vision (YOLO) sedang melokalisasi bercak patogen dan merumuskan langkah penanganan yang tepat. Halaman ini diperbarui secara otomatis.
                </p>
              </div>
            </Card>
          ) : (
            <>
              {diagnosis.status === 'low_confidence' && (
                <Alert type="warning" className="border-amber-300 bg-amber-50">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-amber-900">Objek Daun atau Gejala Kurang Jelas</p>
                      <p className="text-xs text-amber-800 mt-0.5">
                        Ambil foto ulang lebih dekat (15–25 cm), pastikan cahaya cukup dan helai daun berada di tengah frame.
                      </p>
                    </div>
                    <Button variant="primary" size="sm" onClick={() => navigate('/diagnosis')} className="shrink-0">
                      Foto Ulang
                    </Button>
                  </div>
                </Alert>
              )}

              {diagnosis.status === 'failed' && (
                <Alert type="error">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="font-bold">Analisis Computer Vision Gagal</p>
                      <p className="text-xs mt-0.5">
                        {diagnosis.limitations || 'Pastikan server FastAPI cv-service aktif dan model best.pt tersedia.'}
                      </p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => navigate('/diagnosis')} className="shrink-0 bg-white">
                      Coba Lagi
                    </Button>
                  </div>
                </Alert>
              )}

              {/* Disease Identification Header */}
              <Card className="overflow-hidden border border-[#E2E8F0] shadow-sm">
                <div className="p-6 sm:p-8 space-y-4">
                  {(() => {
                    const isHealthy =
                      detectionBoxes[0]?.class_name === 'rice_healthy' ||
                      (diagnosis.disease_name || '').toLowerCase().includes('sehat');
                    const isLowOrFailed = diagnosis.status === 'low_confidence' || diagnosis.status === 'failed';
                    return (
                      <div
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                          isLowOrFailed
                            ? 'bg-amber-100 text-amber-900'
                            : isHealthy
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-[#DCFCE7] text-[#14532D]'
                        }`}
                      >
                        <ShieldCheck className={`w-4 h-4 ${isLowOrFailed ? 'text-amber-600' : 'text-[#16A34A]'}`} />
                        <span>
                          {isLowOrFailed
                            ? 'Perlu Pengambilan Foto Ulang'
                            : isHealthy
                              ? 'Tanaman Terdeteksi Sehat'
                              : 'Hasil Deteksi Patologi'}
                        </span>
                      </div>
                    );
                  })()}

                  <div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">
                      {diagnosis.disease_name || 'Tidak Terdeteksi Infeksi Patogen'}
                    </h1>
                    {diagnosis.latin_name && (
                      <p className="text-sm italic font-medium text-emerald-800 mt-1">
                        {diagnosis.latin_name}
                      </p>
                    )}
                  </div>

                  {diagnosis.treatment_notes && (
                    <div className="pt-4 border-t border-slate-100">
                      <h4 className="text-xs font-bold text-[#64748B] uppercase tracking-wider mb-1.5">
                        Ringkasan Klinis & Pengobatan
                      </h4>
                      <p className="text-sm text-slate-700 leading-relaxed">
                        {diagnosis.treatment_notes}
                      </p>
                    </div>
                  )}
                </div>
              </Card>

              {/* Symptoms List */}
              {diagnosis.symptoms && diagnosis.symptoms.length > 0 && (
                <Card>
                  <CardHeader
                    title="Ciri-Ciri & Gejala Visual yang Terdeteksi"
                    subtitle="Indikasi visual yang ditemukan pada lembar daun yang dianalisis"
                  />
                  <CardBody className="pt-0 space-y-3">
                    {diagnosis.symptoms.map((symptom: any, idx: number) => (
                      <div
                        key={symptom.id || idx}
                        className="p-4 rounded-xl bg-amber-50/50 border border-amber-200/60 flex items-start gap-3"
                      >
                        <div className="w-6 h-6 rounded-lg bg-amber-100 text-amber-800 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                          {symptom.number || idx + 1}
                        </div>
                        <div>
                          <h5 className="font-bold text-sm text-gray-900 mb-0.5">
                            {symptom.title}
                          </h5>
                          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                            {symptom.description}
                          </p>
                        </div>
                      </div>
                    ))}
                  </CardBody>
                </Card>
              )}

              {/* Treatment Actions */}
              {diagnosis.actions && diagnosis.actions.length > 0 && (
                <Card className="border-2 border-emerald-200/80 bg-[#F0FDF4]/30">
                  <CardHeader
                    title="Rekomendasi Tindak Lanjut & Pengendalian"
                    subtitle="Langkah-langkah penanganan terstruktur untuk mencegah penyebaran"
                  />
                  <CardBody className="pt-0 space-y-3">
                    {diagnosis.actions.map((action: any, idx: number) => (
                      <div
                        key={action.id || idx}
                        className="p-4 sm:p-5 rounded-2xl bg-white border border-emerald-100 shadow-2xs space-y-1.5"
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-lg bg-[#14532D] text-white text-xs font-bold flex items-center justify-center shrink-0">
                            {action.letter || idx + 1}
                          </span>
                          <h5 className="font-bold text-sm sm:text-base text-[#14532D]">
                            {action.title}
                          </h5>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-700 pl-8 leading-relaxed">
                          {action.description}
                        </p>
                      </div>
                    ))}
                  </CardBody>
                </Card>
              )}

              {/* Disclaimer / Limitations */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-[#64748B] flex items-start gap-3">
                <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <span className="font-bold text-slate-700">Batasan Analisis & Penafian:</span>
                  <p className="leading-relaxed">
                    {diagnosis.limitations ||
                      'Diagnosis ini merupakan hasil inferensi visual kecerdasan buatan dan ditujukan sebagai panduan awal. Lakukan konfirmasi langsung di lapangan atau konsultasi dengan Petugas Penyuluh Lapangan (PPL) sebelum melakukan aplikasi fungisida skala besar.'}
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Image Modal Lightbox */}
      {imageModalOpen && imageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setImageModalOpen(false)}
        >
          <div className="relative max-w-3xl w-full max-h-[90vh] flex flex-col items-center">
            <button
              onClick={() => setImageModalOpen(false)}
              className="absolute -top-10 right-0 text-white hover:text-emerald-400 p-2"
            >
              <X className="w-6 h-6" />
            </button>
            <div className="relative inline-block" onClick={(e) => e.stopPropagation()}>
              <img
                src={imageUrl}
                alt="Foto Daun Ukuran Penuh"
                className="max-h-[85vh] w-auto object-contain rounded-2xl shadow-2xl block"
              />
              {showDetections &&
                detectionBoxes.map((box, idx) => (
                  <div
                    key={idx}
                    style={{
                      top: box.top,
                      left: box.left,
                      width: box.width,
                      height: box.height,
                    }}
                    className={`absolute pointer-events-none rounded-md border-2 ${
                      box.class_name === 'rice_healthy'
                        ? 'border-emerald-400 bg-emerald-400/10'
                        : idx === 0
                          ? 'border-rose-500 bg-rose-500/10'
                          : 'border-amber-400 bg-amber-400/10'
                    }`}
                  >
                    {box.label && (
                      <span
                        className={`absolute -top-6 left-0 px-2 py-0.5 rounded text-xs font-bold text-white whitespace-nowrap shadow-xs ${
                          box.class_name === 'rice_healthy'
                            ? 'bg-emerald-600'
                            : idx === 0
                              ? 'bg-rose-600'
                              : 'bg-amber-600'
                        }`}
                      >
                        {box.label}
                      </span>
                    )}
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DiagnosisDetail;
