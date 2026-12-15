<?php

namespace App\Services;

use App\Models\Diagnosis;
use App\Models\SensorDevice;
use App\Models\SensorTelemetry;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class AiAgentService
{
    public function reply(
        User $user,
        string $message,
        ?int $diagnosisId = null,
        array $history = [],
        string $tone = 'petani'
    ): array {
        $context = $this->buildUserContext($user, $diagnosisId);
        $ragBundle = $this->retrieveAgronomyRag($message, $context['diagnosis']?->disease_name, $context['telemetries']->first());
        $context['rag_docs'] = $ragBundle['documents'] ?? [];
        $context['graph_facts'] = $ragBundle['graph']['facts'] ?? [];
        $context['graph_warnings'] = $ragBundle['graph']['warnings'] ?? [];
        $context['detected_diseases'] = $ragBundle['graph']['detected_diseases'] ?? [];

        $messages = $this->buildChatMessages($context, $message, $history, $tone);
        $primaryCode = $context['detected_diseases'][0] ?? null;

        foreach ($this->resolveLlmCandidates() as $cand) {
            try {
                $request = Http::timeout($cand['timeout'])->acceptJson();
                if (! empty($cand['api_key'])) {
                    $request = $request->withToken($cand['api_key']);
                }

                $response = $request->post($cand['endpoint'], [
                    'model' => $cand['model'],
                    'messages' => $messages,
                    'temperature' => 0.4,
                    'max_tokens' => 650,
                ]);

                if ($response->successful()) {
                    $replyText = data_get($response->json(), 'choices.0.message.content');
                    if (is_string($replyText) && trim($replyText) !== '') {
                        $safeReply = $this->applyAgronomyGuardrail(trim($replyText), $primaryCode);
                        return [
                            'reply' => $safeReply,
                            'mode' => $cand['mode'],
                            'model' => $cand['model'],
                            'context_used' => $this->summarizeContextFlags($context),
                            'suggestions' => $this->buildSuggestions($context),
                        ];
                    }
                }
            } catch (\Throwable $e) {
                Log::warning('AI Agent LLM candidate failed; trying next fallback.', [
                    'provider' => $cand['mode'],
                    'model' => $cand['model'],
                    'error' => $e->getMessage(),
                ]);
            }
        }

        return [
            'reply' => $this->buildLocalAgronomyResponse($message, $context, $tone),
            'mode' => 'local_knowledge',
            'model' => 'agrivision-agronomy-local',
            'context_used' => $this->summarizeContextFlags($context),
            'suggestions' => $this->buildSuggestions($context),
        ];
    }

    /**
     * Streams LLM tokens via callback($eventName, $payload) using SSE-compatible OpenAI streaming.
     * Tries fast cloud provider first (if configured), then falls back seamlessly to local Ollama.
     */
    public function streamReply(
        User $user,
        string $message,
        ?int $diagnosisId,
        array $history,
        string $tone,
        callable $emit
    ): void {
        $context = $this->buildUserContext($user, $diagnosisId);
        $ragBundle = $this->retrieveAgronomyRag($message, $context['diagnosis']?->disease_name, $context['telemetries']->first());
        $context['rag_docs'] = $ragBundle['documents'] ?? [];
        $context['graph_facts'] = $ragBundle['graph']['facts'] ?? [];
        $context['graph_warnings'] = $ragBundle['graph']['warnings'] ?? [];
        $context['detected_diseases'] = $ragBundle['graph']['detected_diseases'] ?? [];

        $messages = $this->buildChatMessages($context, $message, $history, $tone);
        $primaryCode = $context['detected_diseases'][0] ?? null;

        foreach ($this->resolveLlmCandidates() as $cand) {
            $fullText = '';
            $buffer = '';
            $streamOk = false;

            $ch = curl_init($cand['endpoint']);
            if ($ch === false) {
                continue;
            }

            $headers = [
                'Content-Type: application/json',
                'Accept: text/event-stream',
            ];
            if (! empty($cand['api_key'])) {
                $headers[] = 'Authorization: Bearer ' . $cand['api_key'];
            }

            $body = json_encode([
                'model' => $cand['model'],
                'messages' => $messages,
                'temperature' => 0.4,
                'max_tokens' => 650,
                'stream' => true,
            ]);

            curl_setopt_array($ch, [
                CURLOPT_POST => true,
                CURLOPT_POSTFIELDS => $body,
                CURLOPT_HTTPHEADER => $headers,
                CURLOPT_RETURNTRANSFER => false,
                CURLOPT_TIMEOUT => $cand['timeout'],
                CURLOPT_CONNECTTIMEOUT => 5,
                CURLOPT_WRITEFUNCTION => function ($curl, $chunk) use (&$buffer, &$fullText, &$streamOk, $emit) {
                    $buffer .= $chunk;
                    while (($pos = strpos($buffer, "\n")) !== false) {
                        $line = trim(substr($buffer, 0, $pos));
                        $buffer = substr($buffer, $pos + 1);
                        if (! str_starts_with($line, 'data:')) {
                            continue;
                        }
                        $dataStr = trim(substr($line, 5));
                        if ($dataStr === '' || $dataStr === '[DONE]') {
                            continue;
                        }
                        $json = json_decode($dataStr, true);
                        $delta = data_get($json, 'choices.0.delta.content');
                        if (is_string($delta) && $delta !== '') {
                            $streamOk = true;
                            $fullText .= $delta;
                            $emit('delta', ['delta' => $delta]);
                        }
                    }
                    return strlen($chunk);
                },
            ]);

            curl_exec($ch);
            $httpCode = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);

            if ($streamOk && $httpCode >= 200 && $httpCode < 300 && trim($fullText) !== '') {
                $safeReply = $this->applyAgronomyGuardrail(trim($fullText), $primaryCode);
                if ($safeReply !== trim($fullText)) {
                    $extra = substr($safeReply, strlen(trim($fullText)));
                    if ($extra !== '') {
                        $emit('delta', ['delta' => $extra]);
                    }
                }
                $emit('done', [
                    'reply' => $safeReply,
                    'mode' => $cand['mode'],
                    'model' => $cand['model'],
                    'context_used' => $this->summarizeContextFlags($context),
                    'suggestions' => $this->buildSuggestions($context),
                ]);
                return;
            }
        }

        $fallback = $this->buildLocalAgronomyResponse($message, $context, $tone);
        $emit('delta', ['delta' => $fallback]);
        $emit('done', [
            'reply' => $fallback,
            'mode' => 'local_knowledge',
            'model' => 'agrivision-agronomy-local',
            'context_used' => $this->summarizeContextFlags($context),
            'suggestions' => $this->buildSuggestions($context),
        ]);
    }

    protected function buildChatMessages(array $context, string $message, array $history, string $tone): array
    {
        $systemPrompt = $this->buildSystemPrompt($context, $tone);
        $messages = [['role' => 'system', 'content' => $systemPrompt]];

        foreach (array_slice($history, -8) as $item) {
            if (! empty($item['role']) && ! empty($item['content'])) {
                $role = in_array($item['role'], ['user', 'assistant'], true) ? $item['role'] : 'user';
                $messages[] = ['role' => $role, 'content' => (string) $item['content']];
            }
        }
        $messages[] = ['role' => 'user', 'content' => $message];
        return $messages;
    }

    protected function resolveLlmCandidates(): array
    {
        $candidates = [];

        // 1. Fast Cloud Hybrid Candidate (optional: Groq / Gemini / OpenAI-compatible when online)
        $cloudUrl = (string) config('services.ai_agent.cloud_api_url', '');
        $cloudKey = (string) config('services.ai_agent.cloud_api_key', '');
        $cloudModel = (string) config('services.ai_agent.cloud_model', '');
        if ($cloudUrl !== '' && $cloudKey !== '' && $cloudModel !== '') {
            $ep = rtrim($cloudUrl, '/');
            if (! str_ends_with($ep, '/chat/completions')) {
                $ep .= '/chat/completions';
            }
            $candidates[] = [
                'mode' => 'llm_cloud',
                'endpoint' => $ep,
                'api_key' => $cloudKey,
                'model' => $cloudModel,
                'timeout' => (int) config('services.ai_agent.cloud_timeout', 15),
            ];
        }

        // 2. Primary Local Ollama Candidate (always works 100% offline)
        $provider = (string) config('services.ai_agent.provider', 'local');
        $apiUrl = (string) config('services.ai_agent.api_url', '');
        $apiKey = (string) config('services.ai_agent.api_key', '');
        $model = (string) config('services.ai_agent.model', 'agrivision-agronomy-local');
        if ($apiUrl !== '' && ($provider === 'ollama' || $apiKey !== '')) {
            $ep = rtrim($apiUrl, '/');
            if (! str_ends_with($ep, '/chat/completions')) {
                $ep .= '/chat/completions';
            }
            $candidates[] = [
                'mode' => 'llm',
                'endpoint' => $ep,
                'api_key' => $apiKey,
                'model' => $model,
                'timeout' => (int) config('services.ai_agent.timeout', 120),
            ];
        }

        return $candidates;
    }

    public function suggestions(User $user, ?int $diagnosisId = null): array
    {
        $context = $this->buildUserContext($user, $diagnosisId);

        return $this->buildSuggestions($context);
    }

    protected function buildUserContext(User $user, ?int $diagnosisId = null): array
    {
        $farm = $user->farms()->with('blocks')->first();

        $diagnosisQuery = $user->diagnoses()->with(['symptoms', 'actions', 'farmBlock', 'crop']);
        $diagnosis = $diagnosisId
            ? ((clone $diagnosisQuery)->whereKey($diagnosisId)->first()
                ?? Diagnosis::with(['symptoms', 'actions', 'farmBlock', 'crop'])
                    ->whereKey($diagnosisId)
                    ->first())
            : ($diagnosisQuery->latest()->first()
                ?? Diagnosis::with(['symptoms', 'actions', 'farmBlock', 'crop'])
                    ->latest()
                    ->first());

        $devices = SensorDevice::whereHas('block.farm', fn ($q) => $q->where('user_id', $user->id))
            ->with('block:id,name')
            ->get();

        $latestTelemetries = SensorTelemetry::whereHas('block.farm', fn ($q) => $q->where('user_id', $user->id))
            ->with('block:id,name')
            ->latest('timestamp')
            ->limit(10)
            ->get();

        return [
            'user_name' => $user->name,
            'farm_name' => $farm?->name ?? $user->farm_name ?? 'Kebun Pengguna',
            'farm_location' => $farm?->location ?? $user->location ?? '-',
            'blocks' => $farm?->blocks?->pluck('name')->values()->all() ?? [],
            'diagnosis' => $diagnosis,
            'devices' => $devices,
            'telemetries' => $latestTelemetries,
        ];
    }

    protected function summarizeContextFlags(array $context): array
    {
        return [
            'has_diagnosis' => (bool) $context['diagnosis'],
            'diagnosis_disease' => $context['diagnosis']?->disease_name,
            'device_count' => $context['devices']->count(),
            'telemetry_count' => $context['telemetries']->count(),
        ];
    }

    protected function buildSystemPrompt(array $context, string $tone): string
    {
        $style = $tone === 'agronomis'
            ? 'Gunakan istilah agronomi teknis yang ringkas, terstruktur, dan berbasis bukti.'
            : 'Gunakan bahasa Indonesia yang ramah, jelas, dan mudah dipahami petani lapangan.';

        $diag = $context['diagnosis'];
        $diagConfidencePct = $diag && $diag->confidence_score !== null
            ? round((float) $diag->confidence_score * 100, 1)
            : 0;
        $diagText = $diag
            ? sprintf(
                'Diagnosis terakhir: status=%s, penyakit=%s (%s), confidence=%s%%, blok=%s.',
                $diag->status,
                $diag->disease_name ?? 'Belum teridentifikasi',
                $diag->latin_name ?? '-',
                $diagConfidencePct,
                $diag->farmBlock?->name ?? '-'
            )
            : 'Belum ada diagnosis tanaman.';

        $sensorLines = $context['telemetries']->take(5)->map(function ($t) {
            $blockName = $t->block?->name ?? '-';
            if (! empty($t->sensor_type) && $t->value !== null) {
                return sprintf(
                    '%s: %s %s (Blok %s, sumber %s)',
                    $t->sensor_type,
                    $t->value,
                    $t->unit ?? '',
                    $blockName,
                    $t->source ?? 'device'
                );
            }
            return sprintf(
                'Kelembapan daun=%s%%, Suhu=%s°C, RH=%s%% (Blok %s)',
                $t->leaf_moisture ?? '-',
                $t->ambient_temp ?? '-',
                $t->air_humidity ?? '-',
                $blockName
            );
        })->implode('; ');

        $ragLines = '';
        if (! empty($context['rag_docs'])) {
            $snippets = array_map(
                fn ($d) => '[' . ($d['title'] ?? 'Referensi') . ' | ' . ($d['source'] ?? 'SOP') . '] ' . mb_substr((string) ($d['text'] ?? ''), 0, 550),
                array_slice($context['rag_docs'], 0, 3)
            );
            $ragLines = "Referensi Pustaka Agronomi (RAG):\n" . implode("\n---\n", $snippets);
        }

        $graphLines = '';
        $graphItems = array_merge($context['graph_warnings'] ?? [], array_slice($context['graph_facts'] ?? [], 0, 5));
        if (! empty($graphItems)) {
            $graphLines = "Fakta & Larangan Klinis (GraphRAG):\n- " . implode("\n- ", $graphItems);
        }

        return implode("\n", array_filter([
            'Anda adalah AgriVision AI Agent, asisten agronomi cerdas untuk petani dan agronomis di Indonesia.',
            $style,
            'Utamakan konteks kebun pengguna, Fakta GraphRAG, dan Referensi Pustaka RAG di bawah ini jika relevan, lalu sertakan sumber singkatnya. Jika pertanyaan pengguna bersifat umum (misal budidaya, pupuk, hama, atau tanaman lain di luar data kebun), tetap jawab secara lengkap, praktis, dan membantu berdasarkan ilmu agronomi yang benar.',
            'ATURAN KESELAMATAN: Jangan pernah mengarang angka sensor kebun jika data sensor belum tersedia, dan wajib patuhi seluruh LARANGAN KLINIS pada GraphRAG (misal jangan sarankan fungisida untuk virus Tungro atau bakteri BLB).',
            'Jika gejala berat atau meragukan, sarankan verifikasi dengan Petugas Penyuluh Lapangan (PPL).',
            'Konteks Kebun: ' . $context['farm_name'] . ' (' . $context['farm_location'] . ').',
            $diagText,
            'Pembacaan Sensor Terbaru: ' . ($sensorLines ?: 'Belum ada data sensor IoT.'),
            $graphLines,
            $ragLines,
        ]));
    }

    protected function retrieveAgronomyRag(string $query, ?string $diseaseName = null, $latestTelemetry = null): array
    {
        $predictUrl = (string) config('ai.yolo_cv.url', 'http://127.0.0.1:8001/predict');
        $ragUrl = preg_replace('#/predict$#', '/rag/query', rtrim($predictUrl, '/'));

        $telemetryPayload = null;
        if ($latestTelemetry) {
            $telemetryPayload = [
                'leaf_moisture' => $latestTelemetry->leaf_moisture,
                'ambient_temp' => $latestTelemetry->ambient_temp,
                'air_humidity' => $latestTelemetry->air_humidity,
            ];
        }

        try {
            $resp = Http::timeout(6)->acceptJson()->post($ragUrl, [
                'query' => trim($query . ' ' . ($diseaseName ?? '')),
                'telemetry' => $telemetryPayload,
                'top_k' => 3,
            ]);
            if ($resp->successful()) {
                return (array) $resp->json();
            }
        } catch (\Throwable $e) {
            Log::debug('Local RAG query skipped: ' . $e->getMessage());
        }

        return ['documents' => [], 'graph' => ['facts' => [], 'warnings' => [], 'detected_diseases' => []]];
    }

    protected function applyAgronomyGuardrail(string $replyText, ?string $diseaseCode = null): string
    {
        if (! $diseaseCode) {
            return $replyText;
        }
        $predictUrl = (string) config('ai.yolo_cv.url', 'http://127.0.0.1:8001/predict');
        $guardUrl = preg_replace('#/predict$#', '/rag/guardrail', rtrim($predictUrl, '/'));

        try {
            $resp = Http::timeout(3)->acceptJson()->post($guardUrl, [
                'text' => $replyText,
                'disease_code' => $diseaseCode,
            ]);
            if ($resp->successful()) {
                $sanitized = data_get($resp->json(), 'sanitized_text');
                if (is_string($sanitized) && trim($sanitized) !== '') {
                    return trim($sanitized);
                }
            }
        } catch (\Throwable $e) {
            Log::debug('Agronomy guardrail check skipped: ' . $e->getMessage());
        }

        return $replyText;
    }

    protected function buildLocalAgronomyResponse(string $message, array $context, string $tone): string
    {
        $q = mb_strtolower($message);
        $diag = $context['diagnosis'];
        $telemetries = $context['telemetries'];
        $devices = $context['devices'];

        if (str_contains($q, 'scan') || str_contains($q, 'diagnosis') || str_contains($q, 'penyakit') || str_contains($q, 'hasil')) {
            if (! $diag) {
                return "Saat ini belum ada data hasil analisis AI pada akun Anda.\n\nLangkah yang bisa dilakukan:\n1. Buka menu **Analisis AI > Scan Daun**.\n2. Ambil foto 1 lembar daun yang menunjukkan bercak atau perubahan warna secara fokus dan terang.\n3. Setelah hasil keluar, tanyakan kembali kepada saya untuk penjelasan gejala dan panduan jurnal terkait.";
            }

            $disease = $diag->disease_name ?: 'Belum teridentifikasi';
            $conf = $diag->confidence_score !== null ? round((float) $diag->confidence_score * 100) . '%' : 'belum tersedia';
            $actions = $diag->actions->pluck('description')->filter()->take(3)->values()->all();
            $actionText = ! empty($actions)
                ? "\n\n**Langkah Penanganan yang Disarankan:**\n- " . implode("\n- ", $actions)
                : "\n\n**Langkah Awal:** Pisahkan/pangkas daun yang terinfeksi berat, jaga sirkulasi udara antar tajuk, dan pantau kelembaban daun melalui sensor IoT.";

            return "Berdasarkan hasil analisis AI terbaru Anda (**{$disease}**, tingkat keyakinan **{$conf}**, status: `{$diag->status}`):\n\n- **Blok Lahan:** " . ($diag->farmBlock?->name ?? 'Belum ditentukan')
                . "\n- **Catatan Model:** " . ($diag->limitations ?: 'Gunakan hasil ini sebagai skrining awal dan verifikasi kondisi fisik di lapangan.')
                . $actionText
                . "\n\nAnda juga dapat membuka tab **Edukasi & Jurnal** untuk membaca referensi ilmiah yang relevan dengan kondisi ini.";
        }

        if (str_contains($q, 'sensor') || str_contains($q, 'iot') || str_contains($q, 'kelembaban') || str_contains($q, 'suhu') || str_contains($q, 'lapangan')) {
            if ($telemetries->isEmpty()) {
                $deviceCount = $devices->count();
                return "Belum ada pembacaan telemetri IoT yang masuk untuk kebun **{$context['farm_name']}** (terdaftar {$deviceCount} perangkat).\n\nPastikan perangkat IoT aktif di menu **Kondisi Lapangan** atau **Pengaturan > Perangkat IoT**, atau unggah data CSV/JSON untuk melihat grafik tren lingkungan.";
            }

            $lines = $telemetries->take(5)->map(function ($t) {
                $block = $t->block?->name ?? '-';
                $src = $t->source === 'device' ? 'IoT Langsung' : ($t->source ?? 'import');
                if (! empty($t->sensor_type) && $t->value !== null) {
                    return "- **{$t->sensor_type}** (Blok {$block}): **{$t->value} {$t->unit}** [{$src}]";
                }
                return "- **Iklim Mikro** (Blok {$block}): Kelembapan daun **{$t->leaf_moisture}%**, Suhu **{$t->ambient_temp}°C**, RH **{$t->air_humidity}%**";
            })->implode("\n");

            return "Berikut ringkasan pembacaan kondisi lapangan terbaru untuk **{$context['farm_name']}**:\n\n{$lines}\n\n**Interpretasi Agronomi:**\n- Kelembaban daun atau udara yang tinggi (>80%) dalam waktu lama meningkatkan risiko infeksi jamur/bakteri.\n- Pastikan drainase dan jarak tanam mendukung pengeringan embun pagi lebih cepat.";
        }

        if (str_contains($q, 'jurnal') || str_contains($q, 'edukasi') || str_contains($q, 'riset') || str_contains($q, 'referensi')) {
            $topic = $diag?->disease_name ? "terkait **{$diag->disease_name}**" : 'seputar pengendalian penyakit tanaman dan manajemen kelembaban mikro';
            return "Saya merekomendasikan Anda membuka halaman **Edukasi & Jurnal**. Di sana tersedia ringkasan jurnal {$topic}, lengkap dengan abstrak temuan, dosis/tindakan berbasis riset, dan studi kasus lapangan.\n\nJika ingin, sebutkan nama penyakit atau gejala yang Anda lihat agar saya bantu merangkum poin penanganannya.";
        }

        $greeting = $tone === 'agronomis'
            ? "Halo, saya Asisten Agronomi AgriVision (Mode Pengetahuan Lokal)."
            : "Halo {$context['user_name']}, saya Asisten AI AgriVision.";

        return "{$greeting}\n\nSaya dapat membantu Anda untuk:\n1. **Menjelaskan hasil Analisis AI** (gejala, tingkat keyakinan, dan tindakan awal).\n2. **Membaca kondisi lapangan IoT** (kelembaban daun, suhu, kelembaban udara, dan risiko penyakit).\n3. **Menghubungkan dengan Jurnal Edukasi** yang relevan dengan kondisi kebun Anda.\n\nSilakan ketik pertanyaan spesifik atau pilih salah satu tombol saran di bawah.";
    }

    protected function buildSuggestions(array $context): array
    {
        $suggestions = [];
        if ($context['diagnosis']) {
            $disease = $context['diagnosis']->disease_name ?: 'scan terakhir';
            $suggestions[] = "Jelaskan hasil analisis {$disease} dan langkah penanganannya";
            $suggestions[] = "Jurnal apa yang relevan dengan {$disease}?";
        } else {
            $suggestions[] = 'Bagaimana cara mengambil foto daun agar analisis AI akurat?';
        }

        if ($context['telemetries']->isNotEmpty()) {
            $suggestions[] = 'Evaluasi kondisi sensor IoT lapangan terbaru saya';
        } else {
            $suggestions[] = 'Bagaimana cara menghubungkan perangkat IoT ke blok kebun?';
        }

        $suggestions[] = 'Tips mencegah penyebaran bercak daun saat musim hujan';

        return array_slice($suggestions, 0, 4);
    }
}
