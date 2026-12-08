import React from 'react';
import { ASSETS } from '../data/mockData';
import { ActiveTab, UserProfile } from '../types';

interface Props {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  user: UserProfile;
  isMobileFrame: boolean;
  setIsMobileFrame: (val: boolean) => void;
  isStreaming: boolean;
}

const NAV_ITEMS: { id: ActiveTab; label: string; icon: string; matchDetail?: boolean }[] = [
  { id: 'beranda', label: 'Beranda', icon: 'home' },
  { id: 'scan', label: 'Foto Daun', icon: 'photo_camera' },
  { id: 'riwayat', label: 'Catatan Foto', icon: 'fact_check', matchDetail: true },
  { id: 'visualisasi', label: 'Kondisi Kebun', icon: 'monitoring' },
  { id: 'edukasi', label: 'Panduan', icon: 'menu_book' },
];

export const Navbar: React.FC<Props> = ({
  activeTab,
  setActiveTab,
  user,
  isMobileFrame,
  setIsMobileFrame,
}) => {
  const firstName = user.name.split(' ')[0] || 'Petani';

  return (
    <header className="fixed top-0 inset-x-0 z-40 bg-[#FFFFFF]/95 backdrop-blur-md border-b border-[#DCE2DA] shadow-[0_1px_3px_rgba(20,38,28,0.06)]">
      <div className="max-w-5xl mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
        {/* Brand & Plain Subtitle */}
        <button
          type="button"
          onClick={() => setActiveTab('beranda')}
          className="flex items-center gap-2.5 min-w-0 text-left rounded-xl py-1 pr-2 btn-press"
          aria-label="Kembali ke Beranda AgriVision"
        >
          <img
            alt=""
            width={30}
            height={30}
            className="h-7.5 w-7.5 object-contain flex-shrink-0 rounded-lg"
            src={ASSETS.logo}
          />
          <div className="flex flex-col min-w-0">
            <span className="font-bold text-[#123F23] text-base leading-none tracking-[-0.012em] truncate">
              AgriVision
            </span>
            <span className="text-[11px] text-[#4A5A4E] truncate mt-0.5">
              Periksa Daun Kebun
            </span>
          </div>
        </button>

        {/* Desktop Navigation Links */}
        <nav aria-label="Menu Utama" className="hidden lg:flex items-center gap-1 bg-[#F2F1EC] p-1 rounded-xl border border-[#E2E5DF]">
          {NAV_ITEMS.map((item) => {
            const isActive =
              activeTab === item.id || (item.matchDetail && activeTab === 'detail');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`h-9 px-3 rounded-lg text-xs font-semibold btn-press flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-[#123F23] text-white shadow-[0_1px_2px_rgba(18,63,35,0.2)]'
                    : 'text-[#334438] [@media(hover:hover)]:hover:bg-white [@media(hover:hover)]:hover:text-[#123F23]'
                }`}
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Controls: Phone View Toggle & Profile Button */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={() => setIsMobileFrame(!isMobileFrame)}
            aria-label={isMobileFrame ? 'Ubah ke tampilan layar penuh' : 'Ubah ke tampilan layar HP'}
            className="hidden sm:flex items-center gap-1 h-9 px-2.5 rounded-xl border border-[#DCE2DA] text-xs font-semibold text-[#334438] bg-[#F6F5F0] [@media(hover:hover)]:hover:bg-white btn-press"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
              {isMobileFrame ? 'desktop_windows' : 'smartphone'}
            </span>
            <span className="hidden md:inline">
              {isMobileFrame ? 'Layar Penuh' : 'Layar HP'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('akun')}
            aria-current={activeTab === 'akun' ? 'page' : undefined}
            aria-label={`Buka profil ${user.name}`}
            className={`h-9 pl-1 pr-2.5 rounded-xl border flex items-center gap-1.5 btn-press ${
              activeTab === 'akun'
                ? 'bg-[#123F23] border-[#123F23] text-white'
                : 'bg-white border-[#DCE2DA] text-[#14261C] [@media(hover:hover)]:hover:bg-[#F2F1EC]'
            }`}
          >
            <span className="relative w-7 h-7 rounded-lg bg-[#123F23] flex items-center justify-center text-white overflow-hidden flex-shrink-0">
              {user.avatarUrl ? (
                <img src={user.avatarUrl} alt="" width={28} height={28} className="w-full h-full object-cover" />
              ) : (
                <span aria-hidden="true" className="material-symbols-outlined text-[16px]">person</span>
              )}
            </span>
            <span className="text-xs font-semibold max-w-[84px] truncate">
              {firstName}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
