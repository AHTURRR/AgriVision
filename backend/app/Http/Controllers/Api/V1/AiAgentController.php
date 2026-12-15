<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AiAgentService;
use Illuminate\Http\Request;

class AiAgentController extends Controller
{
    public function __construct(protected AiAgentService $agentService)
    {
    }

    protected function resolveUser(Request $request): User
    {
        return $request->user('sanctum')
            ?? $request->user()
            ?? User::firstOrCreate(
                ['email' => 'demo@agrivision.test'],
                ['name' => 'Demo Farmer', 'password' => bcrypt('password')]
            );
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
            user: $this->resolveUser($request),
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

    public function chatStream(Request $request)
    {
        $validated = $request->validate([
            'message' => 'required|string|max:2000',
            'diagnosis_id' => 'nullable|integer',
            'preferred_tone' => 'nullable|in:petani,agronomis',
            'history' => 'nullable|array|max:12',
            'history.*.role' => 'required_with:history|in:user,assistant',
            'history.*.content' => 'required_with:history|string|max:2000',
        ]);

        $user = $this->resolveUser($request);

        return response()->stream(function () use ($user, $validated) {
            if (ob_get_level() > 0) {
                @ob_end_clean();
            }
            $this->agentService->streamReply(
                user: $user,
                message: $validated['message'],
                diagnosisId: $validated['diagnosis_id'] ?? null,
                history: $validated['history'] ?? [],
                tone: $validated['preferred_tone'] ?? 'petani',
                emit: function (string $event, array $payload) {
                    echo "event: {$event}\n";
                    echo 'data: ' . json_encode($payload, JSON_UNESCAPED_UNICODE) . "\n\n";
                    if (ob_get_level() > 0) {
                        @ob_flush();
                    }
                    flush();
                },
            );
        }, 200, [
            'Content-Type' => 'text/event-stream',
            'Cache-Control' => 'no-cache',
            'Connection' => 'keep-alive',
            'X-Accel-Buffering' => 'no',
        ]);
    }

    public function suggestions(Request $request)
    {
        $diagnosisId = $request->integer('diagnosis_id') ?: null;

        return response()->json([
            'success' => true,
            'data' => $this->agentService->suggestions($this->resolveUser($request), $diagnosisId),
        ]);
    }
}
