<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\FarmBlock;
use App\Models\SensorDevice;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class SensorDeviceController extends Controller
{
    public function index(Request $request)
    {
        $devices = SensorDevice::whereHas('block.farm', fn ($query) => $query->where('user_id', $request->user()->id))
            ->with('block:id,name,farm_id')->latest()->get();

        return response()->json(['success' => true, 'data' => $devices]);
    }

    public function store(Request $request)
    {
        $validated = $request->validate([
            'farm_block_id' => 'required|integer',
            'name' => 'required|string|max:120',
        ]);

        $block = FarmBlock::whereKey($validated['farm_block_id'])
            ->whereHas('farm', fn ($query) => $query->where('user_id', $request->user()->id))->firstOrFail();
        $secret = Str::random(64);
        $device = SensorDevice::create([
            'farm_block_id' => $block->id,
            'device_uid' => (string) Str::uuid(),
            'name' => $validated['name'],
            'token_hash' => hash('sha256', $secret),
        ]);

        return response()->json([
            'success' => true,
            'data' => $device,
            'device_token' => $secret,
            'message' => 'Simpan token ini pada perangkat; token hanya ditampilkan satu kali.',
        ], 201);
    }

    public function update(Request $request, SensorDevice $device)
    {
        abort_unless($device->block()->whereHas('farm', fn ($query) => $query->where('user_id', $request->user()->id))->exists(), 404);
        $device->update($request->validate(['name' => 'sometimes|required|string|max:120', 'enabled' => 'sometimes|required|boolean']));

        return response()->json(['success' => true, 'data' => $device]);
    }
}
