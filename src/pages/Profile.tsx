import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { farmApi } from '../services/api';
import { 
  User as UserIcon, 
  Mail, 
  MapPin, 
  Sprout, 
  Briefcase, 
  ShieldCheck, 
  LogOut, 
  Check, 
  Loader2, 
  Save, 
  AlertCircle 
} from 'lucide-react';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';
import { Modal } from '../components/ui/Modal';

export const Profile: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [role, setRole] = useState(user?.role || 'farmer');
  const [farmName, setFarmName] = useState(user?.farm_name || user?.farmName || '');
  const [location, setLocation] = useState(user?.location || 'Indonesia');

  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSavedSuccess(false);
    setSaveError(null);

    try {
      await farmApi.updateFarm({
        name: farmName,
        location: location,
      });
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 4000);
    } catch (err: any) {
      setSaveError(err.response?.data?.message || 'Gagal menyimpan profil.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight">
          Profil Pengguna & Lahan
        </h1>
        <p className="text-xs sm:text-sm text-[#64748B] mt-1">
          Kelola informasi akun Anda dan preferensi kebun binaan AgriVision
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {/* Left Column: Avatar & Overview */}
        <div className="space-y-6">
          <Card className="text-center p-6 space-y-4 border border-[#E2E8F0]">
            <div className="w-20 h-20 rounded-full bg-[#14532D] text-white text-3xl font-extrabold flex items-center justify-center mx-auto shadow-md shadow-emerald-950/20 border-2 border-[#DCFCE7]">
              {user?.name?.charAt(0).toUpperCase() || 'P'}
            </div>

            <div>
              <h3 className="text-lg font-bold text-gray-900">{user?.name || 'Petani'}</h3>
              <p className="text-xs text-[#64748B]">{user?.email}</p>
            </div>

            <div className="pt-2 flex justify-center">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#DCFCE7] text-[#14532D] text-xs font-bold border border-emerald-200">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Akun Terverifikasi</span>
              </span>
            </div>

            <div className="pt-4 border-t border-slate-100 text-left text-xs space-y-2 text-[#64748B]">
              <div className="flex justify-between">
                <span>Peran:</span>
                <span className="font-semibold text-slate-800 capitalize">
                  {user?.role === 'agronomist'
                    ? 'Agronomis'
                    : user?.role === 'field_officer'
                    ? 'Penyuluh Lapangan'
                    : 'Petani Lapangan'}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Status Sesi:</span>
                <span className="font-semibold text-emerald-700">Aktif (Sanctum)</span>
              </div>
            </div>

            <div className="pt-2">
              <Button
                variant="outline"
                size="sm"
                className="w-full text-rose-600 border-rose-200 hover:bg-rose-50 hover:border-rose-300"
                onClick={() => setLogoutModalOpen(true)}
                leftIcon={<LogOut className="w-4 h-4" />}
              >
                Keluar Akun
              </Button>
            </div>
          </Card>
        </div>

        {/* Right Column: Settings Form */}
        <div className="md:col-span-2 space-y-6">
          <Card>
            <CardHeader
              title="Informasi Profil & Kebun"
              subtitle="Perbarui data personal dan data lokasi lahan pertanian Anda"
            />
            <CardBody className="pt-0">
              {savedSuccess && (
                <Alert type="success" className="mb-4">
                  Perubahan profil dan lahan berhasil disimpan.
                </Alert>
              )}
              {saveError && (
                <Alert type="error" className="mb-4">
                  {saveError}
                </Alert>
              )}

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    Nama Lengkap
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2 text-sm bg-slate-50 border border-[#E2E8F0] rounded-xl focus:outline-none focus:border-[#14532D] focus:bg-white"
                      placeholder="Nama lengkap Anda"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    Alamat Email (Tetap)
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      disabled
                      value={user?.email || ''}
                      className="w-full pl-10 pr-3.5 py-2 text-sm bg-slate-100 border border-slate-200 rounded-xl text-slate-500 cursor-not-allowed"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                      Peran Pengguna
                    </label>
                    <div className="relative">
                      <Briefcase className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <select
                        value={role}
                        onChange={(e) => setRole(e.target.value)}
                        className="w-full pl-10 pr-3.5 py-2 text-sm bg-slate-50 border border-[#E2E8F0] rounded-xl focus:outline-none focus:border-[#14532D] focus:bg-white"
                      >
                        <option value="farmer">Petani Lapangan</option>
                        <option value="agronomist">Agronomis / Peneliti</option>
                        <option value="field_officer">Petugas Penyuluh (PPL)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                      Nama Lahan / Kebun
                    </label>
                    <div className="relative">
                      <Sprout className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={farmName}
                        onChange={(e) => setFarmName(e.target.value)}
                        className="w-full pl-10 pr-3.5 py-2 text-sm bg-slate-50 border border-[#E2E8F0] rounded-xl focus:outline-none focus:border-[#14532D] focus:bg-white"
                        placeholder="Contoh: Lahan Blok A - Padi Ciherang"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    Lokasi Wilayah / Kabupaten
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2 text-sm bg-slate-50 border border-[#E2E8F0] rounded-xl focus:outline-none focus:border-[#14532D] focus:bg-white"
                      placeholder="Contoh: Subang, Jawa Barat"
                    />
                  </div>
                </div>

                <div className="pt-3 flex justify-end">
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    isLoading={isSaving}
                    leftIcon={<Save className="w-4 h-4" />}
                  >
                    Simpan Perubahan
                  </Button>
                </div>
              </form>
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Logout Confirmation Dialog */}
      <Modal
        isOpen={logoutModalOpen}
        onClose={() => setLogoutModalOpen(false)}
        title="Konfirmasi Keluar Akun"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Apakah Anda yakin ingin keluar dari sesi AgriVision? Anda harus memasukkan email dan kata sandi kembali untuk mengakses diagnosis.
          </p>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button variant="outline" size="sm" onClick={() => setLogoutModalOpen(false)}>
              Batal
            </Button>
            <Button variant="danger" size="sm" onClick={handleConfirmLogout}>
              Ya, Keluar
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default Profile;
