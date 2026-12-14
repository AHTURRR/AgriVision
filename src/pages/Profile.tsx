import React, { useEffect, useState } from 'react';
import { Bot, Cpu, LogOut, Plus, Settings, Trash2, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { deviceApi, farmApi } from '../services/api';
import { AgentTone, FarmBlockItem, SensorDeviceItem } from '../types';

interface Props {
  agentTone?: AgentTone;
  setAgentTone?: (tone: AgentTone) => void;
}

export const Profile: React.FC<Props> = ({ agentTone = 'petani', setAgentTone }) => {
  const { user, logout } = useAuth();
  const [tab, setTab] = useState<'akun' | 'kebun' | 'iot' | 'ai'>('akun');
  const [farmName, setFarmName] = useState(user?.farm_name || user?.farmName || '');
  const [farmLocation, setFarmLocation] = useState(user?.location || '');
  const [blocks, setBlocks] = useState<FarmBlockItem[]>([]);
  const [devices, setDevices] = useState<SensorDeviceItem[]>([]);
  const [newBlockName, setNewBlockName] = useState('');
  const [newBlockCrop, setNewBlockCrop] = useState('');
  const [newDeviceName, setNewDeviceName] = useState('');
  const [newDeviceBlockId, setNewDeviceBlockId] = useState('');
  const [issuedToken, setIssuedToken] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadFarmData = async () => {
    try {
      const [farmRes, blockRes, devRes] = await Promise.all([
        farmApi.getFarm().catch(() => []),
        farmApi.getBlocks().catch(() => []),
        deviceApi.list().catch(() => []),
      ]);
      const firstFarm = Array.isArray(farmRes) ? farmRes[0] : farmRes;
      if (firstFarm) {
        setFarmName(firstFarm.name || farmName);
        setFarmLocation(firstFarm.location || farmLocation);
      }
      setBlocks(Array.isArray(blockRes) ? blockRes : []);
      setDevices(Array.isArray(devRes) ? devRes : []);
      if (Array.isArray(blockRes) && blockRes.length > 0 && !newDeviceBlockId) {
        setNewDeviceBlockId(String(blockRes[0].id));
      }
    } catch {
      // Ignore load errors
    }
  };

  useEffect(() => {
    loadFarmData();
  }, []);

  const flash = (msg: string) => {
    setNotice(msg);
    setError(null);
    setTimeout(() => setNotice(null), 4000);
  };

  const handleSaveFarm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await farmApi.updateFarm({ name: farmName, location: farmLocation });
      flash('Profil kebun berhasil diperbarui.');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal menyimpan profil kebun.');
    }
  };

  const handleAddBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBlockName.trim()) return;
    try {
      await farmApi.createBlock({
        name: newBlockName.trim(),
        crop_type: newBlockCrop.trim() || undefined,
      });
      setNewBlockName('');
      setNewBlockCrop('');
      await loadFarmData();
      flash('Blok lahan ditambahkan.');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal menambah blok lahan.');
    }
  };

  const handleDeleteBlock = async (id: number) => {
    try {
      await farmApi.deleteBlock(id);
      await loadFarmData();
      flash('Blok lahan dihapus.');
    } catch {
      setError('Gagal menghapus blok lahan.');
    }
  };

  const handleAddDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    const blockId = Number(newDeviceBlockId || blocks[0]?.id);
    if (!blockId || !newDeviceName.trim()) return;
    try {
      const res = await deviceApi.create(blockId, newDeviceName.trim());
      setIssuedToken(res.device_token);
      setNewDeviceName('');
      await loadFarmData();
      flash('Perangkat IoT terdaftar. Simpan token di tempat aman.');
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Gagal mendaftarkan perangkat.');
    }
  };

  const handleToggleDevice = async (dev: SensorDeviceItem) => {
    try {
      await deviceApi.update(dev.id, { enabled: !dev.enabled });
      await loadFarmData();
    } catch {
      setError('Gagal mengubah status perangkat.');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-4">
      <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#DCFCE7] text-[#14532D] flex items-center justify-center">
            <Settings className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-[#0F172A]">Pengaturan</h1>
            <p className="text-xs sm:text-sm text-[#64748B]">
              Kelola akun, kebun & blok lahan, perangkat IoT, dan preferensi AI Agent.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-xl">
          {(
            [
              { id: 'akun', label: 'Akun' },
              { id: 'kebun', label: 'Kebun' },
              { id: 'iot', label: 'IoT' },
              { id: 'ai', label: 'AI Agent' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`h-8 px-3 rounded-lg text-xs font-bold ${
                tab === t.id ? 'bg-[#14532D] text-white' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {t.label}
            </button>
          ))}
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

      {tab === 'akun' && (
        <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#14532D] text-white flex items-center justify-center">
              <User className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0F172A]">{user?.name}</h2>
              <p className="text-xs text-[#64748B]">
                {user?.email} • {user?.role || 'Petani'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="h-10 px-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-1.5"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar Akun</span>
          </button>
        </div>
      )}

      {tab === 'kebun' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <form
            onSubmit={handleSaveFarm}
            className="bg-white rounded-2xl p-5 border border-[#E2E8F0] flex flex-col gap-3"
          >
            <h2 className="text-sm font-bold text-[#0F172A]">Identitas Kebun</h2>
            <input
              type="text"
              required
              value={farmName}
              onChange={(e) => setFarmName(e.target.value)}
              placeholder="Nama Kebun"
              className="h-9 px-3 rounded-xl bg-slate-50 border border-[#E2E8F0] text-xs"
            />
            <input
              type="text"
              value={farmLocation}
              onChange={(e) => setFarmLocation(e.target.value)}
              placeholder="Lokasi Kebun"
              className="h-9 px-3 rounded-xl bg-slate-50 border border-[#E2E8F0] text-xs"
            />
            <button
              type="submit"
              className="h-9 rounded-xl bg-[#14532D] text-white text-xs font-bold"
            >
              Simpan Kebun
            </button>
          </form>

          <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] flex flex-col gap-3">
            <h2 className="text-sm font-bold text-[#0F172A]">Blok Lahan ({blocks.length})</h2>
            <form onSubmit={handleAddBlock} className="grid grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={newBlockName}
                onChange={(e) => setNewBlockName(e.target.value)}
                placeholder="Nama Blok"
                className="h-9 px-3 rounded-xl bg-slate-50 border border-[#E2E8F0] text-xs"
              />
              <input
                type="text"
                value={newBlockCrop}
                onChange={(e) => setNewBlockCrop(e.target.value)}
                placeholder="Tanaman"
                className="h-9 px-3 rounded-xl bg-slate-50 border border-[#E2E8F0] text-xs"
              />
              <button
                type="submit"
                className="h-9 rounded-xl bg-[#14532D] text-white text-xs font-bold flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah</span>
              </button>
            </form>
            <div className="flex flex-col gap-2 max-h-52 overflow-y-auto">
              {blocks.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50 border border-[#E2E8F0]"
                >
                  <span className="text-xs font-bold text-[#0F172A]">
                    {b.name} {b.crop_type ? `(${b.crop_type})` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteBlock(b.id)}
                    className="text-red-600 hover:text-red-800"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'iot' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <form
            onSubmit={handleAddDevice}
            className="bg-white rounded-2xl p-5 border border-[#E2E8F0] flex flex-col gap-3"
          >
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#14532D]" />
              <h2 className="text-sm font-bold text-[#0F172A]">Daftarkan Perangkat IoT</h2>
            </div>
            <input
              type="text"
              required
              value={newDeviceName}
              onChange={(e) => setNewDeviceName(e.target.value)}
              placeholder="Nama Node Sensor"
              className="h-9 px-3 rounded-xl bg-slate-50 border border-[#E2E8F0] text-xs"
            />
            <select
              value={newDeviceBlockId}
              onChange={(e) => setNewDeviceBlockId(e.target.value)}
              className="h-9 px-3 rounded-xl bg-slate-50 border border-[#E2E8F0] text-xs"
            >
              {blocks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={blocks.length === 0}
              className="h-9 rounded-xl bg-[#14532D] text-white text-xs font-bold disabled:opacity-50"
            >
              Terbitkan Token Perangkat
            </button>
            {issuedToken && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs">
                <strong className="block mb-1">Token Perangkat (Sekali Tampil):</strong>
                <code className="block break-all bg-white p-2 rounded border font-mono text-[11px]">
                  {issuedToken}
                </code>
              </div>
            )}
          </form>

          <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] flex flex-col gap-2.5">
            <h2 className="text-sm font-bold text-[#0F172A]">Perangkat Terdaftar ({devices.length})</h2>
            {devices.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-50 border border-[#E2E8F0]"
              >
                <div>
                  <span className="text-xs font-bold block">{d.name}</span>
                  <span className="text-[11px] text-[#64748B]">Blok: {d.block?.name || '-'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleDevice(d)}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-bold ${
                    d.enabled ? 'bg-[#DCFCE7] text-[#14532D]' : 'bg-red-50 text-red-700'
                  }`}
                >
                  {d.enabled ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'ai' && (
        <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <Bot className="w-5 h-5 text-[#14532D]" />
            <h2 className="text-sm font-bold text-[#0F172A]">Gaya Jawaban Asisten AI (LLM Agent)</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setAgentTone?.('petani')}
              className={`p-3.5 rounded-xl border text-left ${
                agentTone === 'petani'
                  ? 'bg-[#DCFCE7]/60 border-[#14532D]'
                  : 'bg-slate-50 border-[#E2E8F0]'
              }`}
            >
              <span className="text-xs font-bold block text-[#0F172A]">Ramah Petani</span>
              <span className="text-[11px] text-[#64748B]">Bahasa praktis & langkah lapangan.</span>
            </button>
            <button
              type="button"
              onClick={() => setAgentTone?.('agronomis')}
              className={`p-3.5 rounded-xl border text-left ${
                agentTone === 'agronomis'
                  ? 'bg-[#DCFCE7]/60 border-[#14532D]'
                  : 'bg-slate-50 border-[#E2E8F0]'
              }`}
            >
              <span className="text-xs font-bold block text-[#0F172A]">Teknis Agronomis</span>
              <span className="text-[11px] text-[#64748B]">Istilah patogen & metrik riset.</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Profile;
