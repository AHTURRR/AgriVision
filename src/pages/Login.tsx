import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { 
  Sprout, 
  Mail, 
  Lock, 
  Eye, 
  EyeOff, 
  ArrowRight, 
  ShieldCheck, 
  CheckCircle2 
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Alert } from '../components/ui/Alert';

export const Login: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const { login, error } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!email || !password) {
      setFormError('Harap isi alamat email dan kata sandi Anda.');
      return;
    }

    setIsSubmitting(true);
    try {
      await login({ email, password });
      navigate('/');
    } catch {
      // Handled by context
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentError = formError || error;

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 sm:p-6 bg-gradient-to-b from-[#F0FDF4] to-white">
      <div className="max-w-md w-full bg-white rounded-3xl shadow-xl shadow-emerald-950/5 border border-[#E2E8F0] overflow-hidden">
        {/* Top Header Banner */}
        <div className="p-8 sm:p-10 pb-6 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-[#14532D] text-white flex items-center justify-center mx-auto shadow-md shadow-emerald-950/20">
            <Sprout className="w-7 h-7 text-[#DCFCE7]" />
          </div>

          <div>
            <h2 className="text-2xl font-extrabold text-gray-900 tracking-tight">
              Masuk ke AgriVision
            </h2>
            <p className="text-xs sm:text-sm text-[#64748B] mt-1">
              Platform deteksi dini patologi tanaman berbasis kecerdasan buatan
            </p>
          </div>
        </div>

        {/* Form Body */}
        <div className="p-8 sm:p-10 pt-0">
          {currentError && (
            <Alert type="error" className="mb-6">
              {currentError}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Alamat Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="petani@agrivision.id"
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-50 border border-[#E2E8F0] rounded-xl focus:outline-none focus:border-[#14532D] focus:bg-white transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi akun"
                  className="w-full pl-10 pr-11 py-2.5 text-sm bg-slate-50 border border-[#E2E8F0] rounded-xl focus:outline-none focus:border-[#14532D] focus:bg-white transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                size="md"
                isLoading={isSubmitting}
                className="w-full font-bold shadow-md shadow-emerald-950/20"
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                Masuk ke Akun
              </Button>
            </div>
          </form>

          <div className="mt-8 pt-6 border-t border-slate-100 text-center">
            <p className="text-xs sm:text-sm text-[#64748B]">
              Belum memiliki akun terdaftar?{' '}
              <Link to="/register" className="font-bold text-[#14532D] hover:underline">
                Daftar sekarang
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
