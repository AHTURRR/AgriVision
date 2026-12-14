import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { dashboardApi, diagnosisApi, getStorageUrl, DashboardSummary } from '../services/api';
import { DiagnosisRecord } from '../types';
import { 
  Sparkles, 
  History as HistoryIcon, 
  BookOpen, 
  AlertTriangle, 
  CheckCircle2, 
  ChevronRight, 
  Upload, 
  Calendar, 
  Clock, 
  Leaf, 
  ShieldCheck, 
  Lightbulb, 
  ArrowUpRight,
  TrendingUp,
  Loader2,
  Image as ImageIcon
} from 'lucide-react';
import { StatusBadge } from '../components/ui/Badge';
import { Card, CardHeader, CardBody } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { format } from 'date-fns';
import { id } from 'date-fns/locale';

export const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [recentDiagnoses, setRecentDiagnoses] = useState<DiagnosisRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchDashboardData = async () => {
      setIsLoading(true);
      setError(null);
      try {
        // Try fetching backend summary
        const summaryData = await dashboardApi.getSummary().catch(() => null);
        if (summaryData) {
          setSummary(summaryData);
          setRecentDiagnoses(summaryData.recent_diagnoses || []);
        } else {
          // Fallback: fetch diagnoses directly if dashboard summary endpoint has issues
          const diagnoses = await diagnosisApi.getHistory();
          setRecentDiagnoses(diagnoses.slice(0, 5));
          setSummary({
            total_scans: diagnoses.length,
            verified_diagnoses: diagnoses.filter((d) => d.verifications && d.verifications.length > 0).length,
            recent_diagnoses: diagnoses.slice(0, 5),
            risk_summary: {
              level: 'moderate',
              trend: 'stable',
              message: 'Kondisi kelembapan berpotensi memicu bercak jamur daun. Lakukan pemantauan berkala.',
            },
          });
        }
      } catch (err: any) {
        console.error('Failed to load dashboard data:', err);
        setError('Sebagian data ringkasan gagal dimuat dari server.');
      } finally {
        setIsLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  const totalScans = summary?.total_scans ?? recentDiagnoses.length;
  const verifiedCount = summary?.verified_diagnoses ?? 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8">
      {/* 1. Top Greeting & Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#14532D] via-[#166534] to-[#15803D] text-white p-6 sm:p-10 shadow-lg shadow-emerald-950/20 border border-emerald-700/50">
        {/* Subtle decorative circles */}
        <div className="absolute -right-16 -top-16 w-64 h-64 rounded-full bg-white/10 blur-3xl pointer-events-none" />
        <div className="absolute right-12 bottom-0 w-48 h-48 rounded-full bg-emerald-400/20 blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-[#DCFCE7] text-xs font-semibold">
              <Leaf className="w-3.5 h-3.5" />
              <span>Sistem Cerdas Kesehatan Tanaman</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              Selamat Datang, {user?.name || 'Petani Cerdas'}!
            </h1>
            <p className="text-sm sm:text-base text-emerald-100/90 leading-relaxed">
              Pantau kesehatan tanaman Anda secara presisi dengan analisis visual AI Google Gemini.
              Deteksi dini penyakit daun untuk perlindungan panen yang maksimal.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <Button
              variant="secondary"
              size="lg"
              leftIcon={<Sparkles className="w-5 h-5 text-[#14532D]" />}
              onClick={() => navigate('/diagnosis')}
              className="bg-white hover:bg-emerald-50 text-[#14532D] font-bold shadow-md hover:scale-[1.02] transition-transform"
            >
              Mulai Diagnosis AI
            </Button>
            <Button
              variant="outline"
              size="lg"
              leftIcon={<HistoryIcon className="w-5 h-5 text-white" />}
              onClick={() => navigate('/history')}
              className="bg-white/10 border-white/20 text-white hover:bg-white/20"
            >
              Lihat Riwayat
            </Button>
          </div>
        </div>
      </div>

      {/* 2. Key Statistics Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
        {/* Total Scans */}
        <Card className="p-4 sm:p-5 border-l-4 border-l-[#14532D] flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#64748B] mb-2">
            <span className="text-xs sm:text-sm font-semibold">Total Diagnosis</span>
            <div className="p-2 rounded-xl bg-emerald-50 text-[#14532D]">
              <Upload className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#1F2937]">
              {isLoading ? <Loader2 className="w-6 h-6 animate-spin text-emerald-600" /> : totalScans}
            </div>
            <p className="text-[11px] sm:text-xs text-[#64748B] mt-1">Pemeriksaan tersimpan</p>
          </div>
        </Card>

        {/* Verified Diagnoses */}
        <Card className="p-4 sm:p-5 border-l-4 border-l-[#16A34A] flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#64748B] mb-2">
            <span className="text-xs sm:text-sm font-semibold">Terverifikasi Petani</span>
            <div className="p-2 rounded-xl bg-emerald-50 text-[#16A34A]">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-extrabold text-[#1F2937]">
              {isLoading ? <Loader2 className="w-6 h-6 animate-spin text-emerald-600" /> : verifiedCount}
            </div>
            <p className="text-[11px] sm:text-xs text-emerald-600 font-medium mt-1">Validasi lapangan</p>
          </div>
        </Card>

        {/* Engine AI Status */}
        <Card className="p-4 sm:p-5 border-l-4 border-l-sky-600 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#64748B] mb-2">
            <span className="text-xs sm:text-sm font-semibold">Status Engine AI</span>
            <div className="p-2 rounded-xl bg-sky-50 text-sky-600">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-lg sm:text-xl font-bold text-[#1F2937] flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              YOLO CV v1
            </div>
            <p className="text-[11px] sm:text-xs text-[#64748B] mt-1">Siap memproses citra daun</p>
          </div>
        </Card>

        {/* Risk Trend */}
        <Card className="p-4 sm:p-5 border-l-4 border-l-amber-500 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[#64748B] mb-2">
            <span className="text-xs sm:text-sm font-semibold">Indikasi Lapangan</span>
            <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="text-base sm:text-lg font-bold text-amber-700 capitalize">
              {summary?.risk_summary?.level === 'high' ? 'Risiko Tinggi' :
               summary?.risk_summary?.level === 'low' ? 'Kondisi Prima' : 'Waspada Sedang'}
            </div>
            <p className="text-[11px] sm:text-xs text-[#64748B] mt-1 truncate">
              {summary?.risk_summary?.trend === 'increasing' ? 'Tren penyakit naik' : 'Kondisi stabil'}
            </p>
          </div>
        </Card>
      </div>

      {/* 3. Main Content Split: Recent Scans & Quick Actions */}
      <div className="grid lg:grid-cols-3 gap-6 sm:gap-8">
        {/* Left Column (2/3): Recent Diagnoses */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader
              title="Riwayat Diagnosis Terbaru"
              subtitle="Pemeriksaan kondisi daun tanaman paling akhir"
              action={
                <Link
                  to="/history"
                  className="text-xs sm:text-sm font-semibold text-[#14532D] hover:text-[#16A34A] flex items-center gap-1"
                >
                  Lihat Semua <ArrowUpRight className="w-4 h-4" />
                </Link>
              }
            />
            <CardBody className="pt-2">
              {isLoading ? (
                <div className="py-12 flex flex-col items-center justify-center gap-3 text-[#64748B]">
                  <Loader2 className="w-8 h-8 text-[#14532D] animate-spin" />
                  <p className="text-xs sm:text-sm">Memuat riwayat terbaru...</p>
                </div>
              ) : recentDiagnoses.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-[#14532D] flex items-center justify-center mx-auto">
                    <Sparkles className="w-7 h-7" />
                  </div>
                  <h4 className="text-base font-bold text-gray-900">Belum Ada Pemeriksaan</h4>
                  <p className="text-xs sm:text-sm text-[#64748B] max-w-sm mx-auto">
                    Mulai ambil foto daun tanaman Anda sekarang untuk mendeteksi potensi penyakit sejak dini.
                  </p>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => navigate('/diagnosis')}
                    leftIcon={<Upload className="w-4 h-4" />}
                  >
                    Foto Daun Sekarang
                  </Button>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {recentDiagnoses.map((item) => {
                    const imageUrl = getStorageUrl(item.image?.path || item.image_path);
                    const formattedDate = item.created_at
                      ? format(new Date(item.created_at), 'dd MMM yyyy, HH:mm', { locale: id })
                      : '-';

                    return (
                      <Link
                        key={item.id}
                        to={`/diagnosis/${item.id}`}
                        className="py-3.5 sm:py-4 flex items-center gap-3 sm:gap-4 hover:bg-slate-50/80 -mx-4 px-4 rounded-xl transition-all group"
                      >
                        {/* Thumbnail */}
                        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-slate-100 overflow-hidden shrink-0 border border-slate-200/80">
                          {imageUrl ? (
                            <img
                              src={imageUrl}
                              alt="Thumbnail Daun"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-400">
                              <ImageIcon className="w-6 h-6" />
                            </div>
                          )}
                        </div>

                        {/* Disease & Details */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <h4 className="font-bold text-sm sm:text-base text-gray-900 truncate group-hover:text-[#14532D] transition-colors">
                              {item.disease_name ||
                                (item.status === 'completed'
                                  ? 'Tanaman Sehat / Tak Terdeteksi'
                                  : 'Sedang Menganalisis...')}
                            </h4>
                            <StatusBadge status={item.status || 'completed'} />
                          </div>

                          {item.latin_name && (
                            <p className="text-xs italic text-[#64748B] truncate mb-1">
                              {item.latin_name}
                            </p>
                          )}

                          <div className="flex items-center gap-3 text-[11px] text-[#64748B]">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-slate-400" />
                              {formattedDate}
                            </span>
                            {item.confidence_score !== undefined && item.confidence_score !== null && (
                              <span className="font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                                {Math.round(
                                  item.confidence_score <= 1
                                    ? item.confidence_score * 100
                                    : item.confidence_score
                                )}
                                % Akurat
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Chevron */}
                        <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-[#14532D] group-hover:translate-x-0.5 transition-all shrink-0" />
                      </Link>
                    );
                  })}
                </div>
              )}
            </CardBody>
          </Card>

          {/* Plant Care Tips Banner */}
          <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 sm:p-6 flex items-start gap-4">
            <div className="p-2.5 rounded-xl bg-amber-100 text-amber-700 shrink-0 mt-0.5">
              <Lightbulb className="w-5 h-5" />
            </div>
            <div className="space-y-1 text-xs sm:text-sm">
              <h4 className="font-bold text-amber-900">Tips Pengambilan Foto Daun yang Akurat</h4>
              <p className="text-amber-800/90 leading-relaxed">
                Pastikan cahaya cukup terang dan tidak berbayang tebal. Fokuskan kamera pada area bercak atau kelainan daun, hindari foto terlalu jauh atau buram agar sistem AI Gemini mengenali pola patogen dengan tepat.
              </p>
            </div>
          </div>
        </div>

        {/* Right Column (1/3): Quick Access & Agriculture Guides */}
        <div className="space-y-6">
          {/* Quick Navigation Cards */}
          <Card>
            <CardHeader title="Fitur Utama" subtitle="Akses cepat modul AgriVision" />
            <CardBody className="pt-0 space-y-2.5">
              <Link
                to="/diagnosis"
                className="flex items-center gap-3.5 p-3 rounded-xl border border-emerald-100 bg-[#F0FDF4] hover:bg-[#DCFCE7]/60 transition-colors group"
              >
                <div className="w-10 h-10 rounded-xl bg-[#14532D] text-white flex items-center justify-center shrink-0 shadow-2xs">
                  <Sparkles className="w-5 h-5 text-[#DCFCE7]" />
                </div>
                <div className="flex-1 min-w-0">
                  <h5 className="text-sm font-bold text-[#14532D]">Mulai Diagnosis AI</h5>
                  <p className="text-xs text-[#64748B] truncate">Unggah foto daun terindikasi</p>
                </div>
                <ChevronRight className="w-4 h-4 text-emerald-600 group-hover:translate-x-0.5 transition-transform" />
              </Link>

              <Link
                to="/history"
                className="flex items-center gap-3.5 p-3 rounded-xl border border-slate-200/80 hover:bg-slate-50 transition-colors group"
              >
                <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                  <HistoryIcon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <h5 className="text-sm font-bold text-gray-900">Riwayat & Ekspor</h5>
                  <p className="text-xs text-[#64748B] truncate">Arsip pemeriksaan & laporan PDF/CSV</p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
              </Link>

              <Link
                to="/encyclopedia"
                className="flex items-center gap-3.5 p-3 rounded-xl border border-slate-200/80 hover:bg-slate-50 transition-colors group"
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <h5 className="text-sm font-bold text-gray-900">Ensiklopedia Penyakit</h5>
                  <p className="text-xs text-[#64748B] truncate">Basis pengetahuan & kuis patologi</p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </CardBody>
          </Card>

          {/* Environmental Field Alert */}
          {summary?.risk_summary && (
            <Card className="border border-amber-200 bg-amber-50/40">
              <CardBody className="p-5">
                <div className="flex items-center gap-2 text-amber-800 font-bold text-sm mb-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Peringatan Kondisi Lapangan</span>
                </div>
                <p className="text-xs text-amber-900/90 leading-relaxed mb-3">
                  {summary.risk_summary.message}
                </p>
                <div className="flex items-center justify-between text-[11px] font-semibold text-amber-700 pt-2 border-t border-amber-200/60">
                  <span>Status: Waspada Kelembapan</span>
                  <Link to="/diagnosis" className="underline hover:text-amber-900">
                    Cek Daun &rarr;
                  </Link>
                </div>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
