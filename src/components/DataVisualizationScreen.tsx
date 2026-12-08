import React, { useRef, useState } from 'react';
import { D3BlockComparison } from './D3BlockComparison';
import { D3DiseaseDonut, DiseaseStat } from './D3DiseaseDonut';
import { D3RealTimeChart } from './D3RealTimeChart';
import { exportToCSV, exportToPDF } from '../utils/exportReport';
import { DiagnosticRecord, SensorTelemetry, UserProfile } from '../types';

interface Props {
  telemetries: SensorTelemetry[];
  diagnostics: DiagnosticRecord[];
  user: UserProfile;
  isStreaming: boolean;
  setIsStreaming: (val: boolean) => void;
  streamSpeed: number;
  setStreamSpeed: (speed: number) => void;
  onUploadData: (newTelemetries: SensorTelemetry[]) => void;
}

export const DataVisualizationScreen: React.FC<Props> = ({
  telemetries,
  diagnostics,
  user,
  isStreaming,
  setIsStreaming,
  streamSpeed,
  setStreamSpeed,
  onUploadData,
}) => {
  const [selectedBlock, setSelectedBlock] = useState<string>('Semua');
  const [activeView, setActiveView] = useState<'grafik' | 'ringkasan' | 'petugas'>('grafik');
  const [activeMetrics, setActiveMetrics] = useState({
    leafMoisture: true,
    lesionRisk: true,
    temp: false,
    light: false,
  });
  const [dragOver, setDragOver] = useState(false);
  const [uploadSuccessMsg, setUploadSuccessMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredData = telemetries.filter((t) =>
    selectedBlock === 'Semua' ? true : t.activeBlock === selectedBlock
  );

  const latest = telemetries[telemetries.length - 1] || {
    leafMoisture: 72,
    lesionRiskScore: 65,
    ambientTemp: 28.5,
    lightIndexLux: 85,
    airHumidity: 75,
  };

  const isHighRisk = latest.lesionRiskScore >= 70 || latest.leafMoisture >= 80;

  const diseaseStats: DiseaseStat[] = [
    { name: 'Bercak Daun Cercospora', count: 28, percentage: 54, color: '#C62828', category: 'Jamur' },
    { name: 'Antraknosa Buah/Daun', count: 12, percentage: 23, color: '#D97706', category: 'Jamur' },
    { name: 'Daun Kuning Keriting', count: 7, percentage: 13, color: '#CA8A04', category: 'Virus' },
    { name: 'Daun Sehat', count: 5, percentage: 10, color: '#15803D', category: 'Sehat' },
  ];

  const blockData = [
    { blockName: 'Blok A', healthScore: 88, infectedPercent: 12, treatedPercent: 90 },
    { blockName: 'Blok B', healthScore: 64, infectedPercent: 36, treatedPercent: 65 },
    { blockName: 'Blok C', healthScore: 78, infectedPercent: 22, treatedPercent: 80 },
    { blockName: 'Blok D', healthScore: 92, infectedPercent: 8, treatedPercent: 95 },
  ];

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) parseDataFile(file);
  };

  const parseDataFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const text = evt.target?.result as string;
        if (file.name.endsWith('.json')) {
          const parsed = JSON.parse(text);
          if (Array.isArray(parsed)) {
            onUploadData(parsed);
            setUploadSuccessMsg(`Berhasil menambahkan ${parsed.length} data kebun.`);
          }
        } else {
          const lines = text.split('\n').filter((l) => l.trim().length > 0);
          const newRows: SensorTelemetry[] = [];
          lines.slice(1).forEach((line, idx) => {
            const cols = line.split(',').map((c) => c.replace(/"/g, '').trim());
            if (cols.length >= 4) {
              newRows.push({
                timestamp: cols[0] || `Data-${idx + 1}`,
                timeVal: Date.now() + idx * 1000,
                leafMoisture: parseFloat(cols[2]) || 72,
                ambientTemp: parseFloat(cols[3]) || 28.0,
                lightIndexLux: parseFloat(cols[4]) || 75,
                airHumidity: parseFloat(cols[5]) || 70,
                lesionRiskScore: parseFloat(cols[6]) || 65,
                activeBlock: cols[1] || 'Blok B',
              });
            }
          });
          if (newRows.length > 0) {
            onUploadData(newRows);
            setUploadSuccessMsg(`Berhasil memuat ${newRows.length} baris data kebun.`);
          } else {
            setUploadSuccessMsg('File belum berisi baris angka yang sesuai.');
          }
        }
        setTimeout(() => setUploadSuccessMsg(null), 3500);
      } catch {
        setUploadSuccessMsg('File tidak dapat dibaca. Gunakan file CSV atau JSON.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="flex flex-col w-full max-w-5xl mx-auto gap-3 pb-6">
      {uploadSuccessMsg && (
        <div
          role="status"
          className="bg-[#123F23] text-white px-3.5 py-2.5 rounded-xl shadow-sm flex items-center justify-between gap-2 text-xs font-semibold"
        >
          <span>{uploadSuccessMsg}</span>
          <button
            type="button"
            onClick={() => setUploadSuccessMsg(null)}
            aria-label="Tutup pemberitahuan"
            className="w-6 h-6 flex items-center justify-center rounded"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}

      {/* 1. Compact Header + Conclusion Strip */}
      <section className="bg-white rounded-2xl p-3.5 sm:p-4 border border-[#DCE2DA] shadow-[0_1px_2px_rgba(20,38,28,0.06)] flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h1 className="text-base sm:text-lg font-bold text-[#14261C]">
            Kondisi Cuaca & Daun Kebun
          </h1>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => exportToPDF(diagnostics, telemetries, user)}
              className="h-8 px-2.5 rounded-xl bg-[#123F23] text-white text-xs font-bold flex items-center gap-1 btn-press"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[15px]">picture_as_pdf</span>
              <span>PDF</span>
            </button>
            <button
              type="button"
              onClick={() => exportToCSV(diagnostics, telemetries, user)}
              className="h-8 px-2.5 rounded-xl bg-[#F6F5F0] border border-[#DCE2DA] text-[#14261C] text-xs font-semibold flex items-center gap-1 btn-press"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-[#123F23]">table_chart</span>
              <span>CSV</span>
            </button>
          </div>
        </div>

        <div
          className={`rounded-xl px-3 py-2 border flex items-center gap-2.5 text-xs sm:text-sm ${
            isHighRisk
              ? 'bg-[#FDEBEC] border-[#F3C2C5] text-[#6E1715]'
              : 'bg-[#EDF5EE] border-[#C8DEC9] text-[#123F23]'
          }`}
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[20px] flex-shrink-0">
            {isHighRisk ? 'warning' : 'check_circle'}
          </span>
          <p className="leading-snug">
            <strong>{isHighRisk ? 'Waspada Jamur:' : 'Kondisi Aman:'}</strong>{' '}
            {isHighRisk
              ? 'Daun cukup basah hari ini. Kurangi siram dari atas daun sore hari & cek Blok B.'
              : 'Kelembapan daun dan suhu terkendali. Aman untuk perawatan rutin.'}
          </p>
        </div>
      </section>

      {/* 2. Four Compact Metric Tiles */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5">
        <div className="bg-white rounded-xl px-3 py-2.5 border border-[#DCE2DA] flex items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-semibold text-[#4A5A4E] block">Basah Daun</span>
            <span className="text-lg sm:text-xl font-bold text-[#14261C] tabular-nums">
              {latest.leafMoisture}%
            </span>
          </div>
          <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-[#123F23]">
            water_drop
          </span>
        </div>

        <div className="bg-white rounded-xl px-3 py-2.5 border border-[#DCE2DA] flex items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-semibold text-[#4A5A4E] block">Bahaya Jamur</span>
            <span className="text-lg sm:text-xl font-bold text-[#8A1F1D] tabular-nums">
              {latest.lesionRiskScore}%
            </span>
          </div>
          <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-[#8A1F1D]">
            coronavirus
          </span>
        </div>

        <div className="bg-white rounded-xl px-3 py-2.5 border border-[#DCE2DA] flex items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-semibold text-[#4A5A4E] block">Suhu Udara</span>
            <span className="text-lg sm:text-xl font-bold text-[#14261C] tabular-nums">
              {latest.ambientTemp.toFixed(1)}°C
            </span>
          </div>
          <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-[#956400]">
            thermostat
          </span>
        </div>

        <div className="bg-white rounded-xl px-3 py-2.5 border border-[#DCE2DA] flex items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-semibold text-[#4A5A4E] block">Sinar Matahari</span>
            <span className="text-lg sm:text-xl font-bold text-[#14261C] tabular-nums">
              {latest.lightIndexLux}
            </span>
          </div>
          <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-[#17537A]">
            wb_sunny
          </span>
        </div>
      </section>

      {/* 3. Tabbed Visualization Deck (Eliminates Long Vertical Scrolling!) */}
      <section className="bg-white rounded-2xl p-3.5 border border-[#DCE2DA] shadow-[0_1px_2px_rgba(20,38,28,0.06)] flex flex-col gap-3">
        {/* View Switcher Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F2F1EC] border border-[#E2E5DF]">
          <button
            type="button"
            onClick={() => setActiveView('grafik')}
            className={`h-9 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 btn-press ${
              activeView === 'grafik' ? 'bg-[#123F23] text-white' : 'text-[#3E5244]'
            }`}
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[16px]">show_chart</span>
            <span className="truncate">Grafik Waktu</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('ringkasan')}
            className={`h-9 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 btn-press ${
              activeView === 'ringkasan' ? 'bg-[#123F23] text-white' : 'text-[#3E5244]'
            }`}
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[16px]">pie_chart</span>
            <span className="truncate">Penyakit & Petak</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('petugas')}
            className={`h-9 px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 btn-press ${
              activeView === 'petugas' ? 'bg-[#123F23] text-white' : 'text-[#3E5244]'
            }`}
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[16px]">table_rows</span>
            <span className="truncate">Tabel Petugas</span>
          </button>
        </div>

        {/* Tab 1: Real-time Line Chart */}
        {activeView === 'grafik' && (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Pilih Petak Kebun"
                  value={selectedBlock}
                  onChange={(e) => setSelectedBlock(e.target.value)}
                  className="h-8 bg-[#F6F5F0] border border-[#DCE2DA] rounded-lg px-2.5 text-xs font-bold text-[#14261C]"
                >
                  <option value="Semua">Semua Petak</option>
                  <option value="Blok A">Blok A</option>
                  <option value="Blok B">Blok B</option>
                  <option value="Blok C">Blok C</option>
                </select>

                <button
                  type="button"
                  onClick={() => setIsStreaming(!isStreaming)}
                  className={`h-8 px-2.5 rounded-lg text-xs font-semibold border flex items-center gap-1 btn-press ${
                    isStreaming
                      ? 'bg-[#F6F5F0] border-[#DCE2DA] text-[#14261C]'
                      : 'bg-[#123F23] border-[#123F23] text-white'
                  }`}
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
                    {isStreaming ? 'pause' : 'play_arrow'}
                  </span>
                  <span>{isStreaming ? 'Jeda' : 'Mulai'}</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {[
                  { key: 'leafMoisture' as const, label: 'Basah', dot: 'bg-[#16a34a]' },
                  { key: 'lesionRisk' as const, label: 'Jamur', dot: 'bg-[#dc2626]' },
                  { key: 'temp' as const, label: 'Suhu', dot: 'bg-[#f59e0b]' },
                  { key: 'light' as const, label: 'Cahaya', dot: 'bg-[#0ea5e9]' },
                ].map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setActiveMetrics((p) => ({ ...p, [m.key]: !p[m.key] }))}
                    aria-pressed={activeMetrics[m.key]}
                    className={`h-7 px-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 btn-press ${
                      activeMetrics[m.key]
                        ? 'bg-[#F6F5F0] border-[#123F23] text-[#14261C]'
                        : 'bg-white border-[#E6EAE4] text-[#7A877D]'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${m.dot}`}></span>
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <D3RealTimeChart data={filteredData} activeMetrics={activeMetrics} />
          </div>
        )}

        {/* Tab 2: Disease Donut & Block Comparison Side by Side */}
        {activeView === 'ringkasan' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <D3DiseaseDonut stats={diseaseStats} />
            <D3BlockComparison data={blockData} />
          </div>
        )}

        {/* Tab 3: Officer Data Upload & Compact Table */}
        {activeView === 'petugas' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 flex-wrap bg-[#F6F5F0] p-2.5 rounded-xl border border-[#E6EAE4]">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[#3E5244]">Kecepatan:</span>
                {[
                  { ms: 1000, label: '1d' },
                  { ms: 2000, label: '2d' },
                  { ms: 5000, label: '5d' },
                ].map((opt) => (
                  <button
                    key={opt.ms}
                    type="button"
                    onClick={() => setStreamSpeed(opt.ms)}
                    className={`h-7 px-2.5 rounded-lg text-xs font-bold border btn-press ${
                      streamSpeed === opt.ms
                        ? 'bg-[#123F23] border-[#123F23] text-white'
                        : 'bg-white border-[#DCE2DA] text-[#3E5244]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  if (e.dataTransfer.files?.[0]) parseDataFile(e.dataTransfer.files[0]);
                }}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  accept=".csv,.json,text/csv"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`h-8 px-3 rounded-lg border text-xs font-bold flex items-center gap-1.5 btn-press ${
                    dragOver
                      ? 'border-[#123F23] bg-[#EDF5EE] text-[#123F23]'
                      : 'border-[#DCE2DA] bg-white text-[#123F23]'
                  }`}
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[16px]">upload_file</span>
                  <span>Unggah CSV / JSON</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#E6EAE4]">
              <table className="w-full text-xs text-[#14261C]">
                <thead className="bg-[#F6F5F0] text-[#3E5244] font-bold border-b border-[#E6EAE4]">
                  <tr>
                    <th className="py-2 px-3 text-left">Jam</th>
                    <th className="py-2 px-3 text-left">Petak</th>
                    <th className="py-2 px-3 text-right">Basah</th>
                    <th className="py-2 px-3 text-right">Jamur</th>
                    <th className="py-2 px-3 text-right">Suhu</th>
                    <th className="py-2 px-3 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EAE4] tabular-nums">
                  {filteredData
                    .slice(-6)
                    .reverse()
                    .map((row, idx) => (
                      <tr key={idx}>
                        <td className="py-2 px-3 font-semibold">{row.timestamp}</td>
                        <td className="py-2 px-3">{row.activeBlock}</td>
                        <td className="py-2 px-3 text-right font-semibold text-[#123F23]">
                          {row.leafMoisture}%
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-bold ${
                            row.lesionRiskScore > 75 ? 'text-[#8A1F1D]' : 'text-[#956400]'
                          }`}
                        >
                          {row.lesionRiskScore}%
                        </td>
                        <td className="py-2 px-3 text-right">{row.ambientTemp.toFixed(1)}°C</td>
                        <td className="py-2 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              row.lesionRiskScore > 75
                                ? 'bg-[#FDEBEC] text-[#8A1F1D]'
                                : 'bg-[#EDF5EE] text-[#123F23]'
                            }`}
                          >
                            {row.lesionRiskScore > 75 ? 'Waspada' : 'Aman'}
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
