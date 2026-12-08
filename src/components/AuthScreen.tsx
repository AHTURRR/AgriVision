import React, { useState } from 'react';
import { UserProfile } from '../types';
import { loginUser, logoutUser, registerUser } from '../utils/api';

const USE_API = !!(import.meta.env.VITE_API_BASE_URL);

interface Props {
  user: UserProfile;
  setUser: React.Dispatch<React.SetStateAction<UserProfile>>;
}

export const AuthScreen: React.FC<Props> = ({ user, setUser }) => {
  const [isConnecting, setIsConnecting] = useState(false);
  const [showToken, setShowToken] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');

  const mapBackendRole = (
    backendRole?: string
  ): 'Petani Lapangan' | 'Agronomis' | 'Petugas PPL' => {
    if (backendRole === 'agronomist') return 'Agronomis';
    if (backendRole === 'field_officer') return 'Petugas PPL';
    return 'Petani Lapangan';
  };

  const handleBackendAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsConnecting(true);
    setAuthError(null);

    try {
      const result =
        authMode === 'login'
          ? await loginUser(email, password)
          : await registerUser({
              name,
              email,
              password,
              password_confirmation: passwordConfirmation,
              role: 'farmer',
            });

      const { user: apiUser, access_token: token } = result.data;
      localStorage.setItem('agrivision_auth_token', token);

      setUser({
        ...user,
        id: String(apiUser.id),
        name: apiUser.name || user.name,
        email: apiUser.email || email,
        role: mapBackendRole(apiUser.role),
        location: apiUser.location || user.location,
        farmName: apiUser.farm_name || user.farmName,
        isAuthenticated: true,
        oauthProvider: 'Sanctum Bearer',
        accessToken: token,
        tokenExpiresAt: Date.now() + 3600 * 1000,
      });

      setStatusMsg('Berhasil masuk ke akun Bapak/Ibu.');
      setTimeout(() => setStatusMsg(null), 3500);
    } catch (err: any) {
      setAuthError(err.message || 'Gagal masuk. Periksa kembali email dan kata sandi.');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleConnectOAuth = (provider: 'Google OAuth2' | 'AgriCloud OAuth2') => {
    setIsConnecting(true);
    setAuthError(null);

    setTimeout(() => {
      setIsConnecting(false);
      setUser({
        ...user,
        isAuthenticated: true,
        oauthProvider: provider,
        accessToken: `ya29.a0ARrdaM-${provider === 'Google OAuth2' ? 'google' : 'agricloud'}-${Math.random().toString(36).substring(2, 10)}`,
        tokenExpiresAt: Date.now() + 3600 * 1000,
        scopes: ['openid', 'agri.diagnosis:read', 'agri.field_data:write'],
      });
      setStatusMsg('Akun berhasil tersambung.');
      setTimeout(() => setStatusMsg(null), 3500);
    }, 600);
  };

  const handleLogout = async () => {
    if (USE_API) {
      try {
        await logoutUser();
      } catch {
        // Proceed with local cleanup
      }
      localStorage.removeItem('agrivision_auth_token');
    }

    setUser({
      ...user,
      isAuthenticated: false,
      accessToken: undefined,
      tokenExpiresAt: undefined,
    });
    setStatusMsg('Bapak/Ibu telah keluar dari akun.');
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const handleRoleSwitch = (role: 'Petani Lapangan' | 'Agronomis' | 'Petugas PPL') => {
    setUser({ ...user, role });
    setStatusMsg(`Peran diubah menjadi ${role}.`);
    setTimeout(() => setStatusMsg(null), 2500);
  };

  return (
    <div className="flex flex-col w-full max-w-4xl mx-auto gap-3 pb-6">
      {statusMsg && (
        <div
          role="status"
          className="bg-[#123F23] text-white px-3.5 py-2.5 rounded-xl shadow-sm flex items-center justify-between gap-2 text-xs font-semibold"
        >
          <span>{statusMsg}</span>
          <button
            type="button"
            onClick={() => setStatusMsg(null)}
            aria-label="Tutup pesan"
            className="w-6 h-6 flex items-center justify-center rounded"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}

      {/* 2-Column Compact Layout (Zero Scroll on Desktop, Minimal on Mobile) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-start">
        {/* Left: Profile & Role */}
        <section className="bg-white rounded-2xl p-4 border border-[#DCE2DA] shadow-[0_1px_2px_rgba(20,38,28,0.06)] flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-base sm:text-lg font-bold text-[#14261C]">
              Profil Petani & Kebun
            </h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                user.isAuthenticated
                  ? 'bg-[#EDF5EE] text-[#123F23]'
                  : 'bg-[#FBF3DB] text-[#7A4F00]'
              }`}
            >
              {user.isAuthenticated ? 'Aktif' : 'Tamu'}
            </span>
          </div>

          <div className="flex items-center gap-3 p-3 rounded-xl bg-[#F6F5F0] border border-[#E6EAE4]">
            <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#123F23] flex items-center justify-center text-white flex-shrink-0">
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.name} width={48} height={48} className="w-full h-full object-cover" />
              ) : (
                <span aria-hidden="true" className="material-symbols-outlined text-[24px]">person</span>
              )}
            </div>

            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[#14261C] truncate">{user.name}</h2>
              <p className="text-xs font-semibold text-[#123F23] truncate">{user.farmName}</p>
              <p className="text-[11px] text-[#4A5A4E] truncate">{user.location}</p>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-[#3E5244]">Peran Pengguna:</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { role: 'Petani Lapangan', label: 'Petani' },
                  { role: 'Petugas PPL', label: 'Penyuluh' },
                  { role: 'Agronomis', label: 'Ahli' },
                ] as const
              ).map((item) => (
                <button
                  key={item.role}
                  type="button"
                  onClick={() => handleRoleSwitch(item.role)}
                  aria-pressed={user.role === item.role}
                  className={`h-9 px-2 rounded-xl text-xs font-bold border btn-press ${
                    user.role === item.role
                      ? 'bg-[#123F23] border-[#123F23] text-white'
                      : 'bg-[#F6F5F0] border-[#DCE2DA] text-[#3E5244]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <p className="text-xs text-[#3E5244] bg-[#EDF5EE] px-3 py-2 rounded-xl border border-[#C8DEC9] leading-snug">
            <strong>Privasi Aman:</strong> Foto daun dan lokasi kebun hanya dipakai untuk pemeriksaan tanaman bersama PPL.
          </p>
        </section>

        {/* Right: Account Connection */}
        <section className="bg-white rounded-2xl p-4 border border-[#DCE2DA] shadow-[0_1px_2px_rgba(20,38,28,0.06)] flex flex-col gap-3">
          <div>
            <h2 className="text-base font-bold text-[#14261C]">
              Penyimpanan Catatan
            </h2>
            <p className="text-xs text-[#4A5A4E] mt-0.5">
              {user.isAuthenticated
                ? `Tersambung ke ${user.email}`
                : 'Masuk agar catatan foto daun tersimpan aman.'}
            </p>
          </div>

          {user.isAuthenticated ? (
            <div className="flex flex-col gap-2.5">
              <div className="p-3 rounded-xl bg-[#EDF5EE] border border-[#C8DEC9] flex items-center gap-2 text-[#123F23] text-xs font-semibold">
                <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                  verified_user
                </span>
                <span>Catatan foto kebun aktif & tersimpan.</span>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="w-full h-10 rounded-xl bg-[#FDEBEC] border border-[#F3C2C5] text-[#8A1F1D] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 btn-press"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[17px]">logout</span>
                <span>Keluar dari Akun</span>
              </button>

              <details className="rounded-xl border border-[#E6EAE4] bg-[#F6F5F0] overflow-hidden group">
                <summary className="h-9 px-3 cursor-pointer list-none flex items-center justify-between text-xs font-semibold text-[#4A5A4E]">
                  <span>Rincian Teknis (Petugas)</span>
                  <span aria-hidden="true" className="material-symbols-outlined text-[16px] group-open:rotate-180">
                    expand_more
                  </span>
                </summary>
                <div className="p-2.5 border-t border-[#E6EAE4] flex flex-col gap-1.5 text-[11px] text-[#3E5244]">
                  <div className="flex items-center justify-between">
                    <span>Metode: <strong>{user.oauthProvider || 'Akun AgriVision'}</strong></span>
                    <button
                      type="button"
                      onClick={() => setShowToken(!showToken)}
                      className="text-[#123F23] font-bold underline"
                    >
                      {showToken ? 'Tutup' : 'Lihat'}
                    </button>
                  </div>
                  <p className="font-mono break-all bg-white p-1.5 rounded border border-[#E6EAE4]">
                    {showToken
                      ? user.accessToken
                      : `${user.accessToken?.substring(0, 14) || 'token'}••••••••`}
                  </p>
                </div>
              </details>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {USE_API && (
                <form
                  onSubmit={handleBackendAuthSubmit}
                  className="flex flex-col gap-2 pb-2.5 border-b border-[#E6EAE4]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#14261C]">
                      {authMode === 'login' ? 'Masuk Email' : 'Daftar Baru'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode(authMode === 'login' ? 'register' : 'login');
                        setAuthError(null);
                      }}
                      className="text-xs font-bold text-[#123F23] underline"
                    >
                      {authMode === 'login' ? 'Daftar Baru' : 'Sudah Punya Akun'}
                    </button>
                  </div>

                  {authMode === 'register' && (
                    <input
                      type="text"
                      required
                      aria-label="Nama lengkap"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Nama Bapak / Ibu"
                      className="w-full h-9 px-3 rounded-xl bg-[#F6F5F0] border border-[#DCE2DA] text-xs"
                    />
                  )}

                  <input
                    type="email"
                    required
                    aria-label="Alamat email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Alamat Email"
                    className="w-full h-9 px-3 rounded-xl bg-[#F6F5F0] border border-[#DCE2DA] text-xs"
                  />

                  <input
                    type="password"
                    required
                    minLength={8}
                    aria-label="Kata sandi"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Kata Sandi (min. 8 karakter)"
                    className="w-full h-9 px-3 rounded-xl bg-[#F6F5F0] border border-[#DCE2DA] text-xs"
                  />

                  {authMode === 'register' && (
                    <input
                      type="password"
                      required
                      minLength={8}
                      aria-label="Ulangi kata sandi"
                      value={passwordConfirmation}
                      onChange={(e) => setPasswordConfirmation(e.target.value)}
                      placeholder="Ulangi Kata Sandi"
                      className="w-full h-9 px-3 rounded-xl bg-[#F6F5F0] border border-[#DCE2DA] text-xs"
                    />
                  )}

                  {authError && (
                    <p role="alert" className="text-xs text-[#8A1F1D] bg-[#FDEBEC] rounded-lg px-2.5 py-1.5">
                      {authError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={isConnecting}
                    className="w-full h-9 rounded-xl bg-[#123F23] text-white text-xs font-bold disabled:opacity-60 btn-press"
                  >
                    {isConnecting ? 'Menyambungkan...' : authMode === 'login' ? 'Masuk' : 'Daftar'}
                  </button>
                </form>
              )}

              <button
                type="button"
                onClick={() => handleConnectOAuth('Google OAuth2')}
                disabled={isConnecting}
                className="w-full h-10 rounded-xl bg-white border border-[#DCE2DA] text-[#14261C] text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50 btn-press"
              >
                <svg aria-hidden="true" className="w-4 h-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z" />
                  <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z" />
                </svg>
                <span>Masuk dengan Google</span>
              </button>

              <button
                type="button"
                onClick={() => handleConnectOAuth('AgriCloud OAuth2')}
                disabled={isConnecting}
                className="w-full h-10 rounded-xl bg-[#123F23] text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 btn-press"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[18px]">agriculture</span>
                <span>Masuk Akun Kelompok Tani</span>
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
