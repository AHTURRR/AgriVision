<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SensorDevice extends Model
{
    protected $guarded = ['token_hash'];

    protected $hidden = ['token_hash'];

    protected $casts = ['enabled' => 'boolean', 'last_seen_at' => 'datetime'];

    public function block(): BelongsTo
    {
        return $this->belongsTo(FarmBlock::class, 'farm_block_id');
    }

    public function telemetries(): HasMany
    {
        return $this->hasMany(SensorTelemetry::class, 'sensor_device_id');
    }
}
