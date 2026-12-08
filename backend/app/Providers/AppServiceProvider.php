<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;
use App\Services\AI\AiDiagnosisServiceInterface;
use App\Services\AI\MockAiDiagnosisService;
use App\Services\AI\GeminiAiDiagnosisService;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(AiDiagnosisServiceInterface::class, function ($app) {
            $driver = config('ai.driver', 'mock');

            if ($driver === 'gemini') {
                return new GeminiAiDiagnosisService();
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
