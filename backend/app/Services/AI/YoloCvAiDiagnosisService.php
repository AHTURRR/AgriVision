<?php

namespace App\Services\AI;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class YoloCvAiDiagnosisService implements AiDiagnosisServiceInterface
{
    protected string $endpointUrl;
    protected int $timeout;

    public function __construct()
    {
        $this->endpointUrl = rtrim((string) config('ai.yolo_cv.url', 'http://127.0.0.1:8001/predict'), '/');
        $this->timeout = (int) config('ai.yolo_cv.timeout', 30);
    }

    public function analyze(UploadedFile $image, array $context = []): AiDiagnosisResult
    {
        $imagePath = $image->getRealPath();
        if (!$imagePath || !file_exists($imagePath)) {
            return $this->failureResult('File gambar tidak ditemukan untuk dianalisis oleh YOLO CV.');
        }

        try {
            $payload = [];
            if (!empty($context['crop_id'])) {
                $payload['crop_id'] = (string) $context['crop_id'];
            }
            foreach (['crop_name', 'leaf_moisture', 'ambient_temp', 'air_humidity', 'block_name'] as $ctxKey) {
                if (isset($context[$ctxKey]) && $context[$ctxKey] !== '') {
                    $payload[$ctxKey] = (string) $context[$ctxKey];
                }
            }

            $response = Http::timeout($this->timeout)
                ->attach(
                    'image',
                    file_get_contents($imagePath),
                    $image->getClientOriginalName() ?: 'leaf.jpg'
                )
                ->post($this->endpointUrl, $payload);

            if (!$response->successful()) {
                Log::error('YOLO CV Service HTTP error', [
                    'status' => $response->status(),
                    'body' => $response->body(),
                ]);

                return $this->failureResult(
                    'Layanan Computer Vision mengembalikan error HTTP ' . $response->status() . '.'
                );
            }

            $data = $response->json();
            if (!is_array($data)) {
                return $this->failureResult('Format respons dari layanan Computer Vision tidak valid.');
            }

            return new AiDiagnosisResult(
                provider: $data['provider'] ?? 'yolo_cv',
                modelVersion: $data['model_version'] ?? 'yolo11s-padi-v1.0.0',
                status: $data['status'] ?? 'completed',
                confidenceScore: (float) ($data['confidence_score'] ?? 0.0),
                diseaseName: $data['disease_name'] ?? null,
                latinName: $data['latin_name'] ?? null,
                category: $data['category'] ?? null,
                limitations: $data['limitations'] ?? null,
                treatmentNotes: $data['treatment_notes'] ?? null,
                symptoms: is_array($data['symptoms'] ?? null) ? $data['symptoms'] : [],
                actions: is_array($data['actions'] ?? null) ? $data['actions'] : [],
                heatmapCoords: is_array($data['heatmap_coords'] ?? null) ? $data['heatmap_coords'] : null,
                detections: is_array($data['detections'] ?? null) ? $data['detections'] : null
            );
        } catch (\Throwable $e) {
            Log::error('YOLO CV Service connection error: ' . $e->getMessage());

            return $this->failureResult(
                'Gagal terhubung ke layanan Computer Vision (YOLO). Pastikan server FastAPI cv-service aktif.'
            );
        }
    }

    protected function failureResult(string $reason): AiDiagnosisResult
    {
        return new AiDiagnosisResult(
            provider: 'yolo_cv',
            modelVersion: 'yolo11s-padi-v1.0.0',
            status: 'failed',
            confidenceScore: 0.0,
            diseaseName: 'Analisis Computer Vision Gagal',
            limitations: $reason
        );
    }
}
