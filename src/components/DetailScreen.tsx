import React, { useEffect, useState } from 'react';
import { exportToCSV, exportToPDF } from '../utils/exportReport';
import { verifyDiagnosis } from '../utils/api';
import { diagnosisStatusLabel, isDiagnosisUncertain } from '../utils/diagnosis';
import { ActiveTab, DiagnosticRecord, SensorTelemetry, UserProfile } from '../types';

const USE_API = !!(import.meta.env.VITE_API_BASE_URL);

interface Props {
  diagnosis: DiagnosticRecord;
  setActiveTab: (tab: ActiveTab) => void;
  telemetries: SensorTelemetry[];
  user: UserProfile;
  onVerify?: (diagnosisId: string, feedback: 'Sesuai' | 'Ragu' | 'Beda') => void;
}

export const DetailScreen: React.FC<Props> = ({
  diagnosis,
  setActiveTab,
  telemetries,
  user,
  onVerify,
}) => {
  const [heatmapVisible, setHeatmapVisible] = useState(true);
  const [activeSection, setActiveSection] = useState<'langkah' | 'gejala'>('langkah');
  const [feedback, setFeedback] = useState<'Sesuai' | 'Ragu' | 'Beda' | null>(
    diagnosis.feedback || null
  );
  const [isSaved, setIsSaved] = useState(false);
  const uncertain = isDiagnosisUncertain(diagnosis.status);
  const hasResult = !uncertain && diagnosis.confidence > 0;

  useEffect(() => {
    setFeedback(diagnosis.feedback || null);
    setIsSaved(false);
  }, [diagnosis.id, diagnosis.feedback]);

  const handleFarmerVote = async (type: 'Sesuai' | 'Ragu' | 'Beda') => {
    setFeedback(type);
    onVerify?.(diagnosis.id, type);

    if (USE_API) {
      const statusMap: Record<'Sesuai' | 'Ragu' | 'Beda', 'confirmed' | 'uncertain' | 'different'> =
        {
          Sesuai: 'confirmed',
          Ragu: 'uncertain',
          Beda: 'different',
        };
      try {
        const token = localStorage.getItem('agrivision_auth_token') || undefined;
        await verifyDiagnosis(diagnosis.id, statusMap[type], { token });
      } catch (err) {
        console.warn('Verification stored locally; backend sync skipped:', err);
      }
    }
  };

  return (
    <div className="flex flex-col w-full max-w-5xl mx-auto gap-3 pb-6">
      {/* Compact Top Toolbar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => setActiveTab('riwayat')}
          className="h-9 px-3 rounded-xl bg-white border border-[#DCE2DA] text-[#14261C] text-xs font-bold flex items-center gap-1.5 btn-press"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
            arrow_back
          </span>
          <span>Catatan</span>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => exportToPDF([diagnosis], telemetries, user)}
            className="h-9 px-2.5 rounded-xl bg-white border border-[#DCE2DA] text-[#14261C] text-xs font-semibold flex items-center gap-1 btn-press"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-[#8A1F1D]">
              picture_as_pdf
            </span>
            <span>PDF</span>
          </button>

          <button
            type="button"
            onClick={() => exportToCSV([diagnosis], telemetries, user)}
            className="h-9 px-2.5 rounded-xl bg-white border border-[#DCE2DA] text-[#14261C] text-xs font-semibold flex items-center gap-1 btn-press"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-[#123F23]">
              table_chart
            </span>
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('scan')}
            className="h-9 px-3 rounded-xl bg-[#123F23] text-white text-xs font-bold flex items-center gap-1 btn-press"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
              photo_camera
            </span>
            <span>Foto Lagi</span>
          </button>
        </div>
      </div>

      {/* 2-Column Compact Split on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        {/* Left Column: Photo + Result Header + Verification */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          {/* Compact Photo + Summary Card */}
          <section className="bg-white rounded-2xl border border-[#DCE2DA] shadow-[0_1px_2px_rgba(20,38,28,0.06)] overflow-hidden">
            <div className="relative w-full h-44 sm:h-48 bg-[#14261C]">
              {diagnosis.image ? <img
                alt={`Foto daun: ${diagnosis.diseaseName}`}
                className="w-full h-full object-cover block"
                src={diagnosis.image}
              /> : <div className="w-full h-full flex items-center justify-center text-white/80 text-sm">Foto tidak tersedia pada halaman ini.</div>}
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/30 pointer-events-none"></div>

              <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 z-10">
                <span className="px-2.5 py-1 rounded-lg bg-black/75 text-white text-[11px] font-semibold">
                  {diagnosis.block}
                </span>
                {diagnosis.heatmapCoords.width !== '0' && <button
                  type="button"
                  onClick={() => setHeatmapVisible(!heatmapVisible)}
                  className="h-8 px-2.5 rounded-lg bg-white text-[#14261C] text-[11px] font-bold flex items-center gap-1 btn-press"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
                    {heatmapVisible ? 'visibility_off' : 'visibility'}
                  </span>
                  <span>{heatmapVisible ? 'Foto Polos' : 'Titik Bercak'}</span>
                </button>}
              </div>

              {heatmapVisible && diagnosis.heatmapCoords.width !== '0' && (
                <div className="absolute inset-0 pointer-events-none">
                  <div
                    className="absolute -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full border-2 border-[#FF8A80] bg-[#E53935]/20 flex items-center justify-center"
                    style={{ top: diagnosis.heatmapCoords.top, left: diagnosis.heatmapCoords.left }}
                  >
                    <span className="px-1.5 py-0.5 rounded bg-white text-[#8A1F1D] text-[10px] font-bold">
                      {diagnosis.heatmapCoords.label}
                    </span>
                  </div>
                </div>
              )}

              <div className="absolute bottom-2.5 left-3 right-3 text-white text-xs font-medium z-10 truncate">
                {diagnosis.crop} â€¢ {diagnosis.dateStr}
              </div>
            </div>

            <div className="p-3.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-[#FBF3DB] text-[#7A4F00] text-[11px] font-bold">
                  {uncertain ? diagnosisStatusLabel(diagnosis.status) : 'Indikasi model'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#F6F5F0] text-[#14261C] text-[11px] font-bold tabular-nums">
                  {diagnosis.accuracyLabel}
                </span>
              </div>

              <div>
                <h1 className="text-lg sm:text-xl font-bold text-[#14261C] leading-tight">
                  {diagnosis.diseaseName}
                </h1>
                {diagnosis.modelVersion && <p className="text-[11px] text-[#4A5A4E] mt-1">Model {diagnosis.modelVersion} Â· {diagnosis.modelProvider || 'lokal'}</p>}
                <p className="text-xs text-[#4A5A4E] mt-0.5">
                  {uncertain ? 'Hasil ini bukan diagnosis pasti. Gunakan sebagai rujukan awal dan cek kondisi nyata di lapangan.' : ` ()`}
                </p>
              </div>
            </div>
          </section>

          {/* Compact Farmer Verification & PPL Actions */}
          <section className="bg-white rounded-2xl p-3.5 border border-[#DCE2DA] shadow-[0_1px_2px_rgba(20,38,28,0.06)] flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs sm:text-sm font-bold text-[#14261C]">
                Cocok dengan kondisi kebun?
              </h2>
              {feedback && (
                <span className="text-[11px] font-bold text-[#123F23]">
                  Tersimpan: {feedback === 'Sesuai' ? 'Cocok' : feedback === 'Ragu' ? 'Ragu' : 'Beda'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleFarmerVote('Sesuai')}
                aria-pressed={feedback === 'Sesuai'}
                className={`h-11 rounded-xl text-xs font-bold border flex items-center justify-center gap-1 btn-press ${
                  feedback === 'Sesuai'
                    ? 'bg-[#123F23] border-[#123F23] text-white'
                    : 'bg-[#F6F5F0] border-[#DCE2DA] text-[#14261C]'
                }`}
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[17px]">thumb_up</span>
                <span>Cocok</span>
              </button>

              <button
                type="button"
                onClick={() => handleFarmerVote('Ragu')}
                aria-pressed={feedback === 'Ragu'}
                className={`h-11 rounded-xl text-xs font-bold border flex items-center justify-center gap-1 btn-press ${
                  feedback === 'Ragu'
                    ? 'bg-[#956400] border-[#956400] text-white'
                    : 'bg-[#F6F5F0] border-[#DCE2DA] text-[#14261C]'
                }`}
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[17px]">help</span>
                <span>Ragu</span>
              </button>

              <button
                type="button"
                onClick={() => handleFarmerVote('Beda')}
                aria-pressed={feedback === 'Beda'}
                className={`h-11 rounded-xl text-xs font-bold border flex items-center justify-center gap-1 btn-press ${
                  feedback === 'Beda'
                    ? 'bg-[#8A1F1D] border-[#8A1F1D] text-white'
                    : 'bg-[#F6F5F0] border-[#DCE2DA] text-[#14261C]'
                }`}
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[17px]">close</span>
                <span>Beda</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <a
                href="tel:08123456789"
                className="h-10 px-3 rounded-xl bg-[#123F23] text-white text-xs font-bold flex items-center justify-center gap-1.5 btn-press"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[17px]">call</span>
                <span>Telepon PPL</span>
              </a>

              <button
                type="button"
                onClick={() => setIsSaved(true)}
                disabled={isSaved}
                className={`h-10 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 btn-press ${
                  isSaved
                    ? 'bg-[#EDF5EE] border-[#C8DEC9] text-[#123F23]'
                    : 'bg-[#F6F5F0] border-[#DCE2DA] text-[#14261C]'
                }`}
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[17px]">
                  {isSaved ? 'check_circle' : 'bookmark_add'}
                </span>
                <span>{isSaved ? 'Tersimpan' : 'Simpan'}</span>
              </button>
            </div>
          </section>
        </div>

        {/* Right Column: Tabbed Steps vs Symptoms (Eliminates Long Vertical Scroll) */}
        <section className="lg:col-span-7 bg-white rounded-2xl p-4 border border-[#DCE2DA] shadow-[0_1px_2px_rgba(20,38,28,0.06)] flex flex-col gap-3">
          {/* Segmented Tab Switcher */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F2F1EC] border border-[#E2E5DF]">
            <button
              type="button"
              onClick={() => setActiveSection('langkah')}
              className={`h-9 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 btn-press ${
                activeSection === 'langkah'
                  ? 'bg-[#123F23] text-white'
                  : 'text-[#3E5244]'
              }`}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[17px]">healing</span>
              <span>Saran Perawatan ({diagnosis.steps.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('gejala')}
              className={`h-9 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 btn-press ${
                activeSection === 'gejala'
                  ? 'bg-[#123F23] text-white'
                  : 'text-[#3E5244]'
              }`}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[17px]">search</span>
              <span>Tanda di Daun ({diagnosis.symptoms.length})</span>
            </button>
          </div>

          {activeSection === 'langkah' ? (
            <div className="flex flex-col gap-2">
              {diagnosis.steps.map((step) => (
                <div
                  key={step.letter}
                  className="rounded-xl p-3 bg-[#EDF5EE]/70 border border-[#C8DEC9] flex items-start gap-2.5"
                >
                  <span className="w-6 h-6 rounded-full bg-[#123F23] text-white flex items-center justify-center flex-shrink-0 font-bold text-xs mt-0.5">
                    {step.letter}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#14261C] leading-snug">{step.title}</p>
                    <p className="text-xs text-[#2C3E32] leading-relaxed mt-0.5">
                      {step.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {diagnosis.symptoms.map((symp) => (
                <div
                  key={symp.number}
                  className="rounded-xl p-3 bg-[#F6F5F0] border border-[#E6EAE4] flex items-start gap-2.5"
                >
                  <span className="w-6 h-6 rounded-lg bg-[#123F23] text-white font-bold text-xs flex items-center justify-center flex-shrink-0 mt-0.5 tabular-nums">
                    {symp.number}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#14261C] leading-snug">{symp.title}</p>
                    <p className="text-xs text-[#3E5244] leading-relaxed mt-0.5">
                      {symp.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="p-2.5 rounded-xl bg-[#FBF3DB] border border-[#E6D095] text-xs text-[#5C3B00] leading-snug">
            <strong>Catatan:</strong> {diagnosis.limitations}
          </div>
          {uncertain && (
            <div className="p-2.5 rounded-xl bg-[#F6F5F0] border border-[#DCE2DA] text-xs text-[#3E5244] leading-snug">
              <strong>Saran:</strong> ambil foto ulang dengan daun jelas (1 daun, terang, fokus pada bercak) atau minta konfirmasi petugas PPL/ahli tanaman.
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

