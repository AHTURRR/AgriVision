import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { 
  LayoutDashboard, 
  History, 
  Sparkles, 
  BookOpen, 
  User 
} from 'lucide-react';

export const BottomNav: React.FC = () => {
  const location = useLocation();

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-md border-t border-[#E2E8F0] z-40 px-2 py-1.5 shadow-lg shadow-slate-900/5">
      <div className="flex items-center justify-around max-w-md mx-auto relative">
        {/* Beranda */}
        <Link
          to="/"
          className={`flex flex-col items-center py-1 px-2.5 rounded-xl transition-colors ${
            isActive('/') && location.pathname === '/'
              ? 'text-[#14532D] font-bold'
              : 'text-[#64748B] hover:text-[#1F2937]'
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span className="text-[10px] mt-1">Beranda</span>
        </Link>

        {/* Riwayat */}
        <Link
          to="/history"
          className={`flex flex-col items-center py-1 px-2.5 rounded-xl transition-colors ${
            isActive('/history')
              ? 'text-[#14532D] font-bold'
              : 'text-[#64748B] hover:text-[#1F2937]'
          }`}
        >
          <History className="w-5 h-5" />
          <span className="text-[10px] mt-1">Riwayat</span>
        </Link>

        {/* Central Scan/Diagnosis Button */}
        <Link
          to="/diagnosis"
          className="flex flex-col items-center -mt-5 group"
          title="Diagnosis AI Baru"
        >
          <div className="w-12 h-12 rounded-full bg-[#14532D] text-white flex items-center justify-center shadow-lg shadow-emerald-950/30 group-hover:scale-105 active:scale-95 transition-all border-2 border-white">
            <Sparkles className="w-6 h-6 text-[#DCFCE7]" />
          </div>
          <span className="text-[10px] mt-1 font-bold text-[#14532D]">Diagnosis</span>
        </Link>

        {/* Ensiklopedia */}
        <Link
          to="/encyclopedia"
          className={`flex flex-col items-center py-1 px-2.5 rounded-xl transition-colors ${
            isActive('/encyclopedia')
              ? 'text-[#14532D] font-bold'
              : 'text-[#64748B] hover:text-[#1F2937]'
          }`}
        >
          <BookOpen className="w-5 h-5" />
          <span className="text-[10px] mt-1">Edukasi</span>
        </Link>

        {/* Profil */}
        <Link
          to="/profile"
          className={`flex flex-col items-center py-1 px-2.5 rounded-xl transition-colors ${
            isActive('/profile')
              ? 'text-[#14532D] font-bold'
              : 'text-[#64748B] hover:text-[#1F2937]'
          }`}
        >
          <User className="w-5 h-5" />
          <span className="text-[10px] mt-1">Profil</span>
        </Link>
      </div>
    </nav>
  );
};

export default BottomNav;
