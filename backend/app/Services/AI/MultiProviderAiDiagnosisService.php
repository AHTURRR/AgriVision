<?php

namespace App\Services\AI;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Log;

class MultiProviderAiDiagnosisService implements AiDiagnosisServiceInterface
{
    /**
     * @var AiDiagnosisServiceInterface[]
     */
    protected array $drivers = [];
    protected string $mode; // 'fallback' or 'consensus'

    public function __construct(array $drivers = [], string $mode = 'fallback')
    {
        $this->drivers = $drivers;
        $this->mode = $mode;
    }

    public function analyze(UploadedFile $image, array $context = []): AiDiagnosisResult
    {
        if (empty($this->drivers)) {
            Log::warning('MultiProviderDiagnosis: No drivers provided, using default fallback sequence.');
            $this->drivers = [
                new GeminiAiDiagnosisService(),
                new NineRouterAiDiagnosisService(),
                new MockAiDiagnosisService(),
            ];
        }

        if ($this->mode === 'consensus') {
            return $this->analyzeConsensus($image, $context);
        }

        return $this->analyzeFallback($image, $context);
    }

    /**
     * Automatic Failover / Fallback Chain Mode
     * Tries each driver sequentially until one succeeds.
     */
    protected function analyzeFallback(UploadedFile $image, array $context): AiDiagnosisResult
    {
        $lastErrorResult = null;

        foreach ($this->drivers as $index => $driver) {
            $classBasename = class_basename($driver);
            Log::info("MultiProviderDiagnosis: Attempting driver #{$index} [{$classBasename}]...");

            try {
                $result = $driver->analyze($image, $context);

                if ($result->status !== 'failed') {
                    Log::info("MultiProviderDiagnosis: Driver #{$index} [{$classBasename}] succeeded with status '{$result->status}'.");
                    return $result;
                }

                Log::warning("MultiProviderDiagnosis: Driver #{$index} [{$classBasename}] failed: {$result->limitations}");
                $lastErrorResult = $result;
            } catch (\Exception $e) {
                Log::error("MultiProviderDiagnosis: Driver #{$index} [{$classBasename}] threw exception: {$e->getMessage()}");
            }
        }

        return $lastErrorResult ?? new AiDiagnosisResult(
            provider: 'multi-provider',
            modelVersion: 'fallback-v1',
            status: 'failed',
            confidenceScore: 0.0,
            diseaseName: 'Diagnosis Gagal',
            limitations: 'Semua provider AI yang dikonfigurasi mengalami gangguan temporer.'
        );
    }

    /**
     * Parallel Multi-Provider Consensus Mode
     * Queries multiple drivers and selects the diagnosis with the highest confidence score.
     */
    protected function analyzeConsensus(UploadedFile $image, array $context): AiDiagnosisResult
    {
        $results = [];

        foreach ($this->drivers as $driver) {
            try {
                $res = $driver->analyze($image, $context);
                if ($res->status !== 'failed') {
                    $results[] = $res;
                }
            } catch (\Exception $e) {
                Log::error("MultiProviderDiagnosis Consensus Exception: " . $e->getMessage());
            }
        }

        if (empty($results)) {
            return $this->analyzeFallback($image, $context);
        }

        // Sort results by confidence score descending
        usort($results, fn($a, $b) => $b->confidenceScore <=> $a->confidenceScore);

        $bestResult = $results[0];
        $bestResult->provider .= ' (Consensus Ensemble of ' . count($results) . ' providers)';

        return $bestResult;
    }
}
