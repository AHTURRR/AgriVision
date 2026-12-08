import React from 'react';
import { ActiveTab } from '../types';

interface Props {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  inMobileFrame?: boolean;
}

export const BottomNav: React.FC<Props> = ({
  activeTab,
  setActiveTab,
  inMobileFrame = false,
}) => {
  return (
    <nav
      aria-label="Navigasi Bawah"
      className={`${
        inMobileFrame
          ? 'absolute bottom-0 inset-x-0 z-40'
          : 'fixed bottom-0 inset-x-0 z-40 lg:hidden'
      } pb-safe bg-white border-t border-[#DCE2DA] shadow-[0_-2px_10px_rgba(20,38,28,0.06)]`}
    >
      <div className="relative grid grid-cols-5 items-center h-[58px] max-w-lg mx-auto px-1">
        {/* 1. Beranda */}
        <button
          type="button"
          onClick={() => setActiveTab('beranda')}
          aria-current={activeTab === 'beranda' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center h-12 rounded-xl btn-press ${
            activeTab === 'beranda' ? 'text-[#123F23] font-bold' : 'text-[#4A5A4E]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`material-symbols-outlined text-[21px] ${
              activeTab === 'beranda' ? 'material-symbols-filled' : ''
            }`}
          >
            home
          </span>
          <span className="text-[11px] leading-tight">Beranda</span>
        </button>

        {/* 2. Catatan (Riwayat) */}
        <button
          type="button"
          onClick={() => setActiveTab('riwayat')}
          aria-current={activeTab === 'riwayat' || activeTab === 'detail' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center h-12 rounded-xl btn-press ${
            activeTab === 'riwayat' || activeTab === 'detail'
              ? 'text-[#123F23] font-bold'
              : 'text-[#4A5A4E]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`material-symbols-outlined text-[21px] ${
              activeTab === 'riwayat' || activeTab === 'detail' ? 'material-symbols-filled' : ''
            }`}
          >
            fact_check
          </span>
          <span className="text-[11px] leading-tight">Catatan</span>
        </button>

        {/* 3. Foto Daun (Tombol Utama di Tengah) */}
        <div className="relative -top-2.5 flex flex-col items-center justify-center">
          <button
            type="button"
            onClick={() => setActiveTab('scan')}
            aria-current={activeTab === 'scan' ? 'page' : undefined}
            aria-label="Foto Daun Sekarang"
            className={`w-11 h-11 rounded-2xl bg-[#123F23] text-white flex items-center justify-center shadow-[0_3px_10px_rgba(18,63,35,0.28)] btn-press ${
              activeTab === 'scan' ? 'ring-3 ring-[#B9E4C4]' : ''
            }`}
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[23px]">
              photo_camera
            </span>
          </button>
          <span className="text-[11px] text-[#123F23] font-bold mt-0.5 leading-tight">Foto</span>
        </div>

        {/* 4. Kondisi Kebun (Visualisasi) */}
        <button
          type="button"
          onClick={() => setActiveTab('visualisasi')}
          aria-current={activeTab === 'visualisasi' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center h-12 rounded-xl btn-press ${
            activeTab === 'visualisasi' ? 'text-[#123F23] font-bold' : 'text-[#4A5A4E]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`material-symbols-outlined text-[21px] ${
              activeTab === 'visualisasi' ? 'material-symbols-filled' : ''
            }`}
          >
            monitoring
          </span>
          <span className="text-[11px] leading-tight">Kebun</span>
        </button>

        {/* 5. Panduan (Edukasi) */}
        <button
          type="button"
          onClick={() => setActiveTab('edukasi')}
          aria-current={activeTab === 'edukasi' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center h-12 rounded-xl btn-press ${
            activeTab === 'edukasi' ? 'text-[#123F23] font-bold' : 'text-[#4A5A4E]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`material-symbols-outlined text-[21px] ${
              activeTab === 'edukasi' ? 'material-symbols-filled' : ''
            }`}
          >
            menu_book
          </span>
          <span className="text-[11px] leading-tight">Panduan</span>
        </button>
      </div>
    </nav>
  );
};
