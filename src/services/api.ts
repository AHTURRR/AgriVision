import axios from 'axios';
import { DiagnosisRecord, LoginCredentials, RegisterCredentials, User, EducationModule } from '../types';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';
export const STORAGE_BASE = import.meta.env.VITE_STORAGE_URL || 'http://localhost:8000/storage';

export const getStorageUrl = (path?: string | null): string | null => {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('blob:') || path.startsWith('data:')) {
    return path;
  }
  // Strip leading slash if present
  const cleanPath = path.startsWith('/') ? path.substring(1) : path;
  return `${STORAGE_BASE}/${cleanPath}`;
};

const api = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
});

// Request interceptor to add token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor to handle unauthorized gracefully
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // If we get 401 from protected route, clear token if expired
      const currentPath = window.location.pathname;
      if (currentPath !== '/login' && currentPath !== '/register') {
        // do not force redirect during background calls
      }
    }
    return Promise.reject(error);
  }
);

export const authApi = {
  login: async (credentials: LoginCredentials) => {
    const response = await api.post('/auth/login', credentials);
    return {
      user: response.data.data.user as User,
      token: response.data.data.access_token as string,
    };
  },
  register: async (credentials: RegisterCredentials) => {
    const response = await api.post('/auth/register', credentials);
    return {
      user: response.data.data.user as User,
      token: response.data.data.access_token as string,
    };
  },
  logout: async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore network errors on logout
    } finally {
      localStorage.removeItem('auth_token');
    }
  },
  getUser: async () => {
    const response = await api.get('/auth/me');
    return response.data.data as User;
  },
  updateProfile: async (data: Partial<User>) => {
    // Farm & profile updates
    const response = await api.put('/farm', data);
    return response.data.data;
  }
};

export const diagnosisApi = {
  getHistory: async () => {
    const response = await api.get('/diagnoses');
    const items = response.data?.data?.data || response.data?.data || [];
    return items as DiagnosisRecord[];
  },
  getById: async (id: number | string) => {
    const response = await api.get(`/diagnoses/${id}`);
    return response.data.data as DiagnosisRecord;
  },
  getStatus: async (id: number | string) => {
    const response = await api.get(`/diagnoses/${id}/status`);
    return response.data.data as { id: number; status: string };
  },
  upload: async (file: File, farmBlockId?: number | string) => {
    const formData = new FormData();
    formData.append('image', file);
    if (farmBlockId) {
      formData.append('farm_block_id', String(farmBlockId));
    }
    const response = await api.post('/diagnoses', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data.data as DiagnosisRecord;
  },
  verify: async (id: number | string, status: 'confirmed' | 'uncertain' | 'different', note?: string) => {
    const response = await api.post(`/diagnoses/${id}/verify`, { status, note });
    return response.data.data;
  }
};

export interface DashboardSummary {
  total_scans: number;
  verified_diagnoses: number;
  recent_diagnoses: DiagnosisRecord[];
  risk_summary: {
    level: 'low' | 'moderate' | 'high';
    trend: 'increasing' | 'stable' | 'decreasing';
    message: string;
  };
}

export const dashboardApi = {
  getSummary: async (): Promise<DashboardSummary> => {
    const response = await api.get('/dashboard');
    return response.data.data as DashboardSummary;
  }
};

export const educationApi = {
  getModules: async (): Promise<EducationModule[]> => {
    const response = await api.get('/education');
    return response.data.data as EducationModule[];
  },
  getModuleDetail: async (id: number | string): Promise<EducationModule> => {
    const response = await api.get(`/education/${id}`);
    return response.data.data as EducationModule;
  }
};

export const farmApi = {
  getFarm: async () => {
    const response = await api.get('/farm');
    return response.data.data;
  },
  updateFarm: async (data: any) => {
    const response = await api.put('/farm', data);
    return response.data.data;
  },
  getBlocks: async () => {
    const response = await api.get('/farm/blocks');
    return response.data.data;
  }
};

export default api;
