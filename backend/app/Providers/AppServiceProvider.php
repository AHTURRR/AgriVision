<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;
use App\Services\AI\AiDiagnosisServiceInterface;
use App\Services\AI\MockAiDiagnosisService;
use App\Services\AI\GeminiAiDiagnosisService;
use App\Services\AI\NineRouterAiDiagnosisService;
use App\Services\AI\MultiProviderAiDiagnosisService;
use App\Services\AI\YoloCvAiDiagnosisService;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(AiDiagnosisServiceInterface::class, function ($app) {
            $driver = config('ai.driver', 'multiprovider');

            if ($driver === 'yolo_cv') {
                return new YoloCvAiDiagnosisService();
            }

            if ($driver === 'gemini') {
                return new GeminiAiDiagnosisService();
            }

            if ($driver === 'ninerouter' || $driver === 'openrouter') {
                return new NineRouterAiDiagnosisService();
            }

            if ($driver === 'multiprovider') {
                // Auto-failover sequence: YOLO CV -> Gemini -> 9Router -> Mock
                $drivers = [];

                if (config('ai.yolo_cv.enabled') && config('ai.yolo_cv.url')) {
                    $drivers[] = new YoloCvAiDiagnosisService();
                }

                if (config('ai.gemini.api_key')) {
                    $drivers[] = new GeminiAiDiagnosisService();
                }

                if (config('ai.ninerouter.api_key')) {
                    $drivers[] = new NineRouterAiDiagnosisService();
                }

                // Fallback mock guarantee so application NEVER crashes
                $drivers[] = new MockAiDiagnosisService();

                return new MultiProviderAiDiagnosisService($drivers, 'fallback');
            }

            return new MockAiDiagnosisService();
        });
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        //
    }
}
