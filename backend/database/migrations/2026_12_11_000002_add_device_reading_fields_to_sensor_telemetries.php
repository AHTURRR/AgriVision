<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sensor_telemetries', function (Blueprint $table) {
            // Keep this nullable integer without an SQLite table rebuild on existing deployments.
            $table->unsignedBigInteger('sensor_device_id')->nullable()->after('farm_block_id');
            $table->string('sensor_type')->nullable()->after('sensor_device_id');
            $table->decimal('value', 12, 4)->nullable()->after('sensor_type');
            $table->string('unit', 32)->nullable()->after('value');
            $table->string('source', 16)->default('legacy')->after('unit');
            $table->timestamp('received_at')->nullable()->after('timestamp');
            $table->index(['sensor_device_id', 'timestamp']);
            $table->index(['farm_block_id', 'sensor_type', 'timestamp']);
        });
    }

    public function down(): void
    {
        Schema::table('sensor_telemetries', function (Blueprint $table) {
            $table->dropIndex(['sensor_device_id', 'timestamp']);
            $table->dropIndex(['farm_block_id', 'sensor_type', 'timestamp']);
            $table->dropColumn(['sensor_device_id', 'sensor_type', 'value', 'unit', 'source', 'received_at']);
        });
    }
};
