import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  Cpu,
  Plus,
  RefreshCw,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { deviceApi, farmApi, telemetryApi } from '../services/api';
import { FarmBlockItem, SensorDeviceItem } from '../types';

interface Props {
  onOpenAgent?: (prompt?: string) => void;
}

interface TelemetryRow {
  id?: number;
  sensor_type: string;
  value: number;
  unit: string;
  timestamp: string;
  source: string;
  block?: { id: number; name: string };
}

export const FieldCondition: React.FC<Props> = ({ onOpenAgent }) => {
  const [telemetries, setTelemetries] = useState<TelemetryRow[]>([]);
  const [devices, setDevices] = useState<SensorDeviceItem[]>([]);
  const [blocks, setBlocks] = useState<FarmBlockItem[]>([]);
  const [selectedBlockId, setSelectedBlockId] = useState<string>('all');
  const [selectedSource, setSelectedSource] = useState<'all' | 'device' | 'import'>('all');
  const [selectedSensor, setSelectedSensor] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Quick device registration
  const [newDeviceName, setNewDeviceName] = useState('');
  const [newDeviceBlockId, setNewDeviceBlockId] = useState('');
  const [issuedToken, setIssuedToken] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [telRows, devRows, blockRows] = await Promise.all([
        telemetryApi.list().catch(() => []),
        deviceApi.list().catch(() => []),
        farmApi.getBlocks().catch(() => []),
      ]);
      const normalizedTel: TelemetryRow[] = (Array.isArray(telRows) ? telRows : []).flatMap(
        (row: any) => {
          if (row.sensor_type && row.value !== null && row.value !== undefined) {
            return [
              {
                id: row.id,
                sensor_type: row.sensor_type,
                value: Number(row.value),
                unit: row.unit || '',
                timestamp: row.timestamp || row.measured_at,
                source: row.source || 'legacy',
                block: row.block || row.farm_block,
              },
            ];
          }
          const legacy = [
            ['leaf_moisture', row.leaf_moisture, '%'],
            ['ambient_temp', row.ambient_temp, '°C'],
            ['light_index_lux', row.light_index_lux, 'lux'],
            ['air_humidity', row.air_humidity, '%'],
            ['lesion_risk_score', row.lesion_risk_score, '%'],
          ] as const;
          return legacy
            .filter(([, v]) => v !== null && v !== undefined)
            .map(([sensor_type, v, unit]) => ({
              id: row.id,
              sensor_type,
              value: Number(v),
              unit,
              timestamp: row.timestamp,
              source: row.source || 'legacy',
              block: row.block,
            }));
        }
      );
      setTelemetries(normalizedTel);
      setDevices(Array.isArray(devRows) ? devRows : []);
      setBlocks(Array.isArray(blockRows) ? blockRows : []);
      if (Array.isArray(blockRows) && blockRows.length > 0 && !newDeviceBlockId) {
        setNewDeviceBlockId(String(blockRows[0].id));
      }
    } catch (err: any) {
      setError(err?.message || 'Gagal memuat data kondisi lapangan IoT.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const filtered = useMemo(() => {
    return telemetries.filter((row) => {
      if (selectedBlockId !== 'all' && String(row.block?.id || '') !== selectedBlockId) {
        return false;
      }
      if (selectedSource !== 'all' && row.source !== selectedSource) {
        return false;
      }
      return true;
    });
  }, [telemetries, selectedBlockId, selectedSource]);

  const sensorTypes = useMemo(() => {
    return [...new Set(filtered.map((r) => r.sensor_type).filter(Boolean))];
  }, [filtered]);

  const activeSensor = sensorTypes.includes(selectedSensor)
    ? selectedSensor
    : sensorTypes[0] || '';

  const latestBySensor = useMemo(() => {
    const map = new Map<string, TelemetryRow>();
    for (const row of filtered) {
      if (!map.has(row.sensor_type)) {
        map.set(row.sensor_type, row);
      }
    }
    return [...map.values()];
  }, [filtered]);

  const chartPoints = useMemo(() => {
    return filtered
      .filter((r) => r.sensor_type === activeSensor && Number.isFinite(r.value))
      .slice(-24);
  }, [filtered, activeSensor]);

  const handleRegisterDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    const blockId = Number(newDeviceBlockId || blocks[0]?.id);
    if (!blockId || !newDeviceName.trim()) {
      setError('Pilih blok lahan dan isi nama perangkat IoT.');
      return;
    }
    try {
      const res = await deviceApi.create(blockId, newDeviceName.trim());
      setIssuedToken(res.device_token);
      setNewDeviceName('');
      setNotice('Perangkat IoT berhasil didaftarkan.');
      await loadAll();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal mendaftarkan perangkat IoT.');
    }
  };

  const handleToggleDevice = async (dev: SensorDeviceItem) => {
    try {
      await deviceApi.update(dev.id, { enabled: !dev.enabled });
      await loadAll();
    } catch {
      setError('Gagal mengubah status perangkat.');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const blockId = Number(newDeviceBlockId || blocks[0]?.id);
    if (!blockId) {
      setError('Buat blok lahan terlebih dahulu di Pengaturan sebelum impor.');
      return;
    }
    try {
      const text = await file.text();
      let readings: { sensor_type: string; value: number; unit: string; measured_at: string }[] = [];
      if (file.name.endsWith('.json')) {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed)) {
          readings = parsed
            .filter((r) => r && r.sensor_type && Number.isFinite(Number(r.value)) && r.measured_at)
            .map((r) => ({
              sensor_type: String(r.sensor_type),
              value: Number(r.value),
              unit: String(r.unit || ''),
              measured_at: new Date(r.measured_at).toISOString(),
            }));
        }
      } else {
        const lines = text.split('\n').filter((l) => l.trim().length > 0);
        lines.slice(1).forEach((line) => {
          const cols = line.split(',').map((c) => c.replace(/"/g, '').trim());
          const ts = new Date(cols[0]);
          if (Number.isFinite(ts.getTime()) && cols[1] && Number.isFinite(Number(cols[2]))) {
            readings.push({
              sensor_type: cols[1],
              value: Number(cols[2]),
              unit: cols[3] || '',
              measured_at: ts.toISOString(),
            });
          }
        });
      }
      if (readings.length === 0) {
        setError('Format file tidak memiliki data sensor yang valid.');
        return;
      }
      await telemetryApi.importReadings(blockId, readings);
      setNotice(`Berhasil mengimpor ${readings.length} titik data sensor.`);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Gagal mengimpor file telemetri.');
    }
  };

  // Build SVG polyline for chartPoints
  const svgPath = useMemo(() => {
    if (chartPoints.length < 2) return '';
    const values = chartPoints.map((p) => p.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    const width = 600;
    const height = 160;
    return chartPoints
      .map((p, i) => {
        const x = (i / (chartPoints.length - 1)) * width;
        const y = height - 16 - ((p.value - min) / range) * (height - 32);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [chartPoints]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-5">
      {/* Header */}
      <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#DCFCE7] text-[#14532D] flex items-center justify-center">
            <Cpu className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-[#0F172A]">
              Pengecekan Kondisi Lapangan (IoT)
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B]">
              Pantau telemetri sensor real-time dari perangkat IoT yang terintegrasi di setiap blok lahan.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onOpenAgent && (
            <button
              type="button"
              onClick={() =>
                onOpenAgent('Evaluasi kondisi sensor IoT lapangan saya dan risiko penyakit tanaman.')
              }
              className="h-9 px-3.5 rounded-xl bg-[#DCFCE7] border border-[#BBF7D0] text-[#14532D] text-xs font-bold flex items-center gap-1.5 hover:bg-[#BBF7D0]/60"
            >
              <Bot className="w-4 h-4" />
              <span>Analisis via AI Agent</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-9 px-3.5 rounded-xl bg-white border border-[#E2E8F0] text-[#0F172A] text-xs font-bold flex items-center gap-1.5 hover:bg-slate-50"
          >
            <Upload className="w-4 h-4" />
            <span>Impor CSV/JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={loadAll}
            className="h-9 px-3.5 rounded-xl bg-[#14532D] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#166534]"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-[#DCFCE7] border border-[#BBF7D0] px-4 py-2.5 text-xs font-bold text-[#14532D]">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-bold text-red-700">
          {error}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={selectedBlockId}
          onChange={(e) => setSelectedBlockId(e.target.value)}
          className="h-9 px-3 rounded-xl bg-white border border-[#E2E8F0] text-xs font-semibold text-[#0F172A]"
        >
          <option value="all">Semua Blok Lahan</option>
          {blocks.map((b) => (
            <option key={b.id} value={String(b.id)}>
              {b.name}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-[#E2E8F0]">
          {(
            [
              { id: 'all', label: 'Semua Sumber' },
              { id: 'device', label: 'Perangkat IoT' },
              { id: 'import', label: 'Impor Manual' },
            ] as const
          ).map((src) => (
            <button
              key={src.id}
              type="button"
              onClick={() => setSelectedSource(src.id)}
              className={`h-7 px-3 rounded-lg text-xs font-bold ${
                selectedSource === src.id
                  ? 'bg-[#14532D] text-white'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {src.label}
            </button>
          ))}
        </div>
      </div>

      {/* Latest Sensor Metrics */}
      {latestBySensor.length > 0 ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {latestBySensor.map((item) => (
            <button
              key={item.sensor_type}
              type="button"
              onClick={() => setSelectedSensor(item.sensor_type)}
              className={`text-left bg-white rounded-2xl p-4 border transition-all ${
                activeSensor === item.sensor_type
                  ? 'border-[#14532D] ring-2 ring-[#14532D]/15'
                  : 'border-[#E2E8F0] hover:border-[#16A34A]'
              }`}
            >
              <div className="flex items-center justify-between text-xs text-[#64748B] font-semibold">
                <span className="truncate">{item.sensor_type}</span>
                <Activity className="w-4 h-4 text-[#16A34A]" />
              </div>
              <div className="text-2xl font-extrabold text-[#0F172A] mt-1 tabular-nums">
                {item.value} <span className="text-sm font-semibold text-[#64748B]">{item.unit}</span>
              </div>
              <div className="text-[11px] text-[#64748B] mt-1 truncate">
                {item.block?.name || 'Blok'} • {item.source === 'device' ? 'IoT Langsung' : item.source}
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-2xl p-6 border border-[#E2E8F0] text-center text-sm text-[#64748B]">
          Belum ada pembacaan telemetri sensor untuk filter ini. Hubungkan perangkat IoT atau impor file CSV/JSON.
        </div>
      )}

      {/* Split: Sensor Trend Chart + Registered IoT Devices */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Chart */}
        <section className="lg:col-span-7 bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A]">
                Grafik Tren Sensor: {activeSensor || '-'}
              </h2>
              <p className="text-xs text-[#64748B]">
                Menampilkan {chartPoints.length} titik pengukuran terbaru
              </p>
            </div>
          </div>

          {chartPoints.length >= 2 ? (
            <div className="w-full overflow-hidden rounded-xl bg-slate-50 border border-[#E2E8F0] p-3">
              <svg viewBox="0 0 600 160" className="w-full h-44">
                <polyline
                  fill="none"
                  stroke="#14532D"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={svgPath}
                />
              </svg>
            </div>
          ) : (
            <div className="h-44 rounded-xl bg-slate-50 border border-[#E2E8F0] flex items-center justify-center text-xs text-[#64748B]">
              Minimal 2 titik pembacaan diperlukan untuk menampilkan grafik tren.
            </div>
          )}
        </section>

        {/* IoT Devices Management */}
        <section className="lg:col-span-5 bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-xs flex flex-col gap-3.5">
          <h2 className="text-sm font-bold text-[#0F172A]">
            Perangkat IoT Terintegrasi ({devices.length})
          </h2>

          <form onSubmit={handleRegisterDevice} className="flex flex-col gap-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={newDeviceName}
                onChange={(e) => setNewDeviceName(e.target.value)}
                placeholder="Nama Node (mis. ESP32-BlokA)"
                className="h-9 px-3 rounded-xl bg-slate-50 border border-[#E2E8F0] text-xs"
              />
              <select
                value={newDeviceBlockId}
                onChange={(e) => setNewDeviceBlockId(e.target.value)}
                className="h-9 px-3 rounded-xl bg-slate-50 border border-[#E2E8F0] text-xs"
              >
                {blocks.length === 0 ? (
                  <option value="">Belum ada blok</option>
                ) : (
                  blocks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))
                )}
              </select>
            </div>
            <button
              type="submit"
              disabled={blocks.length === 0}
              className="h-9 px-3 rounded-xl bg-[#14532D] text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              <span>Daftarkan Perangkat IoT</span>
            </button>
          </form>

          {issuedToken && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
              <strong className="block mb-1">Token Perangkat (Simpan Sekarang):</strong>
              <code className="block break-all bg-white p-2 rounded border border-amber-200 font-mono text-[11px]">
                {issuedToken}
              </code>
            </div>
          )}

          <div className="flex flex-col gap-2 max-h-64 overflow-y-auto">
            {devices.length === 0 ? (
              <p className="text-xs text-[#64748B]">Belum ada perangkat terdaftar.</p>
            ) : (
              devices.map((dev) => (
                <div
                  key={dev.id}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-[#E2E8F0]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {dev.enabled ? (
                        <Wifi className="w-3.5 h-3.5 text-[#16A34A]" />
                      ) : (
                        <WifiOff className="w-3.5 h-3.5 text-red-500" />
                      )}
                      <span className="text-xs font-bold text-[#0F172A] truncate">{dev.name}</span>
                    </div>
                    <span className="text-[11px] text-[#64748B] block mt-0.5">
                      Blok: {dev.block?.name || '-'} •{' '}
                      {dev.last_seen_at
                        ? new Date(dev.last_seen_at).toLocaleString('id-ID')
                        : 'Menunggu data'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleDevice(dev)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-bold ${
                      dev.enabled
                        ? 'bg-[#DCFCE7] text-[#14532D]'
                        : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {dev.enabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

export default FieldCondition;
