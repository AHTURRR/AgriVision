import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import {
  Sprout,
  Cpu,
  BookOpen,
  Settings,
  LogOut,
  Sparkles,
  LayoutDashboard,
  Menu,
  X,
  Bot,
} from 'lucide-react';

interface NavbarProps {
  onOpenAgent?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenAgent }) => {
  const { user, isAuthenticated, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navLinks = [
    { to: '/', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { to: '/field', label: 'Kondisi Lapangan', icon: <Cpu className="w-4 h-4" /> },
    {
      to: '/diagnosis',
      label: 'Analisis AI',
      icon: <Sparkles className="w-4 h-4" />,
      matchPrefixes: ['/diagnosis', '/history'],
    },
    { to: '/encyclopedia', label: 'Edukasi & Jurnal', icon: <BookOpen className="w-4 h-4" /> },
    { to: '/profile', label: 'Pengaturan', icon: <Settings className="w-4 h-4" /> },
  ];

  const isActive = (link: { to: string; matchPrefixes?: string[] }) => {
    if (link.to === '/') return location.pathname === '/';
    if (link.matchPrefixes) {
      return link.matchPrefixes.some((p) => location.pathname.startsWith(p));
    }
    return location.pathname.startsWith(link.to);
  };

  return (
    <header className="bg-white/95 backdrop-blur-md sticky top-0 z-40 border-b border-[#E2E8F0] shadow-2xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2.5 group">
              <div className="w-10 h-10 rounded-xl bg-[#14532D] text-white flex items-center justify-center shadow-sm shadow-emerald-900/30 group-hover:scale-105 transition-transform">
                <Sprout className="w-5 h-5 text-[#DCFCE7]" />
              </div>
              <div>
                <span className="font-extrabold text-xl tracking-tight text-[#14532D] block leading-none">
                  AgriVision
                </span>
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#16A34A] block mt-0.5">
                  Smart IoT & AI Agronomy
                </span>
              </div>
            </Link>

            {isAuthenticated && (
              <nav className="hidden lg:flex items-center gap-1">
                {navLinks.map((link) => {
                  const active = isActive(link);
                  return (
                    <Link
                      key={link.to}
                      to={link.to}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                        active
                          ? 'bg-[#DCFCE7] text-[#14532D]'
                          : 'text-[#64748B] hover:text-[#1F2937] hover:bg-slate-50'
                      }`}
                    >
                      {link.icon}
                      <span>{link.label}</span>
                    </Link>
                  );
                })}
              </nav>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            {isAuthenticated ? (
              <div className="flex items-center gap-2">
                {onOpenAgent && (
                  <button
                    type="button"
                    onClick={onOpenAgent}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#14532D] text-white text-xs font-bold hover:bg-[#166534] transition-colors cursor-pointer"
                  >
                    <Bot className="w-4 h-4" />
                    <span className="hidden sm:inline">Tanya AI</span>
                  </button>
                )}

                <Link
                  to="/profile"
                  className={`hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-full border transition-all ${
                    location.pathname === '/profile'
                      ? 'bg-emerald-50 border-emerald-300 text-[#14532D]'
                      : 'border-[#E2E8F0] hover:bg-slate-50 text-[#1F2937]'
                  }`}
                >
                  <div className="w-6 h-6 rounded-full bg-[#14532D] text-white text-[11px] font-bold flex items-center justify-center">
                    {user?.name?.charAt(0).toUpperCase() || 'P'}
                  </div>
                  <span className="text-xs font-semibold max-w-[100px] truncate">
                    {user?.name || 'Pengguna'}
                  </span>
                </Link>

                <button
                  onClick={handleLogout}
                  className="p-2 text-[#64748B] hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                  title="Keluar Akun"
                >
                  <LogOut className="w-4 h-4" />
                </button>

                <button
                  onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                  className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-xl"
                  aria-label="Menu"
                >
                  {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 sm:gap-3">
                <Link
                  to="/login"
                  className="text-sm font-semibold text-[#14532D] hover:text-[#0f4023] px-3 sm:px-4 py-2 rounded-xl transition-colors"
                >
                  Masuk
                </Link>
                <Link
                  to="/register"
                  className="text-sm font-semibold bg-[#14532D] hover:bg-[#0f4023] text-white px-4 sm:px-5 py-2 rounded-xl shadow-xs transition-all"
                >
                  Daftar
                </Link>
              </div>
            )}
          </div>
        </div>

        {isAuthenticated && mobileMenuOpen && (
          <div className="lg:hidden py-3 border-t border-slate-100 space-y-1">
            {navLinks.map((link) => {
              const active = isActive(link);
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold ${
                    active ? 'bg-[#DCFCE7] text-[#14532D]' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {link.icon}
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </header>
  );
};

export default Navbar;
