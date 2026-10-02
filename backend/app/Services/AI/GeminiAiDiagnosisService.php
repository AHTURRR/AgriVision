<?php

namespace App\Services\AI;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class GeminiAiDiagnosisService implements AiDiagnosisServiceInterface
{
    protected string $apiKey;
    protected string $model;
    protected string $baseUrl;
    protected int $timeout;
    protected int $retryTimes;
    protected int $retrySleepMs;

    public function __construct()
    {
        $this->apiKey = config('ai.gemini.api_key', '');
        $this->model = config('ai.gemini.model', 'gemini-2.0-flash');
        $this->baseUrl = config('ai.gemini.base_url', 'https://generativelanguage.googleapis.com/v1beta');
        $this->timeout = config('ai.gemini.timeout', 60);
        $this->retryTimes = config('ai.gemini.retry_times', 2);
        $this->retrySleepMs = config('ai.gemini.retry_sleep_ms', 1000);
    }

    public function analyze(UploadedFile $image, array $context = []): AiDiagnosisResult
    {
        if (empty($this->apiKey)) {
            Log::error('GeminiDiagnosis: API key is not configured. Set GEMINI_API_KEY in .env');
            return $this->failedResult('API key tidak dikonfigurasi. Hubungi administrator.');
        }

        // Validate image before sending
        $mimeType = $image->getMimeType();
        $allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
        if (!in_array($mimeType, $allowedMimes)) {
            Log::warning('GeminiDiagnosis: Unsupported MIME type', ['mime' => $mimeType]);
            return $this->failedResult('Format gambar tidak didukung. Gunakan JPEG, PNG, atau WebP.');
        }

        $fileSizeBytes = $image->getSize();
        $maxSize = 10 * 1024 * 1024; // 10MB Gemini limit
        if ($fileSizeBytes > $maxSize) {
            Log::warning('GeminiDiagnosis: Image too large', ['size' => $fileSizeBytes]);
            return $this->failedResult('Ukuran gambar terlalu besar. Maksimal 10MB.');
        }

        $imageContent = base64_encode(file_get_contents($image->path()));

        $payload = $this->buildPayload($imageContent, $mimeType, $context);
        $endpoint = "{$this->baseUrl}/models/{$this->model}:generateContent";

        try {
            $response = Http::timeout($this->timeout)
                ->retry(
                    $this->retryTimes,
                    $this->retrySleepMs,
                    function (\Exception $exception, $request) {
                        // Only retry on transient errors (5xx, timeouts, connection issues)
                        // Do NOT retry on 4xx errors (auth failures, invalid requests)
                        if ($exception instanceof \Illuminate\Http\Client\ConnectionException) {
                            Log::info('GeminiDiagnosis: Retrying due to connection error');
                            return true;
                        }
                        if ($exception instanceof \Illuminate\Http\Client\RequestException) {
                            $status = $exception->response?->status();
                            if ($status && $status >= 500) {
                                Log::info('GeminiDiagnosis: Retrying due to server error', ['status' => $status]);
                                return true;
                            }
                            if ($status === 429) {
                                Log::info('GeminiDiagnosis: Retrying due to rate limiting');
                                return true;
                            }
                        }
                        return false;
                    }
                )
                ->withQueryParameters(['key' => $this->apiKey])
                ->post($endpoint, $payload);

            if (!$response->successful()) {
                $statusCode = $response->status();
                $errorBody = $response->json('error.message', 'Unknown error');

                // Log without exposing API key
                Log::error('GeminiDiagnosis: API returned error', [
                    'status' => $statusCode,
                    'error' => $this->sanitizeLogMessage($errorBody),
                ]);

                if ($statusCode === 401 || $statusCode === 403) {
                    return $this->failedResult('Autentikasi API gagal. Periksa konfigurasi GEMINI_API_KEY.');
                }

                return $this->failedResult('Layanan AI sedang tidak tersedia. Silakan coba lagi nanti.');
            }

            return $this->parseResponse($response->json());

        } catch (\Illuminate\Http\Client\ConnectionException $e) {
            Log::error('GeminiDiagnosis: Connection failed', [
                'message' => $this->sanitizeLogMessage($e->getMessage()),
            ]);
            return $this->failedResult('Gagal terhubung ke layanan AI. Periksa koneksi internet.');

        } catch (\Illuminate\Http\Client\RequestException $e) {
            Log::error('GeminiDiagnosis: Request failed', [
                'status' => $e->response?->status(),
                'message' => $this->sanitizeLogMessage($e->getMessage()),
            ]);
            return $this->failedResult('Permintaan ke layanan AI gagal. Silakan coba lagi.');

        } catch (\Exception $e) {
            Log::error('GeminiDiagnosis: Unexpected error', [
                'type' => get_class($e),
                'message' => $this->sanitizeLogMessage($e->getMessage()),
            ]);
            return $this->failedResult('Terjadi kesalahan tidak terduga saat analisis gambar.');
        }
    }

    /**
     * Build the Gemini API request payload with system instruction and structured output schema.
     */
    protected function buildPayload(string $base64Image, string $mimeType, array $context): array
    {
        $systemInstruction = $this->buildSystemInstruction();

        $userPrompt = 'Analisis gambar daun tanaman berikut dan berikan diagnosis sesuai instruksi sistem.';
        if (!empty($context['crop_id'])) {
            $userPrompt .= " Konteks tambahan: crop_id = {$context['crop_id']}.";
        }

        return [
            'systemInstruction' => [
                'parts' => [
                    ['text' => $systemInstruction],
                ],
            ],
            'contents' => [
                [
                    'parts' => [
                        ['text' => $userPrompt],
                        [
                            'inlineData' => [
                                'mimeType' => $mimeType,
                                'data' => $base64Image,
                            ],
                        ],
                    ],
                ],
            ],
            'generationConfig' => [
                'responseMimeType' => 'application/json',
                'responseSchema' => $this->getResponseSchema(),
                'temperature' => 0.2,
                'maxOutputTokens' => 2048,
            ],
        ];
    }

    /**
     * System instruction prompt for consistent plant disease diagnosis.
     */
    protected function buildSystemInstruction(): string
    {
        return <<<'PROMPT'
Kamu adalah ahli fitopatologi (plant pathologist) berpengalaman yang menganalisis gambar daun tanaman untuk mengidentifikasi penyakit.

## ATURAN ANALISIS

1. **Validasi Gambar**: Pertama, tentukan apakah gambar benar-benar menunjukkan daun tanaman. Jika bukan gambar daun tanaman, set `is_leaf` = false dan `status` = "not_a_leaf".

2. **Identifikasi Tanaman**: Jika memungkinkan, identifikasi jenis tanaman dari gambar daun.

3. **Penilaian Kesehatan**:
   - Jika daun terlihat sehat tanpa gejala penyakit, set `status` = "healthy".
   - Jika terlihat gejala penyakit, set `status` = "diseased" dan berikan diagnosis.
   - Jika gambar buram, terlalu gelap, atau tidak cukup jelas untuk analisis, set `status` = "uncertain".

4. **Diagnosis Penyakit** (hanya jika ada bukti visual yang memadai):
   - Berikan nama penyakit umum dan nama latin/ilmiah jika tersedia dan dapat dipertanggungjawabkan.
   - Identifikasi kategori penyakit (Jamur, Bakteri, Virus, Hama, Defisiensi Nutrisi, dll).
   - Tentukan confidence_score antara 0.0 sampai 1.0 berdasarkan kejelasan gejala visual.

5. **Gejala Visual**: Deskripsikan HANYA gejala yang benar-benar terlihat di gambar. Jangan mengarang gejala yang tidak terlihat. Minimal 1, maksimal 5 gejala. Setiap gejala memiliki number (urutan), title (judul singkat), dan description (deskripsi detail).

6. **Rekomendasi Tindakan**: Berikan 2-4 langkah penanganan awal yang aman dan relevan. Setiap tindakan memiliki letter (huruf A, B, C, D), title (judul singkat), dan description (penjelasan detail).

7. **Catatan Pengobatan**: Berikan saran umum pengobatan atau pengelolaan tanaman.

8. **Keterbatasan**: WAJIB menyertakan keterbatasan analisis. Contoh: "Analisis hanya berdasarkan satu sisi daun yang terfoto. Diperlukan pemeriksaan fisik langsung untuk konfirmasi diagnosis."

## ATURAN KEAMANAN DIAGNOSIS

- JANGAN memaksakan diagnosis jika bukti visual tidak cukup.
- JANGAN mengarang nama penyakit, nama ilmiah, atau rekomendasi pengobatan.
- Bedakan gejala yang terlihat dari dugaan penyebab.
- Confidence score BUKAN probabilitas terkalibrasi atau akurasi pengujian laboratorium.
- Sertakan disclaimer bahwa diagnosis berbasis gambar merupakan indikasi awal dan bukan pengganti pemeriksaan ahli di lapangan.

## FORMAT RESPONS

Respons dalam format JSON sesuai schema yang diberikan.
PROMPT;
    }

    /**
     * JSON schema for Gemini structured output — ensures consistent response shape.
     */
    protected function getResponseSchema(): array
    {
        return [
            'type' => 'object',
            'properties' => [
                'is_leaf' => [
                    'type' => 'boolean',
                    'description' => 'Apakah gambar menunjukkan daun tanaman',
                ],
                'status' => [
                    'type' => 'string',
                    'enum' => ['healthy', 'diseased', 'uncertain', 'not_a_leaf'],
                    'description' => 'Status hasil diagnosis',
                ],
                'plant_name' => [
                    'type' => 'string',
                    'description' => 'Nama tanaman yang teridentifikasi, atau "Tidak diketahui"',
                ],
                'disease_name' => [
                    'type' => 'string',
                    'description' => 'Nama penyakit dalam bahasa umum, atau null jika sehat/tidak teridentifikasi',
                    'nullable' => true,
                ],
                'latin_name' => [
                    'type' => 'string',
                    'description' => 'Nama latin/ilmiah penyakit jika tersedia',
                    'nullable' => true,
                ],
                'category' => [
                    'type' => 'string',
                    'description' => 'Kategori penyakit (Jamur, Bakteri, Virus, Hama, dll)',
                    'nullable' => true,
                ],
                'confidence_score' => [
                    'type' => 'number',
                    'description' => 'Skor kepercayaan 0.0 - 1.0',
                ],
                'symptoms' => [
                    'type' => 'array',
                    'items' => [
                        'type' => 'object',
                        'properties' => [
                            'number' => ['type' => 'integer'],
                            'title' => ['type' => 'string'],
                            'description' => ['type' => 'string'],
                        ],
                        'required' => ['number', 'title', 'description'],
                    ],
                    'description' => 'Daftar gejala visual yang terlihat',
                ],
                'actions' => [
                    'type' => 'array',
                    'items' => [
                        'type' => 'object',
                        'properties' => [
                            'letter' => ['type' => 'string'],
                            'title' => ['type' => 'string'],
                            'description' => ['type' => 'string'],
                        ],
                        'required' => ['letter', 'title', 'description'],
                    ],
                    'description' => 'Daftar rekomendasi tindakan',
                ],
                'limitations' => [
                    'type' => 'string',
                    'description' => 'Keterbatasan analisis',
                ],
                'treatment_notes' => [
                    'type' => 'string',
                    'description' => 'Catatan umum pengobatan atau pengelolaan',
                    'nullable' => true,
                ],
            ],
            'required' => ['is_leaf', 'status', 'confidence_score', 'symptoms', 'actions', 'limitations'],
        ];
    }

    /**
     * Parse and validate the Gemini API response into an AiDiagnosisResult.
     */
    protected function parseResponse(array $responseData): AiDiagnosisResult
    {
        // Check for blocked candidates or empty response
        $candidates = $responseData['candidates'] ?? [];
        if (empty($candidates)) {
            $blockReason = $responseData['promptFeedback']['blockReason'] ?? null;
            if ($blockReason) {
                Log::warning('GeminiDiagnosis: Prompt was blocked', ['reason' => $blockReason]);
                return $this->failedResult('Permintaan ditolak oleh filter keamanan AI. Coba dengan gambar yang berbeda.');
            }
            Log::error('GeminiDiagnosis: Empty candidates in response');
            return $this->failedResult('Tidak ada hasil dari layanan AI.');
        }

        $candidate = $candidates[0];

        // Check finish reason
        $finishReason = $candidate['finishReason'] ?? 'STOP';
        if ($finishReason === 'SAFETY') {
            Log::warning('GeminiDiagnosis: Response blocked by safety filter', [
                'safetyRatings' => $candidate['safetyRatings'] ?? [],
            ]);
            return $this->failedResult('Respons diblokir oleh filter keamanan. Coba dengan gambar yang berbeda.');
        }

        // Extract text content
        $textContent = $candidate['content']['parts'][0]['text'] ?? '';
        if (empty($textContent)) {
            Log::error('GeminiDiagnosis: Empty text in response candidate');
            return $this->failedResult('Respons AI kosong.');
        }

        // Clean markdown codeblocks if present
        $cleanedText = preg_replace('/^```(?:json)?\s*/i', '', trim($textContent));
        $cleanedText = preg_replace('/\s*```$/i', '', $cleanedText);

        // Parse JSON
        $json = json_decode($cleanedText, true);
        if (json_last_error() !== JSON_ERROR_NONE) {
            // Attempt to clean invalid control characters (e.g. unescaped newlines in string literals)
            $sanitizedText = preg_replace('/[\x00-\x1F]/', '', $cleanedText);
            $json = json_decode($sanitizedText, true);
        }

        if (json_last_error() !== JSON_ERROR_NONE || !is_array($json)) {
            Log::error('GeminiDiagnosis: Invalid JSON in response', [
                'json_error' => json_last_error_msg(),
                'raw_length' => strlen($textContent),
                'raw_snippet' => substr($textContent, 0, 300),
            ]);
            return $this->failedResult('Gagal membaca respons dari AI.');
        }

        // Validate required fields
        if (!isset($json['is_leaf']) || !isset($json['status']) || !isset($json['confidence_score'])) {
            Log::error('GeminiDiagnosis: Missing required fields in response', [
                'keys' => array_keys($json),
            ]);
            return $this->failedResult('Respons AI tidak lengkap.');
        }

        // Map Gemini status to AgriVision status
        $status = $this->mapStatus($json['status'], $json['confidence_score']);

        // Validate and sanitize confidence score
        $confidence = max(0.0, min(1.0, (float) $json['confidence_score']));

        // Validate symptoms structure
        $symptoms = $this->validateSymptoms($json['symptoms'] ?? []);

        // Validate actions structure
        $actions = $this->validateActions($json['actions'] ?? []);

        // Build disease name with appropriate context
        $diseaseName = $json['disease_name'] ?? null;
        if ($json['status'] === 'healthy') {
            $diseaseName = 'Tanaman Sehat';
        } elseif ($json['status'] === 'not_a_leaf') {
            $diseaseName = 'Bukan Gambar Daun';
        } elseif ($json['status'] === 'uncertain') {
            $diseaseName = $diseaseName ?? 'Tidak Dapat Ditentukan';
        }

        // Ensure limitations always includes AI disclaimer
        $limitations = $json['limitations'] ?? 'Analisis berbasis gambar AI, bukan pengganti konsultasi ahli pertanian.';
        if (stripos($limitations, 'indikasi awal') === false && stripos($limitations, 'bukan pengganti') === false) {
            $limitations .= ' Hasil diagnosis ini merupakan indikasi awal dan bukan pengganti pemeriksaan ahli di lapangan.';
        }

        return new AiDiagnosisResult(
            provider: 'gemini',
            modelVersion: $this->model,
            status: $status,
            confidenceScore: $confidence,
            diseaseName: $diseaseName,
            latinName: $json['latin_name'] ?? null,
            category: $json['category'] ?? null,
            limitations: $limitations,
            treatmentNotes: $json['treatment_notes'] ?? null,
            symptoms: $symptoms,
            actions: $actions,
            heatmapCoords: null
        );
    }

    /**
     * Map Gemini diagnosis status to AgriVision's database status values.
     */
    protected function mapStatus(string $geminiStatus, float $confidence): string
    {
        return match ($geminiStatus) {
            'healthy', 'diseased' => $confidence >= 0.5 ? 'completed' : 'low_confidence',
            'uncertain' => 'low_confidence',
            'not_a_leaf' => 'unknown',
            default => 'failed',
        };
    }

    /**
     * Validate and sanitize symptoms array structure.
     */
    protected function validateSymptoms(array $symptoms): array
    {
        $validated = [];
        foreach ($symptoms as $index => $symptom) {
            if (!is_array($symptom)) continue;
            if (empty($symptom['title']) || empty($symptom['description'])) continue;

            $validated[] = [
                'number' => (int) ($symptom['number'] ?? $index + 1),
                'title' => mb_substr(trim($symptom['title']), 0, 255),
                'description' => trim($symptom['description']),
            ];
        }
        return $validated;
    }

    /**
     * Validate and sanitize actions array structure.
     */
    protected function validateActions(array $actions): array
    {
        $validated = [];
        $letters = range('A', 'Z');
        foreach ($actions as $index => $action) {
            if (!is_array($action)) continue;
            if (empty($action['title']) || empty($action['description'])) continue;

            $validated[] = [
                'letter' => mb_substr(trim($action['letter'] ?? $letters[$index] ?? 'A'), 0, 10),
                'title' => mb_substr(trim($action['title']), 0, 255),
                'description' => trim($action['description']),
            ];
        }
        return $validated;
    }

    /**
     * Build a failed result DTO for error scenarios.
     */
    protected function failedResult(string $reason): AiDiagnosisResult
    {
        return new AiDiagnosisResult(
            provider: 'gemini',
            modelVersion: $this->model,
            status: 'failed',
            confidenceScore: 0.0,
            diseaseName: 'Diagnosis Gagal',
            limitations: $reason . ' Hasil diagnosis ini merupakan indikasi awal dan bukan pengganti pemeriksaan ahli di lapangan.',
            symptoms: [],
            actions: []
        );
    }

    /**
     * Sanitize log messages to prevent API key leakage.
     */
    protected function sanitizeLogMessage(string $message): string
    {
        if (!empty($this->apiKey)) {
            $message = str_replace($this->apiKey, '[REDACTED_API_KEY]', $message);
        }
        // Also redact any potential key patterns in URLs
        $message = preg_replace('/key=[A-Za-z0-9_-]+/', 'key=[REDACTED]', $message);
        return $message;
    }
}


