import axios from 'axios';
import { Capacitor } from '@capacitor/core';
import { DiagnosisRecord, LoginCredentials, RegisterCredentials, User, EducationModule } from '../types';

function resolveDefaultHost(): string {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    // 10.0.2.2 routes to host localhost from Android Emulator
    return 'http://10.0.2.2:8000';
  }
  return 'http://localhost:8000';
}

const CUSTOM_API_BASE = typeof window !== 'undefined' ? localStorage.getItem('agrivision_api_url') : null;
const DEFAULT_HOST = resolveDefaultHost();
const API_BASE =
  CUSTOM_API_BASE ||
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  `${DEFAULT_HOST}/api/v1`;

export const STORAGE_BASE =
  import.meta.env.VITE_STORAGE_URL ||
  API_BASE.replace(/\/api\/v1\/?$/, '/storage');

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
  upload: async (file: File, farmBlockId?: number | string, cropId?: number | string) => {
    const formData = new FormData();
    formData.append('image', file);
    if (farmBlockId) {
      formData.append('farm_block_id', String(farmBlockId));
    }
    if (cropId) {
      formData.append('crop_id', String(cropId));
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
  },
  predictLive: async (blob: Blob, cropId?: number | string, cropName?: string) => {
    const formData = new FormData();
    formData.append('image', blob, 'live_frame.jpg');
    if (cropId) {
      formData.append('crop_id', String(cropId));
    }
    if (cropName) {
      formData.append('crop_name', cropName);
    }
    const response = await api.post('/diagnoses/live', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 15000,
    });
    return response.data.data as {
      status: 'detected' | 'low_confidence' | 'no_detection' | 'not_rice_leaf' | 'poor_quality' | 'unsupported_crop';
      is_rice_leaf: boolean;
      class_name?: string;
      disease_name?: string | null;
      latin_name?: string | null;
      confidence_score: number;
      message: string;
      gate_reason?: string;
      detections: Array<{
        class_name: string;
        disease_name: string;
        confidence: number;
        top: string;
        left: string;
        width: string;
        height: string;
        label: string;
      }>;
      latency_ms: number;
    };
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

export const cropApi = {
  getAll: async (): Promise<Array<{ id: number; name: string; latin_name?: string; type?: string }>> => {
    const response = await api.get('/crops');
    return response.data.data || [];
  }
};

export const farmApi = {
  getFarm: async () => {
    const response = await api.get('/farm');
    return response.data.data;
  },
  updateFarm: async (data: { name: string; location?: string }) => {
    const response = await api.put('/farm', data);
    return response.data.data;
  },
  getBlocks: async () => {
    const response = await api.get('/farm/blocks');
    return response.data.data;
  },
  createBlock: async (data: { name: string; crop_type?: string; area_hectares?: number }) => {
    const response = await api.post('/farm/blocks', data);
    return response.data.data;
  },
  deleteBlock: async (blockId: number) => {
    const response = await api.delete(`/farm/blocks/${blockId}`);
    return response.data;
  },
};

export const telemetryApi = {
  list: async (blockId?: number | string) => {
    const qs = blockId ? `?block_id=${encodeURIComponent(blockId)}` : '';
    const response = await api.get(`/telemetry${qs}`);
    return response.data.data?.data || response.data.data || [];
  },
  importReadings: async (
    blockId: number | string,
    readings: { sensor_type: string; value: number; unit: string; measured_at: string }[]
  ) => {
    const response = await api.post('/telemetry/import', { block_id: blockId, readings });
    return response.data;
  },
};

export const deviceApi = {
  list: async () => {
    const response = await api.get('/devices');
    return response.data.data || [];
  },
  create: async (farmBlockId: number, name: string) => {
    const response = await api.post('/devices', { farm_block_id: farmBlockId, name });
    return response.data as { success: boolean; data: any; device_token: string; message?: string };
  },
  update: async (deviceId: number, payload: { name?: string; enabled?: boolean }) => {
    const response = await api.patch(`/devices/${deviceId}`, payload);
    return response.data.data;
  },
};

export const agentApi = {
  chat: async (payload: {
    message: string;
    diagnosis_id?: number | string;
    preferred_tone?: 'petani' | 'agronomis';
    history?: { role: 'user' | 'assistant'; content: string }[];
  }) => {
    const numericDiagId = payload.diagnosis_id
      ? Number(String(payload.diagnosis_id).replace(/^diag-/, '')) || undefined
      : undefined;
    const response = await api.post('/agent/chat', {
      ...payload,
      diagnosis_id: numericDiagId,
    });
    return response.data.data as {
      reply: string;
      mode: 'llm' | 'llm_cloud' | 'local_knowledge';
      model: string;
      context_used: Record<string, any>;
      suggestions: string[];
    };
  },
  chatStream: async (
    payload: {
      message: string;
      diagnosis_id?: number | string;
      preferred_tone?: 'petani' | 'agronomis';
      history?: { role: 'user' | 'assistant'; content: string }[];
    },
    onDelta: (chunk: string) => void
  ) => {
    const numericDiagId = payload.diagnosis_id
      ? Number(String(payload.diagnosis_id).replace(/^diag-/, '')) || undefined
      : undefined;
    const token = localStorage.getItem('auth_token');
    const resp = await fetch(`${API_BASE}/agent/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        ...payload,
        diagnosis_id: numericDiagId,
      }),
    });
    if (!resp.ok || !resp.body) {
      throw new Error(`Stream HTTP ${resp.status}`);
    }
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalMeta: {
      reply: string;
      mode: 'llm' | 'llm_cloud' | 'local_knowledge';
      model: string;
      context_used: Record<string, any>;
      suggestions: string[];
    } | null = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() || '';
      for (const block of blocks) {
        let eventName = 'message';
        let dataLine = '';
        for (const line of block.split('\n')) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
        }
        if (!dataLine) continue;
        try {
          const parsed = JSON.parse(dataLine);
          if (eventName === 'delta' && typeof parsed.delta === 'string') {
            onDelta(parsed.delta);
          } else if (eventName === 'done') {
            finalMeta = parsed;
          }
        } catch {
          // ignore malformed partial frame
        }
      }
    }
    return finalMeta;
  },
  suggestions: async (diagnosisId?: number | string) => {
    const numericDiagId = diagnosisId
      ? Number(String(diagnosisId).replace(/^diag-/, '')) || undefined
      : undefined;
    const qs = numericDiagId ? `?diagnosis_id=${numericDiagId}` : '';
    const response = await api.get(`/agent/suggestions${qs}`);
    return (response.data.data || []) as string[];
  },
};

export default api;
