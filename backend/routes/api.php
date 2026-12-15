<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Api\V1\AiAgentController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\FarmController;
use App\Http\Controllers\Api\V1\FarmBlockController;
use App\Http\Controllers\Api\V1\DiagnosisController;
use App\Http\Controllers\Api\V1\EducationController;
use App\Http\Controllers\Api\V1\SensorDeviceController;
use App\Http\Controllers\Api\V1\TelemetryController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\CropController;

Route::prefix('v1')->group(function () {
    // Auth Routes
    Route::prefix('auth')->group(function () {
        Route::post('/register', [AuthController::class, 'register']);
        Route::post('/login', [AuthController::class, 'login']);
        
        Route::middleware('auth:sanctum')->group(function () {
            Route::get('/me', [AuthController::class, 'me']);
            Route::post('/logout', [AuthController::class, 'logout']);
        });
    });

    // Farm & Blocks
    Route::middleware('auth:sanctum')->group(function () {
        Route::get('/farm', [FarmController::class, 'index']);
        Route::put('/farm', [FarmController::class, 'update']);
        Route::apiResource('farm/blocks', FarmBlockController::class);
        
        // Telemetry & IoT Devices
        Route::get('/telemetry', [TelemetryController::class, 'index']);
        Route::get('/telemetry/latest', [TelemetryController::class, 'latest']);
        Route::post('/telemetry/import', [TelemetryController::class, 'import'])->middleware('throttle:20,1');
        Route::get('/devices', [SensorDeviceController::class, 'index']);
        Route::post('/devices', [SensorDeviceController::class, 'store'])->middleware('throttle:10,1');
        Route::patch('/devices/{device}', [SensorDeviceController::class, 'update']);

        // Dashboard
        Route::get('/dashboard', [DashboardController::class, 'summary']);
    });

    // AI Agent / LLM Assistant (supports authenticated user + demo fallback for public diagnosis pages)
    Route::post('/agent/chat', [AiAgentController::class, 'chat'])->middleware('throttle:30,1');
    Route::post('/agent/chat/stream', [AiAgentController::class, 'chatStream'])->middleware('throttle:30,1');
    Route::get('/agent/suggestions', [AiAgentController::class, 'suggestions']);

    // IoT Device Telemetry Ingest (device token auth)
    Route::post('/telemetry/ingest', [TelemetryController::class, 'ingest'])->middleware('throttle:120,1');

    // Diagnoses (Temporarily public for AI API testing)
    Route::get('/diagnoses', [DiagnosisController::class, 'index']);
    Route::post('/diagnoses', [DiagnosisController::class, 'store']);
    Route::get('/diagnoses/{diagnosis}', [DiagnosisController::class, 'show']);
    Route::get('/diagnoses/{diagnosis}/status', [DiagnosisController::class, 'status']);
    Route::post('/diagnoses/{diagnosis}/verify', [DiagnosisController::class, 'verify']);

    // Education (Public for now, or under auth)
    Route::get('/education', [EducationController::class, 'index']);
    Route::get('/education/{module}', [EducationController::class, 'show']);

    // Crops
    Route::get('/crops', [CropController::class, 'index']);

    // We will add more routes here
});
