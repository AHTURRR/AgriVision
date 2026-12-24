import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePwaInstall } from '../utils/pwa';

export const PwaInstallBanner: React.FC = () => {
  const { canInstall, promptInstall } = usePwaInstall();
  const [dismissed, setDismissed] = useState(false);

  if (!canInstall || dismissed) return null;

  return (
    <div className="fixed bottom-36 md:bottom-5 left-4 right-4 md:left-5 md:right-auto md:max-w-sm z-40 rounded-2xl bg-[#14532D] text-white p-3.5 shadow-xl border border-emerald-700/60 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-bold leading-tight">Install Aplikasi AgriVision</p>
        <p className="text-[11px] text-emerald-100/90 mt-0.5 truncate">
          Akses lebih cepat langsung dari layar utama HP Anda.
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => promptInstall()}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white text-[#14532D] text-xs font-bold hover:bg-emerald-50 transition-colors cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Install
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Tutup banner install"
          className="p-1.5 rounded-lg text-emerald-200 hover:text-white hover:bg-emerald-800/60 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
