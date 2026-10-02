<?php

namespace Tests\Feature;

use App\Jobs\ProcessDiagnosisJob;
use App\Models\Diagnosis;
use App\Models\User;
use App\Services\AI\AiDiagnosisResult;
use App\Services\AI\AiDiagnosisServiceInterface;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Mockery;
use Tests\TestCase;

class DiagnosisFlowTest extends TestCase
{
    use RefreshDatabase;

    protected function createAuthenticatedUser(): User
    {
        $user = User::create([
            'name' => 'Test Farmer',
            'email' => 'farmer@test.com',
            'password' => bcrypt('password123'),
        ]);

        return $user;
    }

    // ======================================================
    // UPLOAD ENDPOINT TESTS
    // ======================================================

    public function test_upload_requires_authentication(): void
    {
        $response = $this->postJson('/api/v1/diagnoses', [
            'image' => UploadedFile::fake()->image('leaf.jpg'),
        ]);

        $response->assertStatus(401);
    }

    public function test_upload_validates_image_is_required(): void
    {
        $user = $this->createAuthenticatedUser();

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/diagnoses', []);

        $response->assertStatus(422)
            ->assertJsonValidationErrors('image');
    }

    public function test_upload_validates_image_mime_type(): void
    {
        $user = $this->createAuthenticatedUser();

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/diagnoses', [
                'image' => UploadedFile::fake()->create('document.pdf', 100, 'application/pdf'),
            ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors('image');
    }

    public function test_upload_validates_max_file_size(): void
    {
        $user = $this->createAuthenticatedUser();

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/diagnoses', [
                // 6MB exceeds the 5120KB (5MB) limit in the controller
                'image' => UploadedFile::fake()->image('huge.jpg')->size(6000),
            ]);

        $response->assertStatus(422)
            ->assertJsonValidationErrors('image');
    }

    public function test_successful_upload_creates_diagnosis(): void
    {
        Queue::fake();
        Storage::fake('local');

        $user = $this->createAuthenticatedUser();

        $response = $this->actingAs($user, 'sanctum')
            ->postJson('/api/v1/diagnoses', [
                'image' => UploadedFile::fake()->image('leaf.jpg', 640, 480),
            ]);

        $response->assertStatus(202)
            ->assertJsonPath('success', true)
            ->assertJsonPath('message', 'Image uploaded and diagnosis started.');

        // Check diagnosis was created in DB
        $this->assertDatabaseHas('diagnoses', [
            'user_id' => $user->id,
            'status' => 'pending',
        ]);

        // Check image was saved
        $diagnosis = Diagnosis::first();
        $this->assertNotNull($diagnosis->image);

        // Check job was dispatched
        Queue::assertPushed(ProcessDiagnosisJob::class, function ($job) use ($diagnosis) {
            return $job->diagnosis->id === $diagnosis->id;
        });
    }

    // ======================================================
    // DIAGNOSIS STATUS ENDPOINT TESTS
    // ======================================================

    public function test_status_endpoint_returns_current_status(): void
    {
        $user = $this->createAuthenticatedUser();

        $diagnosis = $user->diagnoses()->create([
            'status' => 'processing',
        ]);

        $response = $this->actingAs($user, 'sanctum')
            ->getJson("/api/v1/diagnoses/{$diagnosis->id}/status");

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.status', 'processing');
    }

    public function test_status_endpoint_forbids_other_users(): void
    {
        $user = $this->createAuthenticatedUser();
        $otherUser = User::create([
            'name' => 'Other User',
            'email' => 'other@test.com',
            'password' => bcrypt('password123'),
        ]);

        $diagnosis = $user->diagnoses()->create([
            'status' => 'completed',
        ]);

        $response = $this->actingAs($otherUser, 'sanctum')
            ->getJson("/api/v1/diagnoses/{$diagnosis->id}/status");

        $response->assertStatus(403);
    }

    // ======================================================
    // DIAGNOSIS DETAIL ENDPOINT TESTS
    // ======================================================

    public function test_show_returns_full_diagnosis_with_relations(): void
    {
        $user = $this->createAuthenticatedUser();

        $diagnosis = $user->diagnoses()->create([
            'status' => 'completed',
            'disease_name' => 'Bercak Daun',
            'confidence_score' => 0.87,
            'ai_provider' => 'gemini',
            'ai_model_version' => 'gemini-2.0-flash',
            'limitations' => 'Analisis terbatas.',
        ]);

        $diagnosis->symptoms()->create([
            'number' => 1,
            'title' => 'Bercak Coklat',
            'description' => 'Bercak coklat di permukaan',
        ]);

        $diagnosis->actions()->create([
            'letter' => 'A',
            'title' => 'Pangkas',
            'description' => 'Pangkas daun terinfeksi',
        ]);

        $response = $this->actingAs($user, 'sanctum')
            ->getJson("/api/v1/diagnoses/{$diagnosis->id}");

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.disease_name', 'Bercak Daun')
            ->assertJsonPath('data.confidence_score', 0.87)
            ->assertJsonStructure([
                'data' => [
                    'id', 'status', 'disease_name', 'confidence_score',
                    'symptoms' => [['number', 'title', 'description']],
                    'actions' => [['letter', 'title', 'description']],
                ],
            ]);
    }

    // ======================================================
    // JOB PROCESSING TESTS
    // ======================================================

    public function test_job_processes_diagnosis_successfully(): void
    {
        Storage::fake('local');

        $user = $this->createAuthenticatedUser();

        // Create diagnosis with image
        $diagnosis = $user->diagnoses()->create([
            'status' => 'pending',
        ]);

        $fakeImage = UploadedFile::fake()->image('leaf.jpg', 640, 480);
        $fakeImagePath = 'diagnoses_images/test_leaf.jpg';
        Storage::put($fakeImagePath, $fakeImage->get());

        $diagnosis->image()->create([
            'path' => $fakeImagePath,
            'original_name' => 'test_leaf.jpg',
            'mime_type' => 'image/jpeg',
            'file_size' => 1024,
        ]);

        // Mock the AI service
        $mockResult = new AiDiagnosisResult(
            provider: 'gemini',
            modelVersion: 'gemini-2.0-flash',
            status: 'completed',
            confidenceScore: 0.88,
            diseaseName: 'Bercak Daun Cercospora',
            latinName: 'Cercospora capsici',
            category: 'Jamur',
            limitations: 'Analisis terbatas pada satu sisi daun.',
            treatmentNotes: 'Aplikasi fungisida.',
            symptoms: [
                ['number' => 1, 'title' => 'Bercak', 'description' => 'Bercak coklat'],
            ],
            actions: [
                ['letter' => 'A', 'title' => 'Pangkas', 'description' => 'Pangkas daun sakit'],
            ]
        );

        $mockService = Mockery::mock(AiDiagnosisServiceInterface::class);
        $mockService->shouldReceive('analyze')
            ->once()
            ->andReturn($mockResult);

        $this->app->instance(AiDiagnosisServiceInterface::class, $mockService);

        // Run the job (sync since QUEUE_CONNECTION=sync in tests)
        ProcessDiagnosisJob::dispatchSync($diagnosis);

        // Refresh from DB
        $diagnosis->refresh();

        $this->assertEquals('completed', $diagnosis->status);
        $this->assertEquals('gemini', $diagnosis->ai_provider);
        $this->assertEquals(0.88, (float) $diagnosis->confidence_score);
        $this->assertEquals('Bercak Daun Cercospora', $diagnosis->disease_name);
        $this->assertCount(1, $diagnosis->symptoms);
        $this->assertCount(1, $diagnosis->actions);
    }

    public function test_job_sets_failed_status_on_exception(): void
    {
        Storage::fake('local');

        $user = $this->createAuthenticatedUser();

        $diagnosis = $user->diagnoses()->create([
            'status' => 'pending',
        ]);

        $fakeImage = UploadedFile::fake()->image('leaf.jpg');
        $fakeImagePath = 'diagnoses_images/test_leaf.jpg';
        Storage::put($fakeImagePath, $fakeImage->get());

        $diagnosis->image()->create([
            'path' => $fakeImagePath,
            'original_name' => 'test_leaf.jpg',
            'mime_type' => 'image/jpeg',
            'file_size' => 1024,
        ]);

        // Mock the AI service to throw exception
        $mockService = Mockery::mock(AiDiagnosisServiceInterface::class);
        $mockService->shouldReceive('analyze')
            ->once()
            ->andThrow(new \Exception('Service unavailable'));

        $this->app->instance(AiDiagnosisServiceInterface::class, $mockService);

        ProcessDiagnosisJob::dispatchSync($diagnosis);

        $diagnosis->refresh();
        $this->assertEquals('failed', $diagnosis->status);
    }

    public function test_job_handles_missing_image(): void
    {
        $user = $this->createAuthenticatedUser();

        $diagnosis = $user->diagnoses()->create([
            'status' => 'pending',
        ]);

        // No image attached — should handle gracefully
        ProcessDiagnosisJob::dispatchSync($diagnosis);

        $diagnosis->refresh();
        $this->assertEquals('failed', $diagnosis->status);
    }

    // ======================================================
    // DIAGNOSIS LIST ENDPOINT TESTS
    // ======================================================

    public function test_index_returns_paginated_diagnoses(): void
    {
        $user = $this->createAuthenticatedUser();

        // Create 3 diagnoses
        for ($i = 0; $i < 3; $i++) {
            $user->diagnoses()->create([
                'status' => 'completed',
                'disease_name' => "Disease $i",
            ]);
        }

        $response = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/diagnoses');

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonCount(3, 'data.data');
    }

    public function test_index_filters_by_status(): void
    {
        $user = $this->createAuthenticatedUser();

        $user->diagnoses()->create(['status' => 'completed']);
        $user->diagnoses()->create(['status' => 'pending']);
        $user->diagnoses()->create(['status' => 'failed']);

        $response = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/diagnoses?status=completed');

        $response->assertStatus(200)
            ->assertJsonCount(1, 'data.data');
    }

    // ======================================================
    // VERIFICATION ENDPOINT TESTS
    // ======================================================

    public function test_verify_creates_verification_record(): void
    {
        $user = $this->createAuthenticatedUser();

        $diagnosis = $user->diagnoses()->create([
            'status' => 'completed',
        ]);

        $response = $this->actingAs($user, 'sanctum')
            ->postJson("/api/v1/diagnoses/{$diagnosis->id}/verify", [
                'status' => 'confirmed',
                'note' => 'Gejala sesuai di lapangan',
            ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true);

        $this->assertDatabaseHas('diagnosis_verifications', [
            'diagnosis_id' => $diagnosis->id,
            'user_id' => $user->id,
            'status' => 'confirmed',
        ]);
    }
}
