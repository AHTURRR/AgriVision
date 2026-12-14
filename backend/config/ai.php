<?php

return [

    /*
    |--------------------------------------------------------------------------
    | AI Diagnosis Driver
    |--------------------------------------------------------------------------
    |
    | Supported: "mock", "gemini", "ninerouter", "yolo_cv", "multiprovider"
    |
    | - "gemini": Direct Google Gemini API
    | - "ninerouter": 9Router / OpenRouter Gateway (OpenAI Compatible)
    | - "yolo_cv": Self-hosted Computer Vision YOLO Microservice (FastAPI)
    | - "multiprovider": Auto-failover & multi-provider fallback chain
    | - "mock": Mock service for development/testing
    |
    */

    'driver' => env('AI_DRIVER', 'multiprovider'),

    /*
    |--------------------------------------------------------------------------
    | Google Gemini Configuration
    |--------------------------------------------------------------------------
    */

    'gemini' => [
        'api_key' => env('GEMINI_API_KEY', ''),
        'model' => env('GEMINI_MODEL', 'gemini-3.5-flash'),
        'base_url' => env('GEMINI_BASE_URL', 'https://generativelanguage.googleapis.com/v1beta'),
        'timeout' => (int) env('GEMINI_TIMEOUT', 60),
        'retry_times' => (int) env('GEMINI_RETRY_TIMES', 2),
        'retry_sleep_ms' => (int) env('GEMINI_RETRY_SLEEP_MS', 1000),
    ],

    /*
    |--------------------------------------------------------------------------
    | 9Router / OpenRouter AI Gateway Configuration
    |--------------------------------------------------------------------------
    */

    'ninerouter' => [
        'api_key' => env('NINEROUTER_API_KEY', env('OPENROUTER_API_KEY', '')),
        'model' => env('NINEROUTER_MODEL', 'google/gemini-2.5-flash'),
        'base_url' => env('NINEROUTER_BASE_URL', 'https://api.9router.com/v1'),
        'timeout' => (int) env('NINEROUTER_TIMEOUT', 60),
    ],

    /*
    |--------------------------------------------------------------------------
    | Custom Computer Vision (YOLO FastAPI) Configuration
    |--------------------------------------------------------------------------
    */

    'yolo_cv' => [
        'enabled' => filter_var(env('YOLO_CV_ENABLED', true), FILTER_VALIDATE_BOOLEAN),
        'url' => env('YOLO_CV_URL', 'http://127.0.0.1:8001/predict'),
        'timeout' => (int) env('YOLO_CV_TIMEOUT', 30),
    ],

];
