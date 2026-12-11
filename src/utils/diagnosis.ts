import { DiagnosticRecord } from '../types';

export type DiagnosisApiStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'low_confidence'
  | 'unknown'
  | 'uncertain'
  | 'unavailable'
  | 'healthy'
  | 'diseased'
  | 'not_a_leaf';

const NON_DIAGNOSIS_STATUSES = new Set<DiagnosisApiStatus>([
  'failed',
  'uncertain',
  'unavailable',
  'unknown',
  'not_a_leaf',
]);

export function normalizeDiagnosisStatus(status: unknown): DiagnosisApiStatus {
  const value = String(status || 'pending').toLowerCase();
  const known: DiagnosisApiStatus[] = [
    'pending', 'processing', 'completed', 'failed', 'low_confidence', 'unknown',
    'uncertain', 'unavailable', 'healthy', 'diseased', 'not_a_leaf',
  ];
  return (known.find((s) => s === value) || 'pending') as DiagnosisApiStatus;
}

export function isDiagnosisPending(status?: string): boolean {
  const s = normalizeDiagnosisStatus(status);
  return s === 'pending' || s === 'processing';
}

export function isDiagnosisUncertain(status?: string): boolean {
  const s = normalizeDiagnosisStatus(status);
  return NON_DIAGNOSIS_STATUSES.has(s) || s === 'low_confidence';
}

export function hasDiagnosisResult(status?: string): boolean {
  const s = normalizeDiagnosisStatus(status);
  return ['completed', 'healthy', 'diseased', 'low_confidence'].includes(s);
}

export function confidencePercent(raw: unknown): number {
  const value = Number(raw);
  if (!Number.isFinite(value)) return 0;
  const normalized = value > 1 ? value : value * 100;
  return Math.max(0, Math.min(100, Math.round(normalized)));
}

export function formatConfidenceLabel(status: string | undefined, confidence: number): string {
  const s = normalizeDiagnosisStatus(status);
  if (s === 'failed' || s === 'unavailable') return 'Model belum tersedia';
  if (s === 'uncertain' || s === 'unknown' || s === 'not_a_leaf' || s === 'low_confidence') {
    return confidence > 0 ? `Skor model ${confidence}% (perlu verifikasi)` : 'Perlu verifikasi';
  }
  return `Skor model ${confidence}%`;
}

export function diagnosisDisplayName(status: string | undefined, diseaseName?: string | null): string {
  const s = normalizeDiagnosisStatus(status);
  if (s === 'failed') return 'Diagnosis gagal diproses';
  if (s === 'unavailable') return 'Model belum tersedia';
  if (s === 'uncertain' || s === 'low_confidence') return diseaseName || 'Hasil belum dapat dipastikan';
  if (s === 'unknown' || s === 'not_a_leaf') return diseaseName || 'Objek tidak dapat dikenali';
  if (s === 'healthy') return diseaseName || 'Tidak tampak gejala penyakit';
  return diseaseName || 'Belum teridentifikasi';
}

export function diagnosisStatusLabel(status?: string): string {
  const s = normalizeDiagnosisStatus(status);
  switch (s) {
    case 'completed':
    case 'healthy':
    case 'diseased':
      return 'Selesai';
    case 'low_confidence':
      return 'Perlu verifikasi';
    case 'uncertain':
      return 'Belum pasti';
    case 'unknown':
    case 'not_a_leaf':
      return 'Tidak dikenali';
    case 'failed':
      return 'Gagal';
    case 'unavailable':
      return 'Model tidak tersedia';
    case 'processing':
      return 'Sedang diproses';
    case 'pending':
    default:
      return 'Menunggu';
  }
}

export function mapApiDiagnosisToRecord(item: any, imageUrl = ''): DiagnosticRecord {
  const status = normalizeDiagnosisStatus(item?.status);
  const confidence = confidencePercent(item?.confidence_score);
  const uncertain = isDiagnosisUncertain(status);
  const feedback = item?.verifications?.at?.(-1)?.status;
  const diseaseName = diagnosisDisplayName(status, item?.disease_name);
  const symptoms = Array.isArray(item?.symptoms) ? item.symptoms : [];
  const actions = Array.isArray(item?.actions) ? item.actions : [];
  return {
    id: String(item?.id ?? ''),
    status,
    modelVersion: item?.ai_model_version || item?.model_version || undefined,
    modelProvider: item?.ai_provider || item?.provider || undefined,
    sessionTitle: diseaseName,
    block: item?.farm_block?.name || '-',
    crop: item?.crop?.name || '-',
    dateStr: item?.created_at ? new Date(item.created_at).toLocaleString('id-ID') : '-',
    timeAgo: diagnosisStatusLabel(status),
    diseaseName,
    latinName: uncertain ? '-' : (item?.latin_name || '-'),
    category: uncertain ? '-' : (item?.category || '-'),
    confidence,
    accuracyLabel: formatConfidenceLabel(status, confidence),
    isVerified: feedback === 'confirmed',
    image: imageUrl || item?.image_url || item?.image?.url || '',
    heatmapCoords: item?.heatmap_coords || { top: '50%', left: '50%', width: '0', height: '0', label: '' },
    symptoms: uncertain ? symptoms : symptoms,
    limitations: item?.limitations || 'Keterbatasan belum dicantumkan oleh backend.',
    steps: uncertain ? actions : actions,
    treatmentNotes: uncertain ? (item?.treatment_notes || '-') : (item?.treatment_notes || '-'),
    feedback:
      feedback === 'confirmed' ? 'Sesuai'
      : feedback === 'uncertain' ? 'Ragu'
      : feedback === 'different' ? 'Beda'
      : undefined,
  };
}
