<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sensor_devices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('farm_block_id')->constrained()->cascadeOnDelete();
            $table->uuid('device_uid')->unique();
            $table->string('name');
            $table->string('token_hash', 64);
            $table->boolean('enabled')->default(true);
            $table->timestamp('last_seen_at')->nullable();
            $table->timestamps();
            $table->index(['farm_block_id', 'enabled']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sensor_devices');
    }
};
