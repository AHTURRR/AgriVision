<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SensorTelemetry extends Model
{
    protected $guarded = [];

    protected $casts = [
        'timestamp' => 'datetime',
        'received_at' => 'datetime',
        'value' => 'float',
    ];

    public function block(): BelongsTo
    {
        return $this->belongsTo(FarmBlock::class, 'farm_block_id');
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(SensorDevice::class, 'sensor_device_id');
    }
}
