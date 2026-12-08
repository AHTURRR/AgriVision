<?php

return [

    /*
    |--------------------------------------------------------------------------
    | AI Diagnosis Driver
    |--------------------------------------------------------------------------
    |
    | Supported: "mock", "gemini"
    |
    | Set to "gemini" to use the Google Gemini API for plant disease diagnosis.
    | Set to "mock" to use the mock service (for testing/development).
    |
    */

    'driver' => env('AI_DRIVER', 'mock'),

    /*
    |--------------------------------------------------------------------------
    | Google Gemini Configuration
    |--------------------------------------------------------------------------
    */

    'gemini' => [
        'api_key' => env('GEMINI_API_KEY', ''),
        'model' => env('GEMINI_MODEL', 'gemini-2.0-flash'),
        'base_url' => env('GEMINI_BASE_URL', 'https://generativelanguage.googleapis.com/v1beta'),
        'timeout' => (int) env('GEMINI_TIMEOUT', 60),
        'retry_times' => (int) env('GEMINI_RETRY_TIMES', 2),
        'retry_sleep_ms' => (int) env('GEMINI_RETRY_SLEEP_MS', 1000),
    ],

];
