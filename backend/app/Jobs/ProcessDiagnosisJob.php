<?php

namespace App\Jobs;

use App\Models\Diagnosis;
use App\Models\DiagnosisImage;
use App\Services\AI\AiDiagnosisServiceInterface;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

class ProcessDiagnosisJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public $diagnosis;

    /**
     * The number of times the job may be attempted.
     */
    public int $tries = 2;

    /**
     * The maximum number of seconds the job can run before timing out.
     */
    public int $timeout = 120;

    /**
     * Create a new job instance.
     */
    public function __construct(Diagnosis $diagnosis)
    {
        $this->diagnosis = $diagnosis;
    }

    /**
     * Execute the job.
     */
    public function handle(AiDiagnosisServiceInterface $aiService): void
    {
        try {
            $this->diagnosis->update(['status' => 'processing']);

            // Get the image file
            $imageModel = $this->diagnosis->image;

            if (!$imageModel) {
                Log::error("Diagnosis {$this->diagnosis->id}: No image found");
                $this->diagnosis->update(['status' => 'failed']);
                return;
            }

            $imagePath = Storage::disk('public')->path($imageModel->path);
            if (!file_exists($imagePath)) {
                $imagePath = Storage::path($imageModel->path);
            }

            if (!file_exists($imagePath)) {
                Log::error("Diagnosis {$this->diagnosis->id}: Image file not found at {$imagePath}");
                $this->diagnosis->update(['status' => 'failed']);
                return;
            }

            // Create UploadedFile instance for the interface
            $file = new UploadedFile($imagePath, $imageModel->original_name);
            
            $context = [
                'crop_id' => $this->diagnosis->crop_id,
                'crop_name' => $this->diagnosis->crop?->name,
            ];
            if ($this->diagnosis->farm_block_id) {
                $latestTelemetry = \App\Models\SensorTelemetry::where('farm_block_id', $this->diagnosis->farm_block_id)
                    ->latest('measured_at')
                    ->first();
                if ($latestTelemetry) {
                    $context['leaf_moisture'] = $latestTelemetry->leaf_moisture;
                    $context['ambient_temp'] = $latestTelemetry->ambient_temp;
                    $context['air_humidity'] = $latestTelemetry->air_humidity;
                }
                if ($this->diagnosis->farmBlock) {
                    $context['block_name'] = $this->diagnosis->farmBlock->name;
                }
            }

            $startTime = microtime(true);
            $result = $aiService->analyze($file, $context);
            $processingTime = round((microtime(true) - $startTime) * 1000);

            // Update diagnosis with result
            $this->diagnosis->update([
                'status' => $result->status,
                'ai_model_version' => $result->modelVersion,
                'ai_provider' => $result->provider,
                'confidence_score' => $result->confidenceScore,
                'disease_name' => $result->diseaseName,
                'latin_name' => $result->latinName,
                'category' => $result->category,
                'limitations' => $result->limitations,
                'treatment_notes' => $result->treatmentNotes,
                'heatmap_coords' => $result->heatmapCoords,
                'detections' => $result->detections,
                'processing_time_ms' => $processingTime,
            ]);

            // Clear any existing symptoms/actions (in case of re-processing)
            $this->diagnosis->symptoms()->delete();
            $this->diagnosis->actions()->delete();

            // Save symptoms
            foreach ($result->symptoms as $symptom) {
                $this->diagnosis->symptoms()->create($symptom);
            }

            // Save actions
            foreach ($result->actions as $action) {
                $this->diagnosis->actions()->create($action);
            }

            Log::info("Diagnosis {$this->diagnosis->id} processed successfully.", [
                'provider' => $result->provider,
                'status' => $result->status,
                'confidence' => $result->confidenceScore,
                'processing_time_ms' => $processingTime,
            ]);

        } catch (\Exception $e) {
            Log::error("Failed processing diagnosis {$this->diagnosis->id}: " . $e->getMessage());
            $this->diagnosis->update(['status' => 'failed']);
        }
    }

    /**
     * Handle a job failure.
     * Ensures diagnosis never gets stuck in 'processing' status.
     */
    public function failed(?\Throwable $exception): void
    {
        Log::error("Diagnosis job permanently failed for {$this->diagnosis->id}", [
            'error' => $exception?->getMessage(),
        ]);

        $this->diagnosis->update(['status' => 'failed']);
    }
}
