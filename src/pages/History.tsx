import React, { useEffect, useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { diagnosisApi, getStorageUrl } from '../services/api';
import { DiagnosisRecord } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { exportDiagnosesToCSV, exportDiagnosesToPDF } from '../utils/exportReport';
import { 
  Search, 
  Calendar, 
  Clock, 
  ChevronRight, 
  Sparkles, 
  Image as ImageIcon, 
  Loader2, 
  Download, 
  Filter, 
  RefreshCw, 
  FileSpreadsheet, 
  FileText,
  AlertCircle
} from 'lucide-react';
import { StatusBadge } from '../components/ui/Badge';
import { Card, CardBody } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { format } from 'date-fns';
import { id } from 'date-fns/locale';

export const History: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [diagnoses, setDiagnoses] = useState<DiagnosisRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'processing' | 'failed'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest'>('newest');

  const fetchHistory = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await diagnosisApi.getHistory();
      setDiagnoses(data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Gagal memuat riwayat diagnosis dari server.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  // Filter & Search Logic
  const filteredDiagnoses = useMemo(() => {
    return diagnoses
      .filter((item) => {
        // Status filter
        if (statusFilter === 'completed' && item.status !== 'completed') return false;
        if (statusFilter === 'processing' && item.status !== 'pending' && item.status !== 'processing') return false;
        if (statusFilter === 'failed' && item.status !== 'failed') return false;

        // Search query
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchDisease = item.disease_name?.toLowerCase().includes(q);
          const matchLatin = item.latin_name?.toLowerCase().includes(q);
          const matchCategory = item.category?.toLowerCase().includes(q);
          const matchNotes = item.treatment_notes?.toLowerCase().includes(q);
          return matchDisease || matchLatin || matchCategory || matchNotes;
        }

        return true;
      })
      .sort((a, b) => {
        const timeA = new Date(a.created_at || 0).getTime();
        const timeB = new Date(b.created_at || 0).getTime();
        return sortBy === 'newest' ? timeB - timeA : timeA - timeB;
      });
  }, [diagnoses, searchQuery, statusFilter, sortBy]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">
            Riwayat Diagnosis Daun
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-1">
            Arsip seluruh pemeriksaan kesehatan tanaman dan catatan rekomendasi AI
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Export CSV */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportDiagnosesToCSV(filteredDiagnoses, user)}
            disabled={filteredDiagnoses.length === 0}
            leftIcon={<FileSpreadsheet className="w-4 h-4 text-emerald-700" />}
            title="Ekspor ke CSV / Excel"
          >
            <span className="hidden sm:inline">Ekspor</span> CSV
          </Button>

          {/* Export PDF */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportDiagnosesToPDF(filteredDiagnoses, user)}
            disabled={filteredDiagnoses.length === 0}
            leftIcon={<FileText className="w-4 h-4 text-rose-600" />}
            title="Cetak Laporan PDF"
          >
            <span className="hidden sm:inline">Cetak</span> PDF
          </Button>

          {/* New Scan CTA */}
          <Button
            variant="primary"
            size="sm"
            onClick={() => navigate('/diagnosis')}
            leftIcon={<Sparkles className="w-4 h-4 text-[#DCFCE7]" />}
          >
            Diagnosis Baru
          </Button>
        </div>
      </div>

      {/* Filter and Search Toolbar */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col md:flex-row gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari nama penyakit, gejala, atau nama latin..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-[#E2E8F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-[#14532D] transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 font-semibold"
              >
                Hapus
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
            {/* Status Select */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="text-xs sm:text-sm py-2 px-3 bg-white border border-[#E2E8F0] rounded-xl text-slate-700 focus:outline-none focus:border-[#14532D]"
            >
              <option value="all">Semua Status</option>
              <option value="completed">Selesai (Completed)</option>
              <option value="processing">Sedang Diproses</option>
              <option value="failed">Gagal (Failed)</option>
            </select>

            {/* Sort Select */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="text-xs sm:text-sm py-2 px-3 bg-white border border-[#E2E8F0] rounded-xl text-slate-700 focus:outline-none focus:border-[#14532D]"
            >
              <option value="newest">Waktu: Terbaru</option>
              <option value="oldest">Waktu: Terlama</option>
            </select>

            {/* Refresh */}
            <Button
              variant="outline"
              size="sm"
              onClick={fetchHistory}
              isLoading={isLoading}
              title="Perbarui Data"
            >
              <RefreshCw className="w-4 h-4 text-slate-500" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Main List Area */}
      {isLoading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3 text-[#64748B]">
          <Loader2 className="w-10 h-10 text-[#14532D] animate-spin" />
          <p className="text-sm font-medium">Memuat arsip riwayat diagnosis...</p>
        </div>
      ) : error ? (
        <Card className="p-8 text-center border-rose-200 bg-rose-50/50">
          <AlertCircle className="w-10 h-10 text-rose-600 mx-auto mb-2" />
          <h3 className="text-base font-bold text-rose-900 mb-1">Gagal Memuat Riwayat</h3>
          <p className="text-xs sm:text-sm text-rose-700 mb-4">{error}</p>
          <Button variant="primary" size="sm" onClick={fetchHistory}>
            Coba Lagi
          </Button>
        </Card>
      ) : filteredDiagnoses.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="w-8 h-8 text-[#14532D]" />}
          title={searchQuery || statusFilter !== 'all' ? 'Tidak Ada Hasil yang Cocok' : 'Belum Ada Riwayat'}
          description={
            searchQuery || statusFilter !== 'all'
              ? 'Coba ganti kata kunci pencarian atau sesuaikan filter status di atas.'
              : 'Anda belum memiliki riwayat diagnosis tanaman. Mulai unggah foto daun pertama Anda sekarang.'
          }
          actionText={searchQuery || statusFilter !== 'all' ? 'Reset Filter' : 'Mulai Diagnosis AI'}
          onAction={
            searchQuery || statusFilter !== 'all'
              ? () => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }
              : () => navigate('/diagnosis')
          }
        />
      ) : (
        <div className="space-y-3.5">
          <div className="text-xs text-[#64748B] px-1 font-semibold flex items-center justify-between">
            <span>Menampilkan {filteredDiagnoses.length} pemeriksaan</span>
            <span>Urutan: {sortBy === 'newest' ? 'Paling Baru' : 'Paling Lama'}</span>
          </div>

          <div className="grid gap-3.5">
            {filteredDiagnoses.map((item) => {
              const imageUrl = getStorageUrl(item.image?.path || item.image_path);
              const formattedDate = item.created_at
                ? format(new Date(item.created_at), 'dd MMMM yyyy', { locale: id })
                : '-';
              const formattedTime = item.created_at
                ? format(new Date(item.created_at), 'HH:mm', { locale: id })
                : '';

              return (
                <Link
                  key={item.id}
                  to={`/diagnosis/${item.id}`}
                  className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4 hover:shadow-md hover:border-emerald-300 transition-all duration-200 group"
                >
                  {/* Image Thumbnail */}
                  <div className="w-full sm:w-24 h-44 sm:h-24 rounded-xl bg-slate-100 overflow-hidden shrink-0 border border-slate-200/80">
                    {imageUrl ? (
                      <img
                        src={imageUrl}
                        alt="Foto Daun"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <ImageIcon className="w-8 h-8" />
                      </div>
                    )}
                  </div>

                  {/* Body Content */}
                  <div className="flex-1 min-w-0 w-full">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <h3 className="text-base sm:text-lg font-bold text-gray-900 group-hover:text-[#14532D] transition-colors truncate">
                          {item.disease_name ||
                            (item.status === 'completed'
                              ? 'Tanaman Sehat / Tak Terdeteksi Penyakit'
                              : 'Sedang Dianalisis AI...')}
                        </h3>
                      </div>
                      <StatusBadge status={item.status || 'completed'} />
                    </div>

                    {item.latin_name && (
                      <p className="text-xs italic text-[#64748B] mb-2 truncate">
                        {item.latin_name}
                      </p>
                    )}

                    <p className="text-xs sm:text-sm text-slate-600 line-clamp-2 mb-3">
                      {item.treatment_notes ||
                        (item.status === 'pending' || item.status === 'processing'
                          ? 'Sedang diproses secara asinkron oleh background worker Gemini...'
                          : 'Klik untuk melihat rincian gejala dan langkah rekomendasi penanganan.')}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-[11px] sm:text-xs text-[#64748B]">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        {formattedDate}
                      </span>
                      {formattedTime && (
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          {formattedTime} WIB
                        </span>
                      )}
                      {item.confidence_score !== undefined && item.confidence_score !== null && (
                        <span className="font-semibold text-[#14532D] bg-[#DCFCE7] px-2 py-0.5 rounded-full ml-auto sm:ml-0">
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

                  {/* Chevron Right */}
                  <div className="hidden sm:flex items-center justify-center shrink-0 pl-2">
                    <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-[#14532D] group-hover:translate-x-1 transition-all" />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default History;
