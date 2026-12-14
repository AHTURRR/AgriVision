export type ActiveTab = 'beranda' | 'scan' | 'detail' | 'riwayat' | 'edukasi' | 'akun' | 'login' | 'register' | 'visualisasi';

export interface User {
  id: number | string;
  name: string;
  email: string;
  email_verified_at?: string;
  created_at?: string;
  updated_at?: string;
  role?: string;
  location?: string;
  farm_name?: string;
  farmName?: string;
  avatarUrl?: string;
  isAuthenticated?: boolean;
  oauthProvider?: string;
  accessToken?: string;
  tokenExpiresAt?: string | number;
  scopes?: string[];
}

export interface UserProfile extends User {}

export interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
}

export interface AuthResponse {
  user: User;
  token: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterCredentials {
  name: string;
  email: string;
  password: string;
  password_confirmation: string;
  role?: string;
  location?: string;
  farm_name?: string;
}

export interface DiagnosisImage {
  id?: number;
  path: string;
  original_name?: string;
  mime_type?: string;
  file_size?: number;
}

export interface DiagnosisSymptom {
  id?: number;
  number?: number;
  title: string;
  description: string;
}

export interface DiagnosisAction {
  id?: number;
  letter?: string;
  title: string;
  description: string;
}

export interface DiagnosisVerification {
  id?: number;
  user_id?: number;
  status: 'confirmed' | 'uncertain' | 'different';
  note?: string;
  created_at?: string;
}

export interface DiagnosisRecord {
  id: number | string;
  user_id?: number;
  status?: 'pending' | 'processing' | 'completed' | 'failed' | 'low_confidence' | 'unknown' | string;
  ai_provider?: string;
  ai_model_version?: string;
  processing_time_ms?: number;
  confidence_score?: number;
  confidence?: number;
  disease_name?: string;
  latin_name?: string;
  diseaseName?: string;
  latinName?: string;
  category?: string;
  crop?: string;
  block?: string;
  dateStr?: string;
  timeAgo?: string;
  sessionTitle?: string;
  isVerified?: boolean;
  feedback?: string;
  heatmapCoords?: any;
  steps?: any;
  limitations?: string;
  treatment_notes?: string;
  treatmentNotes?: string;
  disease_description?: string;
  treatment_recommendation?: string;
  created_at?: string;
  updated_at?: string;
  accuracyLabel?: string;
  image_path?: string;
  image?: DiagnosisImage | any;
  symptoms?: any;
  actions?: any;
  verifications?: DiagnosisVerification[];
  [key: string]: any;
}

export type DiagnosticRecord = DiagnosisRecord;

export interface SensorTelemetry {
  temperature?: number;
  humidity?: number;
  soilMoisture?: number;
  lightIntensity?: number;
  ph?: number;
  timestamp?: string;
  timeVal?: number;
  leafMoisture?: number;
  ambientTemp?: number;
  lightIndexLux?: number;
  lesionRiskScore?: number;
  activeBlock?: string;
  [key: string]: any;
}

export interface EducationModule {
  id: string;
  badge: string;
  badgeColor: 'secondary' | 'error' | 'surface' | 'tertiary';
  icon: string;
  title: string;
  summary: string;
  readingTime: string;
  image: string;
  tag: string;
  tagIcon: string;
  content: string[];
  authors?: string;
  year?: number;
  journalSource?: string;
  doiOrRef?: string;
  diseaseTags?: string[];
  keyFindings?: string[];
  fieldAction?: string;
}

export type AgentTone = 'petani' | 'agronomis';

export interface AgentMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  mode?: 'llm' | 'local_knowledge';
  model?: string;
}

export interface SensorDeviceItem {
  id: number;
  farm_block_id: number;
  device_uid: string;
  name: string;
  enabled: boolean;
  last_seen_at: string | null;
  block?: { id: number; name: string; farm_id: number };
}

export interface FarmBlockItem {
  id: number;
  name: string;
  crop_type?: string;
  area_hectares?: number;
}

export interface QuizQuestion {
  caseStudy: string;
  question: string;
  options: {
    id: 'A' | 'B' | 'C';
    text: string;
    isCorrect: boolean;
    explanation: string;
  }[];
}
