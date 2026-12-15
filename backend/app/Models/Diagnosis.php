<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Diagnosis extends Model
{
    protected $guarded = [];

    protected $casts = [
        'confidence_score' => 'float',
        'processing_time_ms' => 'integer',
        'heatmap_coords' => 'array',
        'detections' => 'array',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function crop(): BelongsTo
    {
        return $this->belongsTo(Crop::class);
    }

    public function farmBlock(): BelongsTo
    {
        return $this->belongsTo(FarmBlock::class, 'farm_block_id');
    }

    public function image(): HasOne
    {
        return $this->hasOne(DiagnosisImage::class);
    }

    public function symptoms(): HasMany
    {
        return $this->hasMany(DiagnosisSymptom::class);
    }

    public function actions(): HasMany
    {
        return $this->hasMany(DiagnosisAction::class);
    }

    public function verifications(): HasMany
    {
        return $this->hasMany(DiagnosisVerification::class);
    }
}
