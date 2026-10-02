<?php

namespace Tests\Unit;

use App\Services\AI\GeminiAiDiagnosisService;
use App\Services\AI\AiDiagnosisResult;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

class GeminiAiDiagnosisServiceTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        // Set config for testing
        config([
            'ai.gemini.api_key' => 'test-api-key-for-testing',
            'ai.gemini.model' => 'gemini-2.0-flash',
            'ai.gemini.base_url' => 'https://generativelanguage.googleapis.com/v1beta',
            'ai.gemini.timeout' => 30,
            'ai.gemini.retry_times' => 1,
            'ai.gemini.retry_sleep_ms' => 100,
        ]);
    }

    /**
     * Helper: build a valid Gemini JSON response with a diagnosis.
     */
    protected function fakeGeminiResponse(array $overrides = []): array
    {
        $defaultDiagnosis = array_merge([
            'is_leaf' => true,
            'status' => 'diseased',
            'plant_name' => 'Cabai Rawit Merah',
            'disease_name' => 'Bercak Daun Cercospora',
            'latin_name' => 'Cercospora capsici',
            'category' => 'Jamur Patogenik',
            'confidence_score' => 0.87,
            'symptoms' => [
                ['number' => 1, 'title' => 'Bercak Coklat', 'description' => 'Bercak coklat di permukaan daun'],
                ['number' => 2, 'title' => 'Halo Kuning', 'description' => 'Lingkaran kuning di sekitar bercak'],
            ],
            'actions' => [
                ['letter' => 'A', 'title' => 'Pangkas Daun', 'description' => 'Pangkas daun yang terinfeksi'],
                ['letter' => 'B', 'title' => 'Fungisida', 'description' => 'Gunakan fungisida hayati'],
            ],
            'limitations' => 'Analisis hanya berdasarkan satu sisi permukaan daun.',
            'treatment_notes' => 'Aplikasi fungisida hayati Trichoderma sp.',
        ], $overrides);

        return [
            'candidates' => [
                [
                    'content' => [
                        'parts' => [
                            ['text' => json_encode($defaultDiagnosis)],
                        ],
                    ],
                    'finishReason' => 'STOP',
                ],
            ],
        ];
    }

    // ======================================================
    // SUCCESSFUL DIAGNOSIS TESTS
    // ======================================================

    public function test_successful_disease_diagnosis(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response($this->fakeGeminiResponse(), 200),
        ]);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('leaf.jpg', 640, 480);

        $result = $service->analyze($image);

        $this->assertInstanceOf(AiDiagnosisResult::class, $result);
        $this->assertEquals('gemini', $result->provider);
        $this->assertEquals('gemini-2.0-flash', $result->modelVersion);
        $this->assertEquals('completed', $result->status);
        $this->assertEquals(0.87, $result->confidenceScore);
        $this->assertEquals('Bercak Daun Cercospora', $result->diseaseName);
        $this->assertEquals('Cercospora capsici', $result->latinName);
        $this->assertEquals('Jamur Patogenik', $result->category);
        $this->assertNotEmpty($result->symptoms);
        $this->assertNotEmpty($result->actions);
        $this->assertNotEmpty($result->limitations);
        $this->assertNotEmpty($result->treatmentNotes);
    }

    public function test_healthy_leaf_diagnosis(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response(
                $this->fakeGeminiResponse([
                    'is_leaf' => true,
                    'status' => 'healthy',
                    'disease_name' => null,
                    'latin_name' => null,
                    'category' => null,
                    'confidence_score' => 0.92,
                    'symptoms' => [
                        ['number' => 1, 'title' => 'Daun Hijau', 'description' => 'Warna hijau merata'],
                    ],
                    'actions' => [
                        ['letter' => 'A', 'title' => 'Perawatan Rutin', 'description' => 'Lanjutkan penyiraman'],
                    ],
                ]),
                200
            ),
        ]);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('healthy_leaf.jpg');

        $result = $service->analyze($image);

        $this->assertEquals('completed', $result->status);
        $this->assertEquals('Tanaman Sehat', $result->diseaseName);
        $this->assertEquals(0.92, $result->confidenceScore);
    }

    public function test_not_a_leaf_image(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response(
                $this->fakeGeminiResponse([
                    'is_leaf' => false,
                    'status' => 'not_a_leaf',
                    'confidence_score' => 0.95,
                    'disease_name' => null,
                    'symptoms' => [],
                    'actions' => [],
                ]),
                200
            ),
        ]);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('cat.jpg');

        $result = $service->analyze($image);

        $this->assertEquals('unknown', $result->status);
        $this->assertEquals('Bukan Gambar Daun', $result->diseaseName);
    }

    public function test_low_confidence_diagnosis(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response(
                $this->fakeGeminiResponse([
                    'status' => 'diseased',
                    'confidence_score' => 0.35,
                ]),
                200
            ),
        ]);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('blurry.jpg');

        $result = $service->analyze($image);

        $this->assertEquals('low_confidence', $result->status);
        $this->assertEquals(0.35, $result->confidenceScore);
    }

    public function test_uncertain_diagnosis(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response(
                $this->fakeGeminiResponse([
                    'status' => 'uncertain',
                    'confidence_score' => 0.3,
                    'disease_name' => null,
                ]),
                200
            ),
        ]);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('dark.jpg');

        $result = $service->analyze($image);

        $this->assertEquals('low_confidence', $result->status);
        $this->assertEquals('Tidak Dapat Ditentukan', $result->diseaseName);
    }

    // ======================================================
    // RESPONSE MAPPING TESTS
    // ======================================================

    public function test_symptoms_are_properly_mapped(): void
    {
        $symptoms = [
            ['number' => 1, 'title' => 'Bercak', 'description' => 'Bercak coklat'],
            ['number' => 2, 'title' => 'Kuning', 'description' => 'Daun menguning'],
            ['number' => 3, 'title' => 'Layu', 'description' => 'Ujung daun layu'],
        ];

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response(
                $this->fakeGeminiResponse(['symptoms' => $symptoms]),
                200
            ),
        ]);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('leaf.jpg');

        $result = $service->analyze($image);

        $this->assertCount(3, $result->symptoms);
        $this->assertEquals(1, $result->symptoms[0]['number']);
        $this->assertEquals('Bercak', $result->symptoms[0]['title']);
        $this->assertEquals('Bercak coklat', $result->symptoms[0]['description']);
    }

    public function test_actions_are_properly_mapped(): void
    {
        $actions = [
            ['letter' => 'A', 'title' => 'Pangkas', 'description' => 'Pangkas daun sakit'],
            ['letter' => 'B', 'title' => 'Semprot', 'description' => 'Gunakan fungisida'],
        ];

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response(
                $this->fakeGeminiResponse(['actions' => $actions]),
                200
            ),
        ]);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('leaf.jpg');

        $result = $service->analyze($image);

        $this->assertCount(2, $result->actions);
        $this->assertEquals('A', $result->actions[0]['letter']);
        $this->assertEquals('Pangkas', $result->actions[0]['title']);
    }

    public function test_confidence_score_is_clamped(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response(
                $this->fakeGeminiResponse(['confidence_score' => 1.5]),
                200
            ),
        ]);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('leaf.jpg');

        $result = $service->analyze($image);

        $this->assertLessThanOrEqual(1.0, $result->confidenceScore);
    }

    public function test_limitations_always_includes_disclaimer(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response(
                $this->fakeGeminiResponse(['limitations' => 'Hanya satu sisi daun.']),
                200
            ),
        ]);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('leaf.jpg');

        $result = $service->analyze($image);

        $this->assertStringContainsString('indikasi awal', $result->limitations);
    }

    // ======================================================
    // ERROR HANDLING TESTS
    // ======================================================

    public function test_missing_api_key_returns_failed_result(): void
    {
        config(['ai.gemini.api_key' => '']);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('leaf.jpg');

        $result = $service->analyze($image);

        $this->assertEquals('failed', $result->status);
        $this->assertEquals(0.0, $result->confidenceScore);
        $this->assertEquals('gemini', $result->provider);
    }

    public function test_invalid_api_key_returns_failed_result(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response([
                'error' => ['message' => 'API key not valid. Please pass a valid API key.'],
            ], 401),
        ]);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('leaf.jpg');

        $result = $service->analyze($image);

        $this->assertEquals('failed', $result->status);
        $this->assertStringContainsString('Autentikasi', $result->limitations);
    }

    public function test_server_error_returns_failed_result(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response([
                'error' => ['message' => 'Internal Server Error'],
            ], 500),
        ]);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('leaf.jpg');

        $result = $service->analyze($image);

        $this->assertEquals('failed', $result->status);
    }

    public function test_timeout_returns_failed_result(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => function () {
                throw new \Illuminate\Http\Client\ConnectionException('Connection timed out');
            },
        ]);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('leaf.jpg');

        $result = $service->analyze($image);

        $this->assertEquals('failed', $result->status);
        $this->assertStringContainsString('terhubung', $result->limitations);
    }

    public function test_invalid_json_response_returns_failed(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [
                    [
                        'content' => [
                            'parts' => [
                                ['text' => 'This is not JSON at all {{{'],
                            ],
                        ],
                        'finishReason' => 'STOP',
                    ],
                ],
            ], 200),
        ]);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('leaf.jpg');

        $result = $service->analyze($image);

        $this->assertEquals('failed', $result->status);
    }

    public function test_empty_candidates_returns_failed(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [],
            ], 200),
        ]);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('leaf.jpg');

        $result = $service->analyze($image);

        $this->assertEquals('failed', $result->status);
    }

    public function test_safety_blocked_response_returns_failed(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [
                    [
                        'content' => ['parts' => [['text' => '']]],
                        'finishReason' => 'SAFETY',
                        'safetyRatings' => [
                            ['category' => 'HARM_CATEGORY_DANGEROUS_CONTENT', 'probability' => 'HIGH'],
                        ],
                    ],
                ],
            ], 200),
        ]);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('leaf.jpg');

        $result = $service->analyze($image);

        $this->assertEquals('failed', $result->status);
        $this->assertStringContainsString('keamanan', $result->limitations);
    }

    public function test_prompt_blocked_response_returns_failed(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [],
                'promptFeedback' => [
                    'blockReason' => 'SAFETY',
                ],
            ], 200),
        ]);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('leaf.jpg');

        $result = $service->analyze($image);

        $this->assertEquals('failed', $result->status);
        $this->assertStringContainsString('filter keamanan', $result->limitations);
    }

    public function test_missing_required_fields_returns_failed(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [
                    [
                        'content' => [
                            'parts' => [
                                ['text' => json_encode(['some_field' => 'some_value'])],
                            ],
                        ],
                        'finishReason' => 'STOP',
                    ],
                ],
            ], 200),
        ]);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('leaf.jpg');

        $result = $service->analyze($image);

        $this->assertEquals('failed', $result->status);
    }

    // ======================================================
    // IMAGE VALIDATION TESTS
    // ======================================================

    public function test_unsupported_mime_type_returns_failed(): void
    {
        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->create('document.pdf', 100, 'application/pdf');

        $result = $service->analyze($image);

        $this->assertEquals('failed', $result->status);
        $this->assertStringContainsString('format', mb_strtolower($result->limitations));
    }

    // ======================================================
    // SECURITY TESTS
    // ======================================================

    public function test_api_key_not_logged_on_error(): void
    {
        config(['ai.gemini.api_key' => 'super-secret-key-12345']);

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response([
                'error' => ['message' => 'Error with key super-secret-key-12345'],
            ], 400),
        ]);

        Log::shouldReceive('error')
            ->once()
            ->withArgs(function ($message, $context) {
                // Ensure the API key is not present in any logged data
                $contextStr = json_encode($context);
                return !str_contains($message, 'super-secret-key-12345')
                    && !str_contains($contextStr, 'super-secret-key-12345');
            });

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('leaf.jpg');

        $service->analyze($image);
    }

    // ======================================================
    // HTTP REQUEST FORMAT TESTS
    // ======================================================

    public function test_request_includes_correct_structure(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response($this->fakeGeminiResponse(), 200),
        ]);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('leaf.jpg');

        $service->analyze($image);

        Http::assertSent(function ($request) {
            $body = $request->data();

            // Check system instruction exists
            $this->assertArrayHasKey('systemInstruction', $body);

            // Check contents has image data
            $this->assertArrayHasKey('contents', $body);
            $parts = $body['contents'][0]['parts'];
            $this->assertCount(2, $parts); // text + inlineData

            // Check generation config
            $this->assertArrayHasKey('generationConfig', $body);
            $this->assertEquals('application/json', $body['generationConfig']['responseMimeType']);
            $this->assertArrayHasKey('responseSchema', $body['generationConfig']);

            // Check API key is in query string, not body
            $this->assertStringContainsString('key=test-api-key-for-testing', $request->url());

            return true;
        });
    }

    public function test_context_is_passed_in_prompt(): void
    {
        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::response($this->fakeGeminiResponse(), 200),
        ]);

        $service = new GeminiAiDiagnosisService();
        $image = UploadedFile::fake()->image('leaf.jpg');

        $service->analyze($image, ['crop_id' => 42]);

        Http::assertSent(function ($request) {
            $body = $request->data();
            $textPart = $body['contents'][0]['parts'][0]['text'];
            return str_contains($textPart, 'crop_id = 42');
        });
    }
}
