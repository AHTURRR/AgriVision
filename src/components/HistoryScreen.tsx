import React, { useMemo, useState } from 'react';
import { ActiveTab, DiagnosticRecord, SensorTelemetry, UserProfile } from '../types';
import { diagnosisStatusLabel, isDiagnosisUncertain } from '../utils/diagnosis';
import { exportToCSV, exportToPDF } from '../utils/exportReport';

interface Props {
  diagnostics: DiagnosticRecord[];
  telemetries: SensorTelemetry[];
  user: UserProfile;
  setActiveTab: (tab: ActiveTab) => void;
  onSelectDiagnosis: (record: DiagnosticRecord) => void;
  onDeleteDiagnosis?: (diagnosisId: string) => void;
}

type VerificationFilter = 'semua' | 'cocok' | 'ragu_beda' | 'belum';

export const HistoryScreen: React.FC<Props> = ({
  diagnostics,
  telemetries,
  user,
  setActiveTab,
  onSelectDiagnosis,
  onDeleteDiagnosis,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<VerificationFilter>('semua');
  const [selectedBlock, setSelectedBlock] = useState<string>('Semua');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const availableBlocks = useMemo(() => {
    const blocks = new Set<string>();
    diagnostics.forEach((d) => {
      if (d.block && d.block !== '-') blocks.add(d.block);
    });
    return ['Semua', ...Array.from(blocks)];
  }, [diagnostics]);

  const filteredDiagnostics = useMemo(() => {
    return diagnostics.filter((item) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        item.diseaseName.toLowerCase().includes(q) ||
        item.crop.toLowerCase().includes(q) ||
        item.block.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);

      const matchesBlock = selectedBlock === 'Semua' || item.block === selectedBlock;

      let matchesStatus = true;
      if (statusFilter === 'cocok') {
        matchesStatus = item.isVerified || item.feedback === 'Sesuai';
      } else if (statusFilter === 'ragu_beda') {
        matchesStatus = item.feedback === 'Ragu' || item.feedback === 'Beda';
      } else if (statusFilter === 'belum') {
        matchesStatus = !item.isVerified && !item.feedback;
      }

      return matchesSearch && matchesBlock && matchesStatus;
    });
  }, [diagnostics, searchQuery, selectedBlock, statusFilter]);

  const stats = useMemo(() => {
    const total = diagnostics.length;
    const verified = diagnostics.filter((d) => d.isVerified || d.feedback === 'Sesuai').length;
    const needsReview = total - verified;
    return { total, verified, needsReview };
  }, [diagnostics]);

  const renderStatusBadge = (record: DiagnosticRecord) => {
    if (record.feedback === 'Sesuai' || record.isVerified) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EDF5EE] text-[#123F23] text-[11px] font-bold">
          Cocok
        </span>
      );
    }
    if (record.feedback === 'Ragu') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FBF3DB] text-[#7A4F00] text-[11px] font-bold">
          Ragu
        </span>
      );
    }
    if (record.feedback === 'Beda') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FDEBEC] text-[#8A1F1D] text-[11px] font-bold">
          Beda
        </span>
      );
    }
    if (isDiagnosisUncertain(record.status)) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FBF3DB] text-[#7A4F00] text-[11px] font-bold">
          {diagnosisStatusLabel(record.status)}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECEAE2] text-[#3E5244] text-[11px] font-bold">
        Belum Dicek
      </span>
    );
  };

  return (
    <div className="flex flex-col w-full max-w-4xl mx-auto gap-3 pb-6">
      {/* 1. Compact Header + Inline Summary Pills + Actions */}
      <section className="bg-white rounded-2xl p-3.5 sm:p-4 border border-[#DCE2DA] shadow-[0_1px_2px_rgba(20,38,28,0.06)] flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-base sm:text-lg font-bold text-[#14261C]">
              Catatan Foto Daun
            </h1>
            <div className="flex items-center gap-1.5 text-xs font-semibold tabular-nums">
              <span className="px-2 py-0.5 rounded-lg bg-[#F6F5F0] text-[#14261C]">
                Total {stats.total}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-[#EDF5EE] text-[#123F23]">
                Cocok {stats.verified}
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-[#FBF3DB] text-[#7A4F00]">
                Cek {stats.needsReview}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => exportToPDF(filteredDiagnostics, telemetries, user)}
              className="h-8 px-2.5 rounded-xl bg-[#F6F5F0] border border-[#DCE2DA] text-[#14261C] text-xs font-semibold flex items-center gap-1 btn-press"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-[#8A1F1D]">
                picture_as_pdf
              </span>
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={() => exportToCSV(filteredDiagnostics, telemetries, user)}
              className="h-8 px-2.5 rounded-xl bg-[#F6F5F0] border border-[#DCE2DA] text-[#14261C] text-xs font-semibold flex items-center gap-1 btn-press"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-[#123F23]">
                table_chart
              </span>
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('scan')}
              className="h-8 px-3 rounded-xl bg-[#123F23] text-white text-xs font-bold flex items-center gap-1 btn-press"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
                photo_camera
              </span>
              <span>Foto Baru</span>
            </button>
          </div>
        </div>

        {/* Compact Search + Filter Row */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <span
              aria-hidden="true"
              className="material-symbols-outlined text-[18px] text-[#4A5A4E] absolute left-2.5 top-1/2 -translate-y-1/2"
            >
              search
            </span>
            <input
              type="text"
              aria-label="Cari nama penyakit atau tanaman"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari penyakit, tanaman, atau blok..."
              className="w-full h-9 pl-8 pr-3 rounded-xl bg-[#F6F5F0] border border-[#DCE2DA] text-xs sm:text-sm text-[#14261C]"
            />
          </div>

          <select
            aria-label="Pilih Petak Kebun"
            value={selectedBlock}
            onChange={(e) => setSelectedBlock(e.target.value)}
            className="h-9 px-2.5 rounded-xl bg-[#F6F5F0] border border-[#DCE2DA] text-xs font-bold text-[#14261C]"
          >
            {availableBlocks.map((b) => (
              <option key={b} value={b}>
                {b === 'Semua' ? 'Semua Petak' : b}
              </option>
            ))}
          </select>
        </div>

        {/* Horizontally Scrollable Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap pb-0.5">
          {(
            [
              { id: 'semua', label: 'Semua' },
              { id: 'cocok', label: 'Sudah Cocok' },
              { id: 'ragu_beda', label: 'Ragu / Beda' },
              { id: 'belum', label: 'Belum Dicek' },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setStatusFilter(pill.id)}
              aria-pressed={statusFilter === pill.id}
              className={`h-8 px-3 rounded-lg text-xs font-bold border flex-shrink-0 btn-press ${
                statusFilter === pill.id
                  ? 'bg-[#123F23] border-[#123F23] text-white'
                  : 'bg-[#F6F5F0] border-[#DCE2DA] text-[#3E5244]'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </section>

      {/* 2. Compact Horizontal List Rows (4-5 items fit per screen without scrolling!) */}
      {filteredDiagnostics.length === 0 ? (
        <div className="bg-white rounded-2xl p-6 border border-[#DCE2DA] text-center flex flex-col items-center gap-2">
          <p className="text-sm font-bold text-[#14261C]">Catatan tidak ditemukan</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('semua');
              setSelectedBlock('Semua');
            }}
            className="h-9 px-3.5 rounded-xl bg-[#EDF5EE] text-[#123F23] text-xs font-bold btn-press"
          >
            Tampilkan Semua
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {filteredDiagnostics.map((record) => {
            const isConfirmingDelete = confirmDeleteId === record.id;
            return (
              <article
                key={record.id}
                className="bg-white rounded-2xl p-3 border border-[#DCE2DA] shadow-[0_1px_2px_rgba(20,38,28,0.06)] flex items-center gap-3"
              >
                <img
                  src={record.image}
                  alt={record.diseaseName}
                  width={64}
                  height={64}
                  loading="lazy"
                  className="w-16 h-16 rounded-xl object-cover flex-shrink-0 bg-[#ECEAE2] border border-[#E6EAE4]"
                />

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {renderStatusBadge(record)}
                    <span className="text-[11px] font-semibold text-[#4A5A4E] tabular-nums">
                      {record.accuracyLabel}
                    </span>
                    <span className="text-[11px] text-[#4A5A4E] truncate">• {record.block}</span>
                  </div>

                  <h2 className="text-sm font-bold text-[#14261C] truncate mt-0.5">
                    {record.diseaseName}
                  </h2>
                  <p className="text-xs text-[#4A5A4E] truncate">
                    {record.crop} • {record.dateStr}
                  </p>
                </div>

                <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectDiagnosis(record);
                      setActiveTab('detail');
                    }}
                    className="h-8 px-3 rounded-lg bg-[#123F23] text-white text-xs font-bold flex items-center gap-1 btn-press"
                  >
                    <span>Buka</span>
                  </button>

                  {onDeleteDiagnosis && diagnostics.length > 1 && (
                    <>
                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteDiagnosis(record.id);
                              setConfirmDeleteId(null);
                            }}
                            className="h-7 px-2 rounded-lg bg-[#8A1F1D] text-white text-[11px] font-bold btn-press"
                          >
                            Ya
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-7 px-2 rounded-lg bg-[#F6F5F0] text-[#3E5244] text-[11px] font-semibold btn-press"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(record.id)}
                          aria-label={`Hapus catatan ${record.diseaseName}`}
                          className="h-7 px-2 rounded-lg text-[11px] font-semibold text-[#8A1F1D] [@media(hover:hover)]:bg-[#FDEBEC] btn-press"
                        >
                          Hapus
                        </button>
                      )}
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
