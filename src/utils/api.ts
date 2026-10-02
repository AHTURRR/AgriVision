/**
 * API client for communicating with the Laravel backend.
 * All diagnosis calls go through Laravel — never directly to Gemini.
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1';

interface ApiOptions {
  token?: string;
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

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const response = await fetch(`${API_BASE_URL}/diagnoses`, {
    method: 'POST',
    headers,
    body: formData,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.message || `Upload failed with status ${response.status}`);
  }

  return response.json();
}

/**
 * Poll for diagnosis status.
 */
export async function getDiagnosisStatus(
  diagnosisId: number | string,
  options: ApiOptions = {}
): Promise<{ success: boolean; data: { id: number; status: string } }> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const response = await fetch(`${API_BASE_URL}/diagnoses/${diagnosisId}/status`, {
    headers,
  });

  if (!response.ok) {
    throw new Error(`Status check failed with status ${response.status}`);
  }

  return response.json();
}

/**
 * Get full diagnosis details including symptoms, actions, etc.
 */
export async function getDiagnosisDetail(
  diagnosisId: number | string,
  options: ApiOptions = {}
): Promise<{ success: boolean; data: any }> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const response = await fetch(`${API_BASE_URL}/diagnoses/${diagnosisId}`, {
    headers,
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch diagnosis with status ${response.status}`);
  }

  return response.json();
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

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const statusResult = await getDiagnosisStatus(diagnosisId, options);
    const status = statusResult.data.status;

    if (['completed', 'failed', 'low_confidence', 'unknown'].includes(status)) {
      // Fetch full detail
      const detail = await getDiagnosisDetail(diagnosisId, options);
      return detail.data;
    }

    // Wait before next poll
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  throw new Error('Diagnosis timed out. Silakan coba lagi.');
}
