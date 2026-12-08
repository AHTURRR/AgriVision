<?php

namespace Database\Seeders;

use App\Models\EducationModule;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;

class EducationModuleSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $modules = [
            [
                'title' => 'Panduan Deteksi & Pengendalian Bercak Daun Cokelat Padi',
                'summary' => 'Bercak daun cokelat (Bipolaris oryzae) dapat menurunkan hasil panen padi hingga 40%. Pelajari teknik pencegahan dan rekomendasi sanitasi tanaman.',
                'content' => json_encode([
                    'Bercak daun cokelat disebabkan oleh jamur Bipolaris oryzae (Helminthosporium oryzae). Gejala awal ditandai dengan munculnya bercak berbentuk oval kecil berwarna cokelat di permukaan daun.',
                    'Patogen ini berkembang sangat pesat pada kondisi kelembapan udara >85% dan suhu berkisar 25-30°C, terutama pada lahan yang kekurangan hara Kalium (K).',
                    'Langkah pencegahan utama meliputi penggunaan benih tahan bersertifikat, penerapan jarak tanam Jajar Legowo untuk mengalirkan sirkulasi udara, serta aplikasi pupuk KCL secara berimbang.',
                    'Jika gejala meluas melebihi ambang ekonomi, lakukan sanitasi daun rontok serta semprotkan fungisida kontak berbahan aktif Mankozeb atau Tembaga Hidroksida sesuai dosis anjuran.'
                ]),
                'reading_time' => '4 min',
                'image' => 'https://images.unsplash.com/photo-1597848212624-a19eb35e2651?auto=format&fit=crop&w=600&q=80',
                'category' => 'Padi & Pangan',
                'badge' => 'Patologi Padi',
                'badge_color' => 'primary',
                'icon' => 'grass',
                'tag' => 'Bercak Cokelat',
                'tag_icon' => 'bug_report',
                'status' => 'published',
                'published_at' => Carbon::now(),
            ],
            [
                'title' => 'Pengendalian Hawar Daun Bakteri (Kresek) Pada Padi Sawah',
                'summary' => 'Penyakit kresek akibat Xanthomonas oryzae dapat menyebabkan layu total. Pelajari cara penanganan pengairan berselang dan agens hayati.',
                'content' => json_encode([
                    'Hawar daun bakteri disebabkan oleh Xanthomonas oryzae. Bakteri ini menginfeksi melalui luka mekanis daun atau hidatoda saat hujan deras disertai angin kencang.',
                    'Gejala khas berupa garis basah di tepi daun yang menguning, lalu mengering seperti tersiram air panas (fase kresek). Pada pagi hari sering ditemukan embun eksudat bakteri berwarna kuning.',
                    'Pengendalian efektif dilakukan dengan mengeringkan sawah secara berkala (intermittent irrigation) untuk memutus rantai penularan air.',
                    'Aplikasi bakteri antagonis Paenibacillus polymyxa atau Corynebacterium terbukti menekan perkembangan populasi Xanthomonas tanpa merusak ekosistem tanah.'
                ]),
                'reading_time' => '5 min',
                'image' => 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=600&q=80',
                'category' => 'Padi & Pangan',
                'badge' => 'Bakteri Daun',
                'badge_color' => 'warning',
                'icon' => 'grain',
                'tag' => 'Hawar Bakteri',
                'tag_icon' => 'warning',
                'status' => 'published',
                'published_at' => Carbon::now()->subDays(2),
            ],
            [
                'title' => 'Manajemen Karat Daun Kopi Arabika & Robusta',
                'summary' => 'Spora Hemileia vastatrix menyebabkan daun gugur prematur. Pelajari pemangkasan naungan dan jadwal semprot fungisida organik.',
                'content' => json_encode([
                    'Karat daun kopi ditandai dengan serbuk oranye terang menyerupai bedak di permukaan bawah daun, sementara permukaan atas tampak bercak bulat kekuningan.',
                    'Gugurnya daun secara massal menghambat fotosintesis dan menghentikan pengisian buah kopi pada musim berjalan.',
                    'Pencegahan terbaik adalah mengatur intensitas naungan melalui pemangkasan pohon pelindung agar sirkulasi udara lancar dan sinar matahari menembus tegakan.',
                    'Aplikasi fungisida protektan berbasis Tembaga Oksiklorida dilakukan sebelum memasuki puncak musim hujan.'
                ]),
                'reading_time' => '6 min',
                'image' => 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=600&q=80',
                'category' => 'Perkebunan',
                'badge' => 'Kebun Kopi',
                'badge_color' => 'success',
                'icon' => 'local_cafe',
                'tag' => 'Karat Daun',
                'tag_icon' => 'eco',
                'status' => 'published',
                'published_at' => Carbon::now()->subDays(5),
            ],
            [
                'title' => 'Pencegahan Patek / Antraknosa Pada Tanaman Cabai Merah',
                'summary' => 'Jamur Colletotrichum capsici menyerang daun dan buah cabai. Pelajari perlakuan benih hangat dan mulsa plastik.',
                'content' => json_encode([
                    'Antraknosa atau patek menimbulkan bercak melingkar cekung dengan titik-titik spora hitam di tengahnya. Serangan pada daun menyebabkan gugur pucuk.',
                    'Spora jamur disebarkan oleh percikan air hujan dari tanah ke daun bawah tanaman.',
                    'Penggunaan mulsa plastik hitam perak (MPHP) sangat dianjurkan untuk menahan percikan tanah.',
                    'Gunakan biofungisida Trichoderma harzianum saat persemaian benih dan olah tanah.'
                ]),
                'reading_time' => '4 min',
                'image' => 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=600&q=80',
                'category' => 'Hortikultura',
                'badge' => 'Cabai & Horti',
                'badge_color' => 'error',
                'icon' => 'local_florist',
                'tag' => 'Antraknosa',
                'tag_icon' => 'flare',
                'status' => 'published',
                'published_at' => Carbon::now()->subDays(7),
            ],
        ];

        foreach ($modules as $data) {
            EducationModule::updateOrCreate(
                ['title' => $data['title']],
                $data
            );
        }
    }
}
