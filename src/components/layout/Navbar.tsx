import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { 
  Sprout, 
  History as HistoryIcon, 
  BookOpen, 
  User as UserIcon, 
  LogOut, 
  Sparkles, 
  LayoutDashboard,
  Menu,
  X
} from 'lucide-react';

export const Navbar: React.FC = () => {
  const { user, isAuthenticated, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navLinks = [
    { to: '/', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { to: '/diagnosis', label: 'Diagnosis AI', icon: <Sparkles className="w-4 h-4" /> },
    { to: '/history', label: 'Riwayat', icon: <HistoryIcon className="w-4 h-4" /> },
    { to: '/encyclopedia', label: 'Ensiklopedia', icon: <BookOpen className="w-4 h-4" /> },
  ];

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  return (
    <header className="bg-white/95 backdrop-blur-md sticky top-0 z-40 border-b border-[#E2E8F0] shadow-2xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo & Brand */}
          <div className="flex items-center gap-8">
            <Link to="/" className="flex items-center gap-2.5 group">
              <div className="w-10 h-10 rounded-xl bg-[#14532D] text-white flex items-center justify-center shadow-sm shadow-emerald-900/30 group-hover:scale-105 transition-transform">
                <Sprout className="w-5 h-5 text-[#DCFCE7]" />
              </div>
              <div>
                <span className="font-extrabold text-xl tracking-tight text-[#14532D] block leading-none">
                  AgriVision
                </span>
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#16A34A] block mt-0.5">
                  AI Plant Health
                </span>
              </div>
            </Link>

            {/* Desktop Navigation Links */}
            {isAuthenticated && (
              <nav className="hidden md:flex items-center gap-1">
                {navLinks.map((link) => {
                  const active = isActive(link.to);
                  return (
                    <Link
                      key={link.to}
                      to={link.to}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold transition-all ${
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

          {/* Right Action / Profile */}
          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <div className="flex items-center gap-3">
                {/* User quick pill */}
                <Link
                  to="/profile"
                  className={`hidden sm:flex items-center gap-2.5 px-3 py-1.5 rounded-full border transition-all ${
                    location.pathname === '/profile'
                      ? 'bg-emerald-50 border-emerald-300 text-[#14532D]'
                      : 'border-[#E2E8F0] hover:bg-slate-50 text-[#1F2937]'
                  }`}
                >
                  <div className="w-7 h-7 rounded-full bg-[#14532D] text-white text-xs font-bold flex items-center justify-center">
                    {user?.name?.charAt(0).toUpperCase() || 'P'}
                  </div>
                  <div className="text-left text-xs pr-1">
                    <span className="font-semibold block leading-tight max-w-[120px] truncate">
                      {user?.name || 'Petani'}
                    </span>
                    <span className="text-[10px] text-[#64748B] block leading-none">
                      {user?.role || 'Pengguna'}
                    </span>
                  </div>
                </Link>

                {/* Logout Button */}
                <button
                  onClick={handleLogout}
                  className="p-2 text-[#64748B] hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                  title="Keluar Akun"
                >
                  <LogOut className="w-5 h-5" />
                </button>

                {/* Mobile Menu Toggle Button */}
                <button
                  onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                  className="md:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-xl"
                  aria-label="Menu"
                >
                  {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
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

        {/* Mobile Dropdown Menu for Navigation */}
        {isAuthenticated && mobileMenuOpen && (
          <div className="md:hidden py-3 border-t border-slate-100 space-y-1 animate-in slide-in-from-top-2">
            {navLinks.map((link) => {
              const active = isActive(link.to);
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold ${
                    active
                      ? 'bg-[#DCFCE7] text-[#14532D]'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {link.icon}
                  <span>{link.label}</span>
                </Link>
              );
            })}
            <Link
              to="/profile"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              <UserIcon className="w-4 h-4" />
              <span>Profil Pengguna & Lahan</span>
            </Link>
          </div>
        )}
      </div>
    </header>
  );
};

export default Navbar;
