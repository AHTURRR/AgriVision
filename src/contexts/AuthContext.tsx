import React, { createContext, useContext, useState, useEffect } from 'react';
import { AuthState, LoginCredentials, RegisterCredentials, User } from '../types';
import { authApi } from '../services/api';

interface AuthContextType extends AuthState {
  login: (credentials: LoginCredentials) => Promise<void>;
  register: (credentials: RegisterCredentials) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AuthState>({
    user: null,
    token: localStorage.getItem('auth_token'),
    isAuthenticated: !!localStorage.getItem('auth_token'),
    isLoading: true,
    error: null,
  });

  const loadUser = async () => {
    if (!state.token) {
      setState(prev => ({ ...prev, isLoading: false }));
      return;
    }
    
    try {
      const user = await authApi.getUser();
      setState(prev => ({ ...prev, user, isAuthenticated: true, isLoading: false, error: null }));
    } catch (error) {
      localStorage.removeItem('auth_token');
      setState({ user: null, token: null, isAuthenticated: false, isLoading: false, error: null });
    }
  };

  useEffect(() => {
    loadUser();
  }, []);

  const parseErrorMessage = (error: any, defaultMsg: string) => {
    if (error.response?.data?.message) {
      return error.response.data.message;
    }
    if (error.response?.data?.errors) {
      const errs = Object.values(error.response.data.errors).flat();
      return errs.join(' ');
    }
    return defaultMsg;
  };

  const login = async (credentials: LoginCredentials) => {
    setState(prev => ({ ...prev, isLoading: true, error: null }));
    try {
      const { user, token } = await authApi.login(credentials);
      localStorage.setItem('auth_token', token);
      setState({ user, token, isAuthenticated: true, isLoading: false, error: null });
    } catch (error: any) {
      const msg = parseErrorMessage(error, 'Login gagal. Periksa kembali email dan kata sandi Anda.');
      setState(prev => ({ 
        ...prev, 
        isLoading: false, 
        error: msg 
      }));
      throw error;
    }
  };

  const register = async (credentials: RegisterCredentials) => {
    setState(prev => ({ ...prev, isLoading: true, error: null }));
    try {
      const { user, token } = await authApi.register(credentials);
      localStorage.setItem('auth_token', token);
      setState({ user, token, isAuthenticated: true, isLoading: false, error: null });
    } catch (error: any) {
      const msg = parseErrorMessage(error, 'Pendaftaran gagal. Pastikan data yang dimasukkan benar.');
      setState(prev => ({ 
        ...prev, 
        isLoading: false, 
        error: msg 
      }));
      throw error;
    }
  };

  const logout = async () => {
    setState(prev => ({ ...prev, isLoading: true }));
    try {
      await authApi.logout();
    } catch (error) {
      console.error('Logout error', error);
    } finally {
      localStorage.removeItem('auth_token');
      setState({ user: null, token: null, isAuthenticated: false, isLoading: false, error: null });
    }
  };

  return (
    <AuthContext.Provider value={{ ...state, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
