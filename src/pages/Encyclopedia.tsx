import React, { useEffect, useState, useMemo } from 'react';
import { educationApi } from '../services/api';
import { EducationModule } from '../types';
import { 
  BookOpen, 
  Search, 
  ShieldCheck, 
  Sparkles, 
  ChevronRight, 
  HelpCircle, 
  CheckCircle2, 
  X, 
  AlertCircle, 
  Layers, 
  Clock, 
  Award,
  ArrowRight,
  Filter
} from 'lucide-react';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Alert } from '../components/ui/Alert';

// Curated verified plant diseases encyclopedia data
const DEFAULT_DISEASES: Array<{
  id: string;
  name: string;
  latinName: string;
  cropCategory: string;
  cropName: string;
  severity: 'Rendah' | 'Sedang' | 'Tinggi';
  symptoms: string[];
  cause: string;
  prevention: string[];
  treatment: string[];
  imageUrl: string;
}> = [
  {
    id: 'bercak-daun-cokelat',
    name: 'Bercak Daun Cokelat',
    latinName: 'Bipolaris oryzae / Helminthosporium',
    cropCategory: 'Padi & Pangan',
    cropName: 'Padi, Jagung',
    severity: 'Tinggi',
    symptoms: [
      'Bercak oval kecil berwarna cokelat dengan tepi gelap di permukaan daun',
      'Pusat bercak berwarna kelabu keputihan pada daun yang sudah tua',
      'Daun mengering prematur dan tanaman tampak terbakar jika infeksi parah',
    ],
    cause: 'Jamur patogen terbawa udara dan benih, berkembang pesat pada kelembapan >85% dan suhu 25-30°C.',
    prevention: [
      'Gunakan benih bersertifikat bebas patogen',
      'Rotasi tanaman dengan legum atau palawija non-inang',
      'Hindari pemupukan Nitrogen berlebih yang membuat daun terlalu rimbun',
    ],
    treatment: [
      'Sanitasi daun dan sisa jerami yang terinfeksi setelah panen',
      'Aplikasi fungisida kontak berbahan aktif Mankozeb atau Tembaga Hidroksida',
      'Atur pengairan berselang (intermittent irrigation) untuk menekan kelembaban mikro',
    ],
    imageUrl:
      'https://images.unsplash.com/photo-1597848212624-a19eb35e2651?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'hawar-daun-bakteri',
    name: 'Hawar Daun Bakteri (Kresek)',
    latinName: 'Xanthomonas oryzae pv. oryzae',
    cropCategory: 'Padi & Pangan',
    cropName: 'Padi',
    severity: 'Tinggi',
    symptoms: [
      'Garis basah kebasahan di sepanjang tepi daun yang berubah menjadi kuning kecokelatan',
      'Daun menggulung dan layu seperti tersiram air panas (fase kresek)',
      'Keluar eksudat bakteri berupa butiran embun kuning saat pagi hari',
    ],
    cause: 'Bakteri masuk melalui pori air (hidatoda) atau luka mekanis pada daun tanaman saat hujan deras dan angin kencang.',
    prevention: [
      'Tanam varietas tahan seperti Inpari 32, Ciherang, atau varietas unggul setempat',
      'Terapkan jarak tanam jajar legowo untuk sirkulasi udara optimal',
      'Berikan pupuk Kalium (K) seimbang untuk memperkuat dinding sel daun',
    ],
    treatment: [
      'Keringkan sawah selama beberapa hari untuk menghentikan penyebaran bakteri',
      'Hindari penggunaan pestisida kimia berlebih yang merusak mikroba antagonis tanah',
      'Semprotkan agens hayati Paenibacillus polymyxa atau Corynebacterium',
    ],
    imageUrl:
      'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'karat-daun-kopi',
    name: 'Karat Daun Kopi',
    latinName: 'Hemileia vastatrix',
    cropCategory: 'Perkebunan',
    cropName: 'Kopi Arabika & Robusta',
    severity: 'Tinggi',
    symptoms: [
      'Bercak bulat kuning pucat di permukaan atas daun',
      'Di permukaan bawah daun muncul serbuk oranye terang seperti bedak karat',
      'Daun gugur massal sehingga cabang menjadi gundul dan produktivitas anjlok',
    ],
    cause: 'Spora jamur disebarkan oleh angin dan percikan air hujan pada perkebunan kopi yang ternaung terlalu rapat.',
    prevention: [
      'Lakukan pemangkasan pohon pelindung secara berkala agar cahaya matahari masuk',
      'Tanam klon tahan karat daun seperti Andungsari atau Komposit',
      'Jaga aerasi kebun dengan sanitasi gulma bawah tegakan',
    ],
    treatment: [
      'Pangkas daun yang terinfeksi berat dan kubur jauh dari area kebun',
      'Aplikasi fungisida protektan berbasis Tembaga Oksiklorida menjelang musim hujan',
      'Tingkatkan nutrisi tanah dengan pupuk organik matang dan mulsa',
    ],
    imageUrl:
      'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'antraknosa-cabai',
    name: 'Antraknosa / Patek Cabai',
    latinName: 'Colletotrichum capsici',
    cropCategory: 'Hortikultura',
    cropName: 'Cabai Merah, Tomat, Terung',
    severity: 'Tinggi',
    symptoms: [
      'Bercak melingkar cekung dengan lingkaran konsentris berwarna gelap',
      'Bercak pada buah dan daun mengering dan mengerut seperti terbakar',
      'Muncul titik-titik spora hitam di tengah bercak saat cuaca lembap',
    ],
    cause: 'Jamur terbawa benih dan bertahan pada sisa tanaman di tanah, spora menyebar cepat melalui percikan air hujan.',
    prevention: [
      'Rendam benih dalam air hangat atau larutan fungisida nabati sebelum semai',
      'Gunakan mulsa plastik hitam perak untuk mencegah percikan tanah ke daun',
      'Hindari penyiraman dengan semprotan overhead di sore/malam hari',
    ],
    treatment: [
      'Petik dan musnahkan daun atau buah yang terserang agar tidak menulari tanaman lain',
      'Semprotkan biofungisida Trichoderma harzianum sejak fase vegetatif',
      'Aplikasi fungisida sistemik berbahan aktif Difenokonazol jika serangan melewati ambang ekonomi',
    ],
    imageUrl:
      'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'embun-tepung',
    name: 'Embun Tepung (Powdery Mildew)',
    latinName: 'Podosphaera / Erysiphe cichoracearum',
    cropCategory: 'Hortikultura',
    cropName: 'Semangka, Melon, Mentimun, Cabai',
    severity: 'Sedang',
    symptoms: [
      'Lapisan serbuk putih kelabu menyerupai bedak tabur di permukaan atas daun',
      'Daun yang terserang menjadi kaku, mengeriting ke atas, dan mengering',
      'Pertumbuhan tunas muda terhambat dan fotosintesis menurun drastis',
    ],
    cause: 'Jamur obligat yang berkembang pesat pada lingkungan kering dengan kelembapan malam tinggi dan sirkulasi udara rendah.',
    prevention: [
      'Berikan jarak tanam yang longgar agar daun tidak saling menutupi',
      'Pilih lokasi penanaman yang mendapat penyinaran penuh sepanjang hari',
      'Semprotkan air di pagi hari sesekali untuk mencuci spora kering sebelum berkecambah',
    ],
    treatment: [
      'Semprotkan larutan baking soda (natrium bikarbonat) 5 gram/liter air dengan sedikit perekat',
      'Gunakan minyak nimba (neem oil) organik pada gejala awal',
      'Semprotkan fungisida berbahan aktif Belerang (Sulfur) secara merata',
    ],
    imageUrl:
      'https://images.unsplash.com/photo-1530595467537-0b5996c41f2d?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'busuk-daun-fusarium',
    name: 'Layu & Busuk Daun Fusarium',
    latinName: 'Fusarium oxysporum',
    cropCategory: 'Hortikultura',
    cropName: 'Tomat, Cabai, Bawang Merah',
    severity: 'Tinggi',
    symptoms: [
      'Tulang daun menguning dari daun bagian bawah lalu menjalar ke pucuk',
      'Tanaman layu saat siang terik namun tampak segar kembali di pagi hari sebelum akhirnya mati permanen',
      'Pembuluh batang berwarna cokelat kemerahan saat dibelah membujur',
    ],
    cause: 'Jamur tular tanah (soil-borne) yang bertahan bertahun-tahun dalam bentuk klamidospora di tanah.',
    prevention: [
      'Perbaiki drainase lahan agar tidak ada genangan air yang mengendap',
      'Kapur tanah (Dolomit) untuk menaikkan pH tanah ke 6.0 – 6.8',
      'Inokulasi tanah dengan jamur antagonis Trichoderma spp. saat olah tanah',
    ],
    treatment: [
      'Cabut dan bakar tanaman yang layu permanen bersama perakarannya',
      'Taburkan kapur tohor pada lubang bekas tanaman yang dicabut',
      'Rotasi tanaman dengan tanaman bukan famili Solanaceae (seperti jagung atau padi)',
    ],
    imageUrl:
      'https://images.unsplash.com/photo-1592417817098-8f3d6910985c?auto=format&fit=crop&w=600&q=80',
  },
];

// Interactive Quiz Questions for farmers
const QUIZ_QUESTIONS = [
  {
    question: 'Kapan waktu terbaik mengambil foto daun untuk analisis AI agar tidak terjadi bayangan tebal?',
    options: [
      { text: 'Tengah malam dengan lampu senter handphone', isCorrect: false },
      { text: 'Pagi atau sore hari dengan pencahayaan alami yang merata', isCorrect: true },
      { text: 'Saat hujan deras sedang berlangsung', isCorrect: false },
    ],
    explanation: 'Pencahayaan alami pagi atau sore hari (08.00–10.00 atau 15.00–16.30) memberikan kontras optimal tanpa pantulan menyilaukan pada permukaan daun.',
  },
  {
    question: 'Jika AI mendiagnosis indikasi Hawar Daun Bakteri (Kresek), langkah pertama apa yang paling bijak?',
    options: [
      { text: 'Langsung semprot seluruh kebun dengan pestisida kimia dosis maksimal', isCorrect: false },
      { text: 'Kroscek fisik daun di lahan, amati adanya butiran eksudat embun kuning di pagi hari', isCorrect: true },
      { text: 'Mengabaikan karena tanaman pasti sembuh sendiri', isCorrect: false },
    ],
    explanation: 'AI adalah alat bantu deteksi awal. Petani bijak selalu memverifikasi langsung kondisi lapangan sebelum mengambil tindakan pengendalian.',
  },
  {
    question: 'Apa fungsi utama penaburan kapur Dolomit pada lahan yang rentan penyakit layu Fusarium?',
    options: [
      { text: 'Menaikkan pH tanah sehingga patogen jamur asam terhambat berkembang', isCorrect: true },
      { text: 'Membuat daun tanaman menjadi berwarna putih', isCorrect: false },
      { text: 'Menggantikan fungsi air irigasi', isCorrect: false },
    ],
    explanation: 'Jamur Fusarium berkembang pesat pada tanah masam (pH rendah). Kapur pertanian menetralkan pH ke kisaran 6.0-6.8 yang menekan spora Fusarium.',
  },
];

export const Encyclopedia: React.FC = () => {
  const [diseases, setDiseases] = useState<typeof DEFAULT_DISEASES>(DEFAULT_DISEASES);
  const [selectedDisease, setSelectedDisease] = useState<(typeof DEFAULT_DISEASES)[0] | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Quiz State
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [quizScore, setQuizScore] = useState(0);
  const [showExplanation, setShowExplanation] = useState(false);

  useEffect(() => {
    const fetchBackendModules = async () => {
      try {
        const modules = await educationApi.getModules();
        if (modules && modules.length > 0) {
          const mappedRemote: typeof DEFAULT_DISEASES = modules.map((m: any) => {
            let parsedContent: string[] = [];
            if (typeof m.content === 'string') {
              try {
                parsedContent = JSON.parse(m.content);
              } catch {
                parsedContent = [m.content];
              }
            } else if (Array.isArray(m.content)) {
              parsedContent = m.content;
            }

            return {
              id: String(m.id || m.title),
              name: m.title,
              latinName: m.badge || m.tag || 'Patogen Pertanian',
              cropCategory: m.category || 'Padi & Pangan',
              cropName: m.tag || 'Tanaman Budidaya',
              severity: 'Tinggi',
              symptoms: parsedContent.slice(0, 2),
              cause: m.summary,
              prevention: parsedContent.slice(2, 3),
              treatment: parsedContent.slice(3),
              imageUrl: m.image || 'https://images.unsplash.com/photo-1597848212624-a19eb35e2651?auto=format&fit=crop&w=600&q=80',
            };
          });

          // Merge backend modules with defaults ensuring no duplicate titles
          const existingTitles = new Set(mappedRemote.map((r) => r.name.toLowerCase()));
          const extraDefaults = DEFAULT_DISEASES.filter((d) => !existingTitles.has(d.name.toLowerCase()));

          setDiseases([...mappedRemote, ...extraDefaults]);
        }
      } catch (err) {
        console.warn('Backend education modules offline, using curated local data:', err);
      }
    };

    fetchBackendModules();
  }, []);

  const categories = ['all', 'Padi & Pangan', 'Hortikultura', 'Perkebunan'];

  const filteredDiseases = useMemo(() => {
    return diseases.filter((d) => {
      const matchCategory = selectedCategory === 'all' || d.cropCategory === selectedCategory;
      const matchSearch =
        d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.latinName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.cropName.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCategory && matchSearch;
    });
  }, [diseases, searchQuery, selectedCategory]);

  const handleAnswer = (optionIdx: number, isCorrect: boolean) => {
    if (selectedAnswer !== null) return;
    setSelectedAnswer(optionIdx);
    setShowExplanation(true);
    if (isCorrect) {
      setQuizScore((prev) => prev + 1);
    }
  };

  const handleNextQuiz = () => {
    setSelectedAnswer(null);
    setShowExplanation(false);
    if (quizIndex < QUIZ_QUESTIONS.length - 1) {
      setQuizIndex((prev) => prev + 1);
    } else {
      setQuizIndex(0); // reset loop
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
      {/* Top Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#14532D] via-[#166534] to-[#15803D] text-white p-6 sm:p-10 shadow-lg shadow-emerald-950/20 border border-emerald-700/50">
        <div className="relative z-10 space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-[#DCFCE7] text-xs font-semibold">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Pusat Literasi & Ensiklopedia Pertanian</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            Ensiklopedia Penyakit Tanaman
          </h1>
          <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed">
            Kenali gejala, penyebab patologi, tindakan preventif, dan solusi pengobatan ramah lingkungan untuk berbagai komoditas pangan dan hortikultura.
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari nama penyakit, komoditas (cabai, padi, kopi)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-[#E2E8F0] rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-[#14532D] transition-colors shadow-2xs"
          />
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[#14532D] text-white shadow-xs'
                  : 'bg-white border border-[#E2E8F0] text-slate-600 hover:bg-slate-50'
              }`}
            >
              {cat === 'all' ? 'Semua Komoditas' : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Encyclopedia Grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredDiseases.map((disease) => (
          <Card
            key={disease.id}
            hoverable
            onClick={() => setSelectedDisease(disease)}
            className="cursor-pointer flex flex-col justify-between overflow-hidden group border border-[#E2E8F0]"
          >
            <div>
              {/* Photo Banner */}
              <div className="relative h-44 bg-slate-100 overflow-hidden">
                <img
                  src={disease.imageUrl}
                  alt={disease.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute top-3 left-3">
                  <Badge variant="primary" size="sm">
                    {disease.cropCategory}
                  </Badge>
                </div>
                <div className="absolute top-3 right-3">
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full shadow-2xs ${
                      disease.severity === 'Tinggi'
                        ? 'bg-rose-500 text-white'
                        : 'bg-amber-500 text-white'
                    }`}
                  >
                    Risiko {disease.severity}
                  </span>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-5 space-y-2">
                <h3 className="text-base sm:text-lg font-bold text-gray-900 group-hover:text-[#14532D] transition-colors leading-snug">
                  {disease.name}
                </h3>
                <p className="text-xs italic text-[#64748B]">{disease.latinName}</p>

                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed pt-1">
                  {disease.cause}
                </p>

                <div className="pt-2 text-[11px] text-[#64748B] flex items-center gap-1 font-medium">
                  <Layers className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Tanaman rentan: {disease.cropName}</span>
                </div>
              </div>
            </div>

            <div className="p-5 pt-0 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-[#14532D] group-hover:text-[#16A34A]">
              <span>Pelajari Penanganan &rarr;</span>
              <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </Card>
        ))}
      </div>

      {/* Interactive Farmer Pathology Quiz */}
      <Card className="border-2 border-emerald-200 bg-[#F0FDF4]/50 overflow-hidden">
        <CardHeader
          title="Kuis Literasi Patologi Tanaman"
          subtitle="Uji pemahaman Anda dalam mengenali dan menangani penyakit di lapangan"
          action={
            <div className="flex items-center gap-1.5 px-3 py-1 bg-[#DCFCE7] text-[#14532D] text-xs font-bold rounded-full">
              <Award className="w-4 h-4 text-emerald-700" />
              <span>Skor: {quizScore} / {QUIZ_QUESTIONS.length}</span>
            </div>
          }
        />
        <CardBody className="pt-2 space-y-4">
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-emerald-100 shadow-2xs space-y-3">
            <div className="flex items-center justify-between text-xs text-[#64748B]">
              <span className="font-bold text-[#14532D]">Pertanyaan {quizIndex + 1} dari {QUIZ_QUESTIONS.length}</span>
            </div>

            <h4 className="text-sm sm:text-base font-bold text-gray-900 leading-snug">
              {QUIZ_QUESTIONS[quizIndex].question}
            </h4>

            {/* Options */}
            <div className="space-y-2 pt-1">
              {QUIZ_QUESTIONS[quizIndex].options.map((opt, oIdx) => {
                const isChosen = selectedAnswer === oIdx;
                let optStyle = 'border-[#E2E8F0] hover:bg-slate-50 text-slate-700';

                if (showExplanation) {
                  if (opt.isCorrect) {
                    optStyle = 'border-emerald-500 bg-emerald-50 text-emerald-900 font-bold';
                  } else if (isChosen && !opt.isCorrect) {
                    optStyle = 'border-rose-400 bg-rose-50 text-rose-800';
                  }
                }

                return (
                  <button
                    key={oIdx}
                    onClick={() => handleAnswer(oIdx, opt.isCorrect)}
                    disabled={showExplanation}
                    className={`w-full p-3 rounded-xl border text-left text-xs sm:text-sm transition-all flex items-start gap-2.5 cursor-pointer ${optStyle}`}
                  >
                    <span className="w-5 h-5 rounded-full border border-slate-300 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {String.fromCharCode(65 + oIdx)}
                    </span>
                    <span className="flex-1">{opt.text}</span>
                  </button>
                );
              })}
            </div>

            {/* Explanation */}
            {showExplanation && (
              <div className="p-3.5 rounded-xl bg-emerald-50/80 border border-emerald-200 text-xs text-emerald-900 leading-relaxed animate-in fade-in">
                <span className="font-bold block mb-1">Penjelasan Agronomis:</span>
                {QUIZ_QUESTIONS[quizIndex].explanation}
                <div className="mt-3 flex justify-end">
                  <Button variant="primary" size="sm" onClick={handleNextQuiz}>
                    {quizIndex < QUIZ_QUESTIONS.length - 1 ? 'Pertanyaan Berikutnya →' : 'Ulangi Kuis ↺'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </CardBody>
      </Card>

      {/* Disease Detail Modal */}
      {selectedDisease && (
        <Modal
          isOpen={!!selectedDisease}
          onClose={() => setSelectedDisease(null)}
          title={selectedDisease.name}
          maxWidth="2xl"
        >
          <div className="space-y-5 max-h-[75vh] overflow-y-auto pr-1">
            <div className="relative rounded-2xl overflow-hidden h-52 bg-slate-100">
              <img
                src={selectedDisease.imageUrl}
                alt={selectedDisease.name}
                className="w-full h-full object-cover"
              />
              <div className="absolute top-3 left-3">
                <Badge variant="primary">{selectedDisease.cropCategory}</Badge>
              </div>
            </div>

            <div>
              <p className="text-xs italic text-emerald-800 font-semibold">{selectedDisease.latinName}</p>
              <p className="text-xs text-[#64748B] mt-0.5">Tanaman rentan: {selectedDisease.cropName}</p>
            </div>

            {/* Penyebab */}
            <div className="space-y-1">
              <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Penyebab & Perkembangan:</h4>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100">
                {selectedDisease.cause}
              </p>
            </div>

            {/* Gejala Visual */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Gejala Visual di Lapangan:</h4>
              <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700">
                {selectedDisease.symptoms.map((s, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-2 shrink-0" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Pencegahan */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-emerald-900 uppercase tracking-wider">Tindakan Pencegahan (Preventif):</h4>
              <ul className="space-y-1.5 text-xs sm:text-sm text-emerald-800 bg-[#F0FDF4] p-3 rounded-xl border border-emerald-100">
                {selectedDisease.prevention.map((p, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Pengobatan / Kuratif */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Rekomendasi Pengendalian (Kuratif):</h4>
              <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700 bg-amber-50/50 p-3 rounded-xl border border-amber-200/60">
                {selectedDisease.treatment.map((t, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="font-bold text-amber-800 shrink-0">{idx + 1}.</span>
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-2 flex justify-end">
              <Button variant="primary" size="sm" onClick={() => setSelectedDisease(null)}>
                Tutup Informasi
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

export default Encyclopedia;
