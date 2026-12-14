<?php

namespace Database\Seeders;

use App\Models\Crop;
use Illuminate\Database\Seeder;

class CropSeeder extends Seeder
{
    public function run(): void
    {
        $crops = [
            [
                'name' => 'Padi',
                'latin_name' => 'Oryza sativa',
                'type' => 'Pangan (Prioritas YOLO v1)',
            ],
            [
                'name' => 'Cabai',
                'latin_name' => 'Capsicum annuum',
                'type' => 'Hortikultura (Fase 2)',
            ],
        ];

        foreach ($crops as $crop) {
            Crop::firstOrCreate(['name' => $crop['name']], $crop);
        }
    }
}
