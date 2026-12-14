<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\FarmBlock;
use App\Models\SensorDevice;
use App\Models\SensorTelemetry;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;

class TelemetryController extends Controller
{
    public function index(Request $request)
    {
        $validated = $request->validate([
            'block_id' => 'nullable|integer',
            'from' => 'nullable|date',
            'to' => 'nullable|date',
            'per_page' => 'nullable|integer|min:1|max:100',
        ]);

        if (! empty($validated['from']) && ! empty($validated['to']) && Carbon::parse($validated['from'])->greaterThan(Carbon::parse($validated['to']))) {
            return response()->json(['success' => false, 'message' => 'Parameter from harus lebih awal dari to.'], 422);
        }

        $query = SensorTelemetry::whereHas('block.farm', fn ($q) => $q->where('user_id', $request->user()->id))
            ->when($validated['block_id'] ?? null, fn ($q, $id) => $q->where('farm_block_id', $id))
            ->with(['device:id,device_uid,name,last_seen_at', 'block:id,name'])
            ->orderBy('timestamp', 'desc');

        if (! empty($validated['from'])) {
            $query->where('timestamp', '>=', $validated['from']);
        }

        if (! empty($validated['to'])) {
            $query->where('timestamp', '<=', $validated['to']);
        }

        $telemetry = $query->paginate($validated['per_page'] ?? 30);

        return response()->json([
            'success' => true,
            'data' => $telemetry,
        ]);
    }

    public function latest(Request $request)
    {
        $validated = $request->validate([
            'block_id' => 'required|integer',
        ]);

        $latest = SensorTelemetry::where('farm_block_id', $validated['block_id'])
            ->whereHas('block.farm', fn ($q) => $q->where('user_id', $request->user()->id))
            ->with(['device:id,device_uid,name,last_seen_at', 'block:id,name'])
            ->orderBy('timestamp', 'desc')
            ->first();

        return response()->json([
            'success' => true,
            'data' => $latest,
        ]);
    }

    /** HTTP intake contract; the physical device protocol and sensor ranges still need confirmation. */
    public function ingest(Request $request)
    {
        $deviceUid = $request->input('device_id');
        $secret = $request->header('X-Device-Token');
        $device = SensorDevice::where('device_uid', $deviceUid)->where('enabled', true)->first();
        if (! $device || ! $secret || ! hash_equals($device->token_hash, hash('sha256', $secret))) {
            Log::notice('Rejected telemetry from unregistered device', ['device_id' => $deviceUid]);

            return response()->json(['success' => false, 'message' => 'Perangkat tidak terdaftar atau token tidak valid.'], 401);
        }

        $validated = $request->validate([
            'device_id' => 'required|uuid',
            'readings' => 'required|array|min:1|max:100',
            'readings.*.sensor_type' => ['required', 'string', 'max:64', 'regex:/^[a-zA-Z][a-zA-Z0-9_.-]*$/'],
            'readings.*.value' => 'required|numeric|between:-1000000,1000000',
            'readings.*.unit' => 'required|string|max:32',
            'readings.*.measured_at' => 'required|date',
        ]);

        $now = now();
        foreach ($validated['readings'] as $reading) {
            $measuredAt = Carbon::parse($reading['measured_at']);
            if ($measuredAt->greaterThan($now->copy()->addMinutes(5)) || $measuredAt->lessThan($now->copy()->subDays(7))) {
                return response()->json(['success' => false, 'message' => 'Waktu pengukuran di luar rentang yang diterima (7 hari ke belakang hingga 5 menit ke depan).'], 422);
            }
        }

        $rows = collect($validated['readings'])->map(fn ($reading) => [
            'farm_block_id' => $device->farm_block_id,
            'sensor_device_id' => $device->id,
            'sensor_type' => $reading['sensor_type'],
            'value' => $reading['value'],
            'unit' => $reading['unit'],
            'timestamp' => Carbon::parse($reading['measured_at']),
            'received_at' => $now,
            'source' => 'device',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        SensorTelemetry::insert($rows->all());
        $device->update(['last_seen_at' => $now]);
        Log::info('Telemetry batch accepted', ['device_id' => $device->device_uid, 'count' => $rows->count()]);

        return response()->json(['success' => true, 'accepted' => $rows->count()], 202);
    }

    public function import(Request $request)
    {
        $validated = $request->validate([
            'block_id' => 'required|integer',
            'readings' => 'required|array|min:1|max:5000',
            'readings.*.sensor_type' => 'required|string|max:64',
            'readings.*.value' => 'required|numeric|between:-1000000,1000000',
            'readings.*.unit' => 'required|string|max:32',
            'readings.*.measured_at' => 'required|date',
        ]);
        $block = FarmBlock::whereKey($validated['block_id'])
            ->whereHas('farm', fn ($q) => $q->where('user_id', $request->user()->id))->firstOrFail();
        $now = now();
        foreach ($validated['readings'] as $reading) {
            if (Carbon::parse($reading['measured_at'])->greaterThan($now->copy()->addMinutes(5))) {
                return response()->json(['success' => false, 'message' => 'Waktu pengukuran tidak boleh lebih dari 5 menit ke depan.'], 422);
            }
        }
        $rows = collect($validated['readings'])->map(fn ($reading) => [
            'farm_block_id' => $block->id, 'sensor_device_id' => null,
            'sensor_type' => $reading['sensor_type'], 'value' => $reading['value'], 'unit' => $reading['unit'],
            'timestamp' => Carbon::parse($reading['measured_at']), 'received_at' => $now, 'source' => 'import',
            'created_at' => $now, 'updated_at' => $now,
        ]);
        SensorTelemetry::insert($rows->all());
        Log::info('Telemetry import accepted', ['user_id' => $request->user()->id, 'block_id' => $block->id, 'count' => $rows->count()]);

        return response()->json(['success' => true, 'accepted' => $rows->count(), 'source' => 'import'], 201);
    }
}
