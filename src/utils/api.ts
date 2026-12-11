/**
 * API client for communicating with the Laravel backend.
 * All diagnosis calls go through Laravel and its self-hosted model adapter.
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

interface ApiOptions {
  token?: string;
}

async function apiRequest<T>(
  path: string,
  options: RequestInit & ApiOptions = {}
): Promise<T> {
  const { token, headers: customHeaders, ...fetchOptions } = options;
  const authToken = token || localStorage.getItem('agrivision_auth_token') || undefined;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(fetchOptions.body && !(fetchOptions.body instanceof FormData)
      ? { 'Content-Type': 'application/json' }
      : {}),
    ...(customHeaders as Record<string, string>),
  };

  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...fetchOptions,
    headers,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `Request failed with status ${response.status}`);
  }

  return response.json();
}

/**
 * Upload an image for AI diagnosis.
 * Returns the created diagnosis object with ID and status.
 */
export async function submitDiagnosis(
  imageFile: File,
  options: ApiOptions & { farmBlockId?: string; cropId?: string } = {}
): Promise<{ success: boolean; data: any; message?: string }> {
  const formData = new FormData();
  formData.append('image', imageFile);
  if (options.farmBlockId) formData.append('farm_block_id', options.farmBlockId);
  if (options.cropId) formData.append('crop_id', options.cropId);

  return apiRequest('/diagnoses', {
    method: 'POST',
    body: formData,
    token: options.token,
  });
}

/**
 * Poll for diagnosis status.
 */
export async function getDiagnosisStatus(
  diagnosisId: number | string,
  options: ApiOptions = {}
): Promise<{ success: boolean; data: { id: number; status: string } }> {
  return apiRequest(`/diagnoses/${diagnosisId}/status`, {
    token: options.token,
  });
}

/**
 * Get full diagnosis details including symptoms, actions, etc.
 */
export async function getDiagnosisDetail(
  diagnosisId: number | string,
  options: ApiOptions = {}
): Promise<{ success: boolean; data: any }> {
  return apiRequest(`/diagnoses/${diagnosisId}`, {
    token: options.token,
  });
}

export async function deleteDiagnosis(diagnosisId: number | string, options: ApiOptions = {}) {
  const numericId = String(diagnosisId).replace(/^diag-/, '');
  return apiRequest<{ success: boolean }>(`/diagnoses/${numericId}`, { method: 'DELETE', token: options.token });
}

/**
 * Poll diagnosis until completed or failed.
 * Returns the full diagnosis detail when done.
 */
export async function pollDiagnosisUntilDone(
  diagnosisId: number | string,
  options: ApiOptions & { intervalMs?: number; maxAttempts?: number } = {}
): Promise<any> {
  const intervalMs = options.intervalMs || 2000;
  const maxAttempts = options.maxAttempts || 60; // 2 minutes max
  const terminalStatuses = new Set([
    'completed', 'failed', 'unavailable', 'uncertain', 'low_confidence', 'unknown', 'healthy', 'diseased', 'not_a_leaf',
  ]);

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const statusResult = await getDiagnosisStatus(diagnosisId, options);
    const status = String(statusResult.data.status || '').toLowerCase();

    if (terminalStatuses.has(status)) {
      const detail = await getDiagnosisDetail(diagnosisId, options);
      return detail.data;
    }

    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  throw new Error('Diagnosis terlalu lama diproses. Coba cek kembali beberapa saat lagi.');
}

/**
 * Submit farmer verification/feedback for a diagnosis.
 */
export async function verifyDiagnosis(
  diagnosisId: number | string,
  status: 'confirmed' | 'uncertain' | 'different',
  options: ApiOptions & { note?: string } = {}
): Promise<{ success: boolean; data: any }> {
  const numericId = String(diagnosisId).replace(/^diag-/, '');
  return apiRequest(`/diagnoses/${numericId}/verify`, {
    method: 'POST',
    token: options.token,
    body: JSON.stringify({
      status,
      note: options.note,
    }),
  });
}

export async function loginUser(email: string, password: string) {
  return apiRequest<{
    success: boolean;
    message: string;
    data: { user: any; access_token: string; token_type: string };
  }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export async function registerUser(payload: {
  name: string;
  email: string;
  password: string;
  password_confirmation: string;
  role?: 'farmer' | 'agronomist' | 'field_officer';
  location?: string;
  farm_name?: string;
}) {
  return apiRequest<{
    success: boolean;
    message: string;
    data: { user: any; access_token: string; token_type: string };
  }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function logoutUser(options: ApiOptions = {}) {
  return apiRequest<{ success: boolean; message: string }>('/auth/logout', {
    method: 'POST',
    token: options.token,
  });
}

export async function getCurrentUser(options: ApiOptions = {}) {
  return apiRequest<{ success: boolean; data: any }>('/auth/me', {
    token: options.token,
  });
}

export async function getDashboardSummary(options: ApiOptions = {}) {
  return apiRequest<{ success: boolean; data: any }>('/dashboard', {
    token: options.token,
  });
}

export async function getDiagnoses(options: ApiOptions = {}) {
  return apiRequest<{ success: boolean; data: any }>('/diagnoses', {
    token: options.token,
  });
}

export async function getTelemetries(blockId?: number | string, options: ApiOptions = {}) {
  const query = blockId === undefined ? '' : `?block_id=${encodeURIComponent(blockId)}`;
  return apiRequest<{ success: boolean; data: any }>(`/telemetry${query}`, {
    token: options.token,
  });
}

export async function getDevices(options: ApiOptions = {}) {
  return apiRequest<{ success: boolean; data: any[] }>('/devices', { token: options.token });
}

export async function getFarms(options: ApiOptions = {}) {
  return apiRequest<{ success: boolean; data: any[] }>('/farm', { token: options.token });
}

export async function importTelemetries(blockId: number | string, readings: { sensor_type: string; value: number; unit: string; measured_at: string }[], options: ApiOptions = {}) {
  return apiRequest<{ success: boolean; accepted: number; source: string }>('/telemetry/import', {
    method: 'POST', token: options.token,
    body: JSON.stringify({ block_id: blockId, readings }),
  });
}

export async function getEducationModules() {
  return apiRequest<{ success: boolean; data: any[] }>('/education');
}
