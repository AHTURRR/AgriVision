import React from 'react';
import { ActiveTab, DiagnosticRecord, UserProfile } from '../types';
import { isDiagnosisUncertain } from '../utils/diagnosis';

interface Props {
  setActiveTab: (tab: ActiveTab) => void;
  latestDiagnosis: DiagnosticRecord | null;
  summary: { total_scans?: number; verified_diagnoses?: number; telemetry_available?: boolean } | null;
  user: UserProfile;
}

export const HomeScreen: React.FC<Props> = ({ setActiveTab, latestDiagnosis, summary, user }) => {
  const firstName = user.name.split('/')[0].trim() || user.name;
  const isVerified = !!latestDiagnosis && (latestDiagnosis.isVerified || latestDiagnosis.feedback === 'Sesuai');
  const uncertain = !!latestDiagnosis && isDiagnosisUncertain(latestDiagnosis.status);

  return (
    <div className="flex flex-col w-full max-w-5xl mx-auto gap-3 pb-4">
      {/* 1. Compact Single-Row Greeting & Weather Bar */}
      <section className="bg-white rounded-2xl px-4 py-3 border border-[#DCE2DA] shadow-[0_1px_2px_rgba(20,38,28,0.06)] flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#EDF5EE] text-[#123F23] flex items-center justify-center flex-shrink-0">
            <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
              eco
            </span>
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-[#14261C] leading-tight truncate">
              Halo, {firstName}
            </h1>
            <p className="text-xs text-[#4A5A4E] truncate">
              {user.farmName || 'Kebun Tanaman'}
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 bg-[#EDF5EE] border border-[#C8DEC9] px-2.5 py-1.5 rounded-xl flex-shrink-0">
          <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-[#123F23]">
            wb_sunny
          </span>
          <span className="text-xs font-bold text-[#123F23] tabular-nums">
            Data cuaca belum tersedia
          </span>
        </div>
      </section>

      {summary && <section className="grid grid-cols-2 gap-2 text-xs">
        <div className="bg-white rounded-xl border border-[#DCE2DA] p-3"><strong>{summary.total_scans ?? 0}</strong><span className="ml-1 text-[#4A5A4E]">diagnosis tersimpan</span></div>
        <div className="bg-white rounded-xl border border-[#DCE2DA] p-3"><strong>{summary.verified_diagnoses ?? 0}</strong><span className="ml-1 text-[#4A5A4E]">dengan feedback</span></div>
      </section>}

      {/* 2. Main Split Grid: Primary Camera Action + Latest Result */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        {/* Left: Primary Action Card */}
        <section className="lg:col-span-7 bg-white rounded-2xl p-4 border-2 border-[#123F23] shadow-[0_2px_6px_rgba(18,63,35,0.08)] flex flex-col justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#EDF5EE] text-[#123F23] border border-[#C8DEC9] flex items-center justify-center flex-shrink-0">
              <span aria-hidden="true" className="material-symbols-outlined text-[24px]">
                photo_camera
              </span>
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-[#14261C] leading-snug">
                Periksa Daun yang Sakit
              </h2>
              <p className="text-xs sm:text-sm text-[#3E5244] mt-0.5 leading-snug">
                Foto daun yang bercak atau menguning untuk melihat dugaan gejala dan cara merawatnya.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('scan')}
              className="w-full h-12 px-4 rounded-xl bg-[#123F23] text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 [@media(hover:hover)]:hover:bg-[#0D2E19] btn-press shadow-[0_2px_6px_rgba(18,63,35,0.2)]"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[22px]">
                photo_camera
              </span>
              <span>Foto Daun Sekarang</span>
            </button>

            <div className="grid grid-cols-3 gap-1.5 pt-1 text-center">
              <div className="bg-[#F6F5F0] rounded-lg py-1.5 px-2 text-[11px] sm:text-xs font-semibold text-[#2C3E32] truncate">
                1. Foto 1 Daun
              </div>
              <div className="bg-[#F6F5F0] rounded-lg py-1.5 px-2 text-[11px] sm:text-xs font-semibold text-[#2C3E32] truncate">
                2. Lihat Gejala
              </div>
              <div className="bg-[#F6F5F0] rounded-lg py-1.5 px-2 text-[11px] sm:text-xs font-semibold text-[#2C3E32] truncate">
                3. Cek Kebun
              </div>
            </div>
          </div>
        </section>

        {/* Right: Compact Latest Result Card */}
        <section className="lg:col-span-5 bg-white rounded-2xl p-3.5 sm:p-4 border border-[#DCE2DA] shadow-[0_1px_2px_rgba(20,38,28,0.06)] flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#3E5244] uppercase tracking-wide">
              Hasil Foto Terakhir
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('riwayat')}
              className="text-xs font-bold text-[#123F23] [@media(hover:hover)]:underline flex items-center gap-0.5 btn-press"
            >
              <span>Semua Catatan</span>
              <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
                chevron_right
              </span>
            </button>
          </div>

          {latestDiagnosis ? <>
          <div className="flex items-center gap-3">
            {latestDiagnosis.image ? <img
              width={64} height={64} className="w-16 h-16 rounded-xl object-cover flex-shrink-0 bg-[#ECEAE2] border border-[#E6EAE4]"
              alt={latestDiagnosis.diseaseName} src={latestDiagnosis.image}
            /> : <div className="w-16 h-16 rounded-xl flex-shrink-0 bg-[#ECEAE2] border border-[#E6EAE4] flex items-center justify-center text-[#4A5A4E]"><span aria-hidden="true" className="material-symbols-outlined">image</span></div>}
            <div className="min-w-0 flex-1">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  isVerified
                    ? 'bg-[#EDF5EE] text-[#123F23]'
                    : 'bg-[#FBF3DB] text-[#7A4F00]'
                }`}
              >
                {isVerified ? 'Sudah Cocok' : 'Perlu Dicek'} â€¢ {latestDiagnosis.confidence}%
              </span>
              <h3 className="text-sm sm:text-base font-bold text-[#14261C] truncate mt-1">
                {latestDiagnosis.diseaseName}
              </h3>
              <p className="text-xs text-[#4A5A4E] truncate">
                {latestDiagnosis.crop} ({latestDiagnosis.block})
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E6EAE4]">
            <span className="text-xs text-[#3E5244] truncate">
              {latestDiagnosis.treatmentNotes}
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('detail')}
              className="h-9 px-3 rounded-lg bg-[#EDF5EE] border border-[#C8DEC9] text-xs font-bold text-[#123F23] flex items-center gap-1 flex-shrink-0 btn-press"
            >
              <span>Buka</span>
              <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
                arrow_forward
              </span>
            </button>
          </div>
          </> : <p className="py-8 text-sm text-[#4A5A4E]">Belum ada diagnosis dari backend.</p>}
        </section>
      </div>

      {/* 3. Three Side-by-Side Quick Menu Tiles (Fits 1 Row on Mobile & Desktop) */}
      <section className="grid grid-cols-3 gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('visualisasi')}
          className="text-left p-3 sm:p-3.5 bg-white rounded-2xl border border-[#DCE2DA] shadow-[0_1px_2px_rgba(20,38,28,0.06)] [@media(hover:hover)]:hover:border-[#123F23] flex flex-col justify-between gap-1.5 btn-press"
        >
          <div className="w-9 h-9 rounded-xl bg-[#E6F2FA] text-[#17537A] flex items-center justify-center">
            <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
              monitoring
            </span>
          </div>
          <div>
            <span className="text-xs sm:text-sm font-bold text-[#14261C] block leading-tight">
              Kondisi Kebun
            </span>
            <span className="text-[11px] text-[#4A5A4E] hidden sm:block mt-0.5">
              Basah daun, suhu & jamur
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('riwayat')}
          className="text-left p-3 sm:p-3.5 bg-white rounded-2xl border border-[#DCE2DA] shadow-[0_1px_2px_rgba(20,38,28,0.06)] [@media(hover:hover)]:hover:border-[#123F23] flex flex-col justify-between gap-1.5 btn-press"
        >
          <div className="w-9 h-9 rounded-xl bg-[#FBF3DB] text-[#7A4F00] flex items-center justify-center">
            <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
              fact_check
            </span>
          </div>
          <div>
            <span className="text-xs sm:text-sm font-bold text-[#14261C] block leading-tight">
              Catatan Foto
            </span>
            <span className="text-[11px] text-[#4A5A4E] hidden sm:block mt-0.5">
              Arsip semua hasil foto
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('edukasi')}
          className="text-left p-3 sm:p-3.5 bg-white rounded-2xl border border-[#DCE2DA] shadow-[0_1px_2px_rgba(20,38,28,0.06)] [@media(hover:hover)]:hover:border-[#123F23] flex flex-col justify-between gap-1.5 btn-press"
        >
          <div className="w-9 h-9 rounded-xl bg-[#EDF5EE] text-[#123F23] flex items-center justify-center">
            <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
              support_agent
            </span>
          </div>
          <div>
            <span className="text-xs sm:text-sm font-bold text-[#14261C] block leading-tight">
              Panduan & PPL
            </span>
            <span className="text-[11px] text-[#4A5A4E] hidden sm:block mt-0.5">
              Cara rawat & telepon PPL
            </span>
          </div>
        </button>
      </section>
    </div>
  );
};

