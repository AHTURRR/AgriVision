<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\AiAgentService;
use Illuminate\Http\Request;

class AiAgentController extends Controller
{
    public function __construct(protected AiAgentService $agentService)
    {
    }

    public function chat(Request $request)
    {
        $validated = $request->validate([
            'message' => 'required|string|max:2000',
            'diagnosis_id' => 'nullable|integer',
            'preferred_tone' => 'nullable|in:petani,agronomis',
            'history' => 'nullable|array|max:12',
            'history.*.role' => 'required_with:history|in:user,assistant',
            'history.*.content' => 'required_with:history|string|max:2000',
        ]);

        $result = $this->agentService->reply(
            user: $request->user(),
            message: $validated['message'],
            diagnosisId: $validated['diagnosis_id'] ?? null,
            history: $validated['history'] ?? [],
            tone: $validated['preferred_tone'] ?? 'petani',
        );

        return response()->json([
            'success' => true,
            'data' => $result,
        ]);
    }

    public function suggestions(Request $request)
    {
        $diagnosisId = $request->integer('diagnosis_id') ?: null;

        return response()->json([
            'success' => true,
            'data' => $this->agentService->suggestions($request->user(), $diagnosisId),
        ]);
    }
}
