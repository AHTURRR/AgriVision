<?php

namespace App\Services\AI;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class NineRouterAiDiagnosisService implements AiDiagnosisServiceInterface
{
    protected string $apiKey;
    protected string $model;
    protected string $baseUrl;
    protected int $timeout;

    public function __construct(?string $model = null, ?string $apiKey = null, ?string $baseUrl = null)
    {
        $this->apiKey = $apiKey ?? config('ai.ninerouter.api_key', config('ai.openrouter.api_key', env('NINEROUTER_API_KEY', env('OPENROUTER_API_KEY', ''))));
        $this->model = $model ?? config('ai.ninerouter.model', env('NINEROUTER_MODEL', 'google/gemini-2.5-flash'));
        $this->baseUrl = $baseUrl ?? config('ai.ninerouter.base_url', env('NINEROUTER_BASE_URL', 'https://api.9router.com/v1'));
        $this->timeout = (int) config('ai.ninerouter.timeout', 60);
    }

    public function analyze(UploadedFile $image, array $context = []): AiDiagnosisResult
    {
        if (empty($this->apiKey)) {
            Log::error('NineRouterDiagnosis: API key is not configured.');
            return $this->failedResult('API key 9Router/OpenRouter tidak dikonfigurasi.');
        }

        $base64Image = base64_encode(file_get_contents($image->path()));
        $mimeType = $image->getMimeType() ?: 'image/jpeg';
        $dataUrl = "data:{$mimeType};base64,{$base64Image}";

        $systemPrompt = $this->buildSystemPrompt();
        $userPrompt = "Analisis gambar daun tanaman berikut dan berikan diagnosis dalam format JSON yang valid.";
        if (!empty($context['crop_id'])) {
            $userPrompt .= " Konteks tanaman (crop_id): {$context['crop_id']}.";
        }

        $payload = [
            'model' => $this->model,
            'messages' => [
                ['role' => 'system', 'content' => $systemPrompt],
                [
                    'role' => 'user',
                    'content' => [
                        ['type' => 'text', 'text' => $userPrompt],
                        ['type' => 'image_url', 'image_url' => ['url' => $dataUrl]],
                    ],
                ],
            ],
            'response_format' => ['type' => 'json_object'],
            'temperature' => 0.2,
            'max_tokens' => 2048,
        ];

        try {
            $response = Http::withHeaders([
                'Authorization' => "Bearer {$this->apiKey}",
                'HTTP-Referer' => config('app.url', 'http://localhost:8000'),
                'X-Title' => 'AgriVision Plant Health',
                'Content-Type' => 'application/json',
            ])->timeout($this->timeout)->post("{$this->baseUrl}/chat/completions", $payload);

            if ($response->failed()) {
                Log::error('NineRouterDiagnosis: API request failed', [
                    'status' => $response->status(),
                    'body' => $response->body(),
                ]);
                return $this->failedResult("9Router/OpenRouter error HTTP {$response->status()}: " . substr($response->body(), 0, 150));
            }

            $data = $response->json();
            $content = $data['choices'][0]['message']['content'] ?? '';

            if (empty($content)) {
                return $this->failedResult('Respons kosong dari 9Router AI.');
            }

            return $this->parseJsonResponse($content);
        } catch (\Exception $e) {
            Log::error('NineRouterDiagnosis: Exception occurred', ['error' => $e->getMessage()]);
            return $this->failedResult('Gagal terhubung ke gateway 9Router: ' . $e->getMessage());
        }
    }

    protected function parseJsonResponse(string $rawText): AiDiagnosisResult
    {
        $cleanedText = preg_replace('/^```(?:json)?\s*/i', '', trim($rawText));
        $cleanedText = preg_replace('/\s*```$/i', '', $cleanedText);
        $sanitizedText = preg_replace('/[\x00-\x1F]/', '', $cleanedText);

        $json = json_decode($sanitizedText, true);
        if (json_last_error() !== JSON_ERROR_NONE || !is_array($json)) {
            Log::error('NineRouterDiagnosis: Invalid JSON output', ['raw' => substr($rawText, 0, 200)]);
            return $this->failedResult('Respons AI tidak berformat JSON valid.');
        }

        $isLeaf = $json['is_leaf'] ?? true;
        if (!$isLeaf) {
            return new AiDiagnosisResult(
                provider: '9router/' . $this->model,
                modelVersion: $this->model,
                status: 'unknown',
                confidenceScore: 1.0,
                diseaseName: 'Bukan Gambar Daun',
                category: 'Non-Tanaman',
                limitations: 'Gambar yang diunggah tidak terdeteksi sebagai sampel daun tanaman.'
            );
        }

        $confidence = max(0.0, min(1.0, (float) ($json['confidence_score'] ?? 0.85)));
        $rawStatus = strtolower($json['status'] ?? 'diseased');
        $status = match ($rawStatus) {
            'healthy' => 'healthy',
            'diseased' => 'diseased',
            'uncertain' => 'uncertain',
            default => $confidence > 0.6 ? 'diseased' : 'uncertain',
        };

        return new AiDiagnosisResult(
            provider: '9router/' . $this->model,
            modelVersion: $this->model,
            status: $status,
            confidenceScore: $confidence,
            diseaseName: $json['disease_name'] ?? ($status === 'healthy' ? 'Daun Sehat' : 'Terdeteksi Penyakit'),
            latinName: $json['latin_name'] ?? null,
            category: $json['category'] ?? 'Patologi Tanaman',
            limitations: $json['limitations'] ?? 'Analisis awal berbasis pengenalan visual komputer.',
            treatmentNotes: $json['treatment_notes'] ?? null,
            symptoms: $json['symptoms'] ?? [],
            actions: $json['actions'] ?? []
        );
    }

    protected function buildSystemPrompt(): string
    {
        return <<<'PROMPT'
Kamu adalah sistem AI fitopatologi tanaman. Analisis gambar daun dan berikan respons persis dalam format JSON berikut:
{
  "is_leaf": true,
  "status": "diseased", // "healthy", "diseased", atau "uncertain"
  "confidence_score": 0.92,
  "disease_name": "Bercak Daun Cercospora",
  "latin_name": "Cercospora capsici",
  "category": "Jamur Patogenik",
  "symptoms": [
    {"number": 1, "title": "Bercak Cokelat", "description": "Terdapat lingkaran cokelat tua"}
  ],
  "actions": [
    {"letter": "A", "title": "Sanitasi Daun", "description": "Pangkas dan buang daun terinfeksi"}
  ],
  "treatment_notes": "Aplikasi pemangkasan rutin dan fungisida hayati.",
  "limitations": "Analisis hanya berdasarkan visual 2D foto daun."
}
PROMPT;
    }

    protected function failedResult(string $message): AiDiagnosisResult
    {
        return new AiDiagnosisResult(
            provider: '9router/' . $this->model,
            modelVersion: $this->model,
            status: 'failed',
            confidenceScore: 0.0,
            diseaseName: 'Diagnosis Gagal',
            limitations: $message
        );
    }
}
