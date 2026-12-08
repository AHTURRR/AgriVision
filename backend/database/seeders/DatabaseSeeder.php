<?php

namespace Database\Seeders;

use App\Models\Crop;
use App\Models\EducationModule;
use App\Models\Farm;
use App\Models\FarmBlock;
use App\Models\SensorTelemetry;
use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        Model::unguard();

        $user = User::firstOrCreate(
            ['email' => 'turmudia946@gmail.com'],
            [
                'name' => 'Pak Sugiono',
                'password' => Hash::make('password123'),
                'role' => 'farmer',
                'location' => 'Kecamatan Temanggung, Jawa Tengah',
                'farm_name' => 'Kebun Cabai Subur Makmur',
            ]
        );

        $farm = Farm::firstOrCreate(
            ['user_id' => $user->id, 'name' => 'Kebun Cabai Subur Makmur'],
            [
                'location' => 'Kecamatan Temanggung, Jawa Tengah',
                'metadata' => ['elevation_m' => 650, 'irrigation' => 'drip'],
            ]
        );

        $blocks = [
            ['name' => 'Blok A (Utara)', 'area' => 0.45, 'description' => 'Bedengan cabai rawit fase generatif'],
            ['name' => 'Blok B (Tengah)', 'area' => 0.50, 'description' => 'Bedengan cabai rawit fokus pemantauan bercak daun'],
            ['name' => 'Blok C (Selatan)', 'area' => 0.40, 'description' => 'Bedengan bawang merah & rotasi lahan'],
            ['name' => 'Blok D (Barat)', 'area' => 0.35, 'description' => 'Bedengan uji varietas tahan penyakit'],
        ];

        $createdBlocks = [];
        foreach ($blocks as $blockData) {
            $createdBlocks[] = FarmBlock::firstOrCreate(
                ['farm_id' => $farm->id, 'name' => $blockData['name']],
                $blockData
            );
        }

        $crops = [
            ['name' => 'Cabai Rawit Merah', 'latin_name' => 'Capsicum frutescens', 'type' => 'Hortikultura'],
            ['name' => 'Padi Sawah', 'latin_name' => 'Oryza sativa', 'type' => 'Pangan'],
            ['name' => 'Jagung Manis', 'latin_name' => 'Zea mays', 'type' => 'Pangan'],
            ['name' => 'Bawang Merah', 'latin_name' => 'Allium cepa', 'type' => 'Hortikultura'],
        ];

        foreach ($crops as $crop) {
            Crop::firstOrCreate(['name' => $crop['name']], $crop);
        }

        $modules = [
            [
                'title' => 'Membaca Skor Keyakinan AI dengan Bijak',
                'summary' => 'Pahami arti persentase keyakinan AI dan kapan Anda perlu melakukan verifikasi fisik di bedengan.',
                'content' => json_encode([
                    'Skor keyakinan AI menunjukkan kemiripan pola visual pada foto terhadap dataset latih, bukan kepastian mutlak laboratorium.',
                    'Jika skor di bawah 70% atau status Ragu, ambil foto ulang dengan pencahayaan merata dan cek kondisi batang serta akar.',
                ]),
                'reading_time' => '3 menit',
                'category' => 'Literasi AI',
                'badge' => 'Wajib Baca',
                'badge_color' => 'emerald',
                'icon' => 'psychology',
                'tag' => 'Dasar AI',
                'tag_icon' => 'verified',
                'status' => 'published',
                'published_at' => now(),
            ],
            [
                'title' => 'Pengendalian Awal Bercak Daun Cercospora',
                'summary' => 'Langkah sanitasi daun terinfeksi dan pencegahan penyebaran spora jamur saat kelembapan tinggi.',
                'content' => json_encode([
                    'Petik daun yang memiliki bercak mata katak abu-abu dan masukkan ke wadah tertutup agar spora tidak menyebar tertiup angin.',
                    'Kurangi penyiraman dari atas tajuk pada sore hari dan prioritaskan agen hayati sebelum fungisida kimia.',
                ]),
                'reading_time' => '4 menit',
                'category' => 'Fitopatologi',
                'badge' => 'Populer',
                'badge_color' => 'amber',
                'icon' => 'eco',
                'tag' => 'Penyakit Jamur',
                'tag_icon' => 'spa',
                'status' => 'published',
                'published_at' => now(),
            ],
        ];

        foreach ($modules as $mod) {
            EducationModule::firstOrCreate(['title' => $mod['title']], $mod);
        }

        $primaryBlock = $createdBlocks[1] ?? $createdBlocks[0];
        if ($primaryBlock && SensorTelemetry::where('farm_block_id', $primaryBlock->id)->count() === 0) {
            for ($i = 5; $i >= 0; $i--) {
                SensorTelemetry::create([
                    'farm_block_id' => $primaryBlock->id,
                    'timestamp' => now()->subMinutes($i * 15),
                    'leaf_moisture' => 72 + ($i % 4) * 3,
                    'ambient_temp' => 28.0 + ($i % 3) * 0.6,
                    'light_index_lux' => 78 + ($i % 5) * 3,
                    'air_humidity' => 74 + ($i % 4) * 2,
                    'lesion_risk_score' => 58 + ($i % 4) * 5,
                ]);
            }
        }

        Model::reguard();
    }
}
