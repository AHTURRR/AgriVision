import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Camera, History, FileCheck2 } from 'lucide-react';

interface Props {
  latestDiagnosisId?: number | string;
}

export const AiAnalysisSubNav: React.FC<Props> = ({ latestDiagnosisId }) => {
  const location = useLocation();
  const isScan = location.pathname === '/diagnosis';
  const isHistory = location.pathname === '/history';
  const isDetail =
    location.pathname.startsWith('/diagnosis/') && location.pathname !== '/diagnosis';

  const detailTarget = latestDiagnosisId ? `/diagnosis/${latestDiagnosisId}` : '/history';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
      <div className="bg-white rounded-2xl p-1.5 border border-[#E2E8F0] shadow-xs grid grid-cols-3 gap-1.5">
        <Link
          to="/diagnosis"
          className={`h-10 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
            isScan
              ? 'bg-[#14532D] text-white shadow-xs'
              : 'text-[#475569] bg-slate-50 hover:bg-[#DCFCE7]/50 hover:text-[#14532D]'
          }`}
        >
          <Camera className="w-4 h-4" />
          <span>1. Scan Daun</span>
        </Link>

        <Link
          to="/history"
          className={`h-10 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
            isHistory
              ? 'bg-[#14532D] text-white shadow-xs'
              : 'text-[#475569] bg-slate-50 hover:bg-[#DCFCE7]/50 hover:text-[#14532D]'
          }`}
        >
          <History className="w-4 h-4" />
          <span>2. Riwayat Analisis</span>
        </Link>

        <Link
          to={detailTarget}
          className={`h-10 px-3 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
            isDetail
              ? 'bg-[#14532D] text-white shadow-xs'
              : 'text-[#475569] bg-slate-50 hover:bg-[#DCFCE7]/50 hover:text-[#14532D]'
          }`}
        >
          <FileCheck2 className="w-4 h-4" />
          <span>3. Detail Hasil</span>
        </Link>
      </div>
    </div>
  );
};
