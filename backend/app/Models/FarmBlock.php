<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class FarmBlock extends Model
{
    protected $guarded = [];

    public function farm(): BelongsTo
    {
        return $this->belongsTo(Farm::class);
    }

    public function devices(): HasMany
    {
        return $this->hasMany(SensorDevice::class, 'farm_block_id');
    }

    public function telemetries(): HasMany
    {
        return $this->hasMany(SensorTelemetry::class, 'farm_block_id');
    }
}
