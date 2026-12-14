import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, Bot, Phone, Search, Sparkles, X } from 'lucide-react';
import { EDUCATION_MODULES, QUIZ_DATA } from '../data/mockData';
import { diagnosisApi } from '../services/api';
import { EducationModule } from '../types';

interface Props {
  onOpenAgent?: (prompt?: string) => void;
}

function isModuleRelated(mod: EducationModule, diseaseQuery: string): boolean {
  const q = diseaseQuery.trim().toLowerCase();
  if (!q || q === 'belum teridentifikasi') return false;
  const words = q.split(/\s+/).filter((w) => w.length >= 3);
  const haystack = [mod.title, mod.summary, mod.tag, ...(mod.diseaseTags || [])]
    .join(' ')
    .toLowerCase();
  if (haystack.includes(q)) return true;
  return words.some((w) => haystack.includes(w));
}

export const Encyclopedia: React.FC<Props> = ({ onOpenAgent }) => {
  const [searchParams] = useSearchParams();
  const queryDisease = searchParams.get('disease') || '';
  const [latestDisease, setLatestDisease] = useState<string>(queryDisease);
  const [filterMode, setFilterMode] = useState<'related' | 'all'>(
    queryDisease ? 'related' : 'all'
  );
  const [search, setSearch] = useState('');
  const [activeModule, setActiveModule] = useState<EducationModule | null>(null);
  const [selectedAnswer, setSelectedAnswer] = useState<'A' | 'B' | 'C' | null>(null);

  useEffect(() => {
    if (queryDisease) {
      setLatestDisease(queryDisease);
      setFilterMode('related');
      return;
    }
    diagnosisApi
      .getHistory()
      .then((items) => {
        const first = items?.[0];
        if (first?.disease_name) {
          setLatestDisease(first.disease_name);
          setFilterMode('related');
        }
      })
      .catch(() => {});
  }, [queryDisease]);

  const relatedModules = useMemo(() => {
    if (!latestDisease) return [];
    return EDUCATION_MODULES.filter((m) => isModuleRelated(m, latestDisease));
  }, [latestDisease]);

  const displayedModules = useMemo(() => {
    const base =
      filterMode === 'related' && relatedModules.length > 0
        ? relatedModules
        : EDUCATION_MODULES;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter((m) =>
      [m.title, m.summary, m.tag, m.authors || '', m.journalSource || '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [filterMode, relatedModules, search]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-4">
      <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#DCFCE7] text-[#14532D] flex items-center justify-center shrink-0">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-[#0F172A]">
              Edukasi & Jurnal Agronomi Terkait
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B]">
              Jurnal ilmiah & panduan lapangan yang terhubung dengan hasil analisis AI Anda.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onOpenAgent && (
            <button
              type="button"
              onClick={() =>
                onOpenAgent(
                  latestDisease
                    ? `Rangkumkan poin jurnal dan penanganan untuk ${latestDisease}.`
                    : 'Rekomendasikan jurnal agronomi yang relevan untuk kebun saya.'
                )
              }
              className="h-9 px-3.5 rounded-xl bg-[#DCFCE7] border border-[#BBF7D0] text-[#14532D] text-xs font-bold flex items-center gap-1.5"
            >
              <Bot className="w-4 h-4" />
              <span>Ringkas via AI</span>
            </button>
          )}
          <a
            href="tel:08001234567"
            className="h-9 px-3.5 rounded-xl bg-[#14532D] text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Phone className="w-4 h-4" />
            <span>Telepon PPL</span>
          </a>
        </div>
      </div>

      {latestDisease && latestDisease !== 'Belum teridentifikasi' && (
        <div className="rounded-2xl bg-[#DCFCE7]/60 border border-[#BBF7D0] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm text-[#0F172A]">
            <Sparkles className="w-4 h-4 text-[#14532D] shrink-0" />
            <span>
              Menampilkan jurnal terkait hasil analisis AI:{' '}
              <strong className="text-[#14532D]">{latestDisease}</strong>
              {relatedModules.length > 0
                ? ` (${relatedModules.length} jurnal cocok)`
                : ' (menampilkan seluruh katalog)'}
            </span>
          </div>
          {relatedModules.length > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilterMode('related')}
                className={`h-8 px-3 rounded-lg text-xs font-bold ${
                  filterMode === 'related'
                    ? 'bg-[#14532D] text-white'
                    : 'bg-white text-[#14532D] border border-[#BBF7D0]'
                }`}
              >
                Terkait Analisis
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`h-8 px-3 rounded-lg text-xs font-bold ${
                  filterMode === 'all'
                    ? 'bg-[#14532D] text-white'
                    : 'bg-white text-[#14532D] border border-[#BBF7D0]'
                }`}
              >
                Semua ({EDUCATION_MODULES.length})
              </button>
            </div>
          )}
        </div>
      )}

      <div className="relative">
        <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari judul jurnal, penulis, atau penyakit (mis. bercak, hawar, virus)..."
          className="w-full h-10 pl-10 pr-4 rounded-xl bg-white border border-[#E2E8F0] text-sm focus:outline-none focus:border-[#14532D]"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 flex flex-col gap-3">
          {displayedModules.map((mod) => {
            const isRel = !!latestDisease && isModuleRelated(mod, latestDisease);
            return (
              <article
                key={mod.id}
                className={`bg-white rounded-2xl p-4 border shadow-xs flex items-start gap-3.5 ${
                  isRel ? 'border-[#14532D] ring-1 ring-[#14532D]/15' : 'border-[#E2E8F0]'
                }`}
              >
                <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 bg-slate-100">
                  {mod.image ? (
                    <img src={mod.image} alt={mod.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full bg-[#14532D] text-white flex items-center justify-center">
                      <BookOpen className="w-6 h-6" />
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap text-[11px]">
                    <span className="font-bold text-[#14532D]">{mod.readingTime}</span>
                    {mod.year && <span className="text-[#64748B]">• {mod.year}</span>}
                    {isRel && (
                      <span className="px-2 py-0.5 rounded bg-[#DCFCE7] text-[#14532D] font-bold">
                        Cocok dengan Analisis AI
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-[#0F172A] mt-0.5 leading-snug">
                    {mod.title}
                  </h3>
                  {mod.journalSource && (
                    <p className="text-[11px] font-semibold text-sky-700 truncate mt-0.5">
                      {mod.journalSource}
                    </p>
                  )}
                  <p className="text-xs text-[#64748B] line-clamp-2 mt-1">{mod.summary}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModule(mod)}
                  className="h-9 px-3.5 rounded-xl bg-[#DCFCE7] text-[#14532D] text-xs font-bold shrink-0 hover:bg-[#BBF7D0]/70"
                >
                  Baca
                </button>
              </article>
            );
          })}
        </div>

        <section className="lg:col-span-5 bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-xs flex flex-col gap-3">
          <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wide">
            {QUIZ_DATA.caseStudy}
          </span>
          <h2 className="text-base font-bold text-[#0F172A]">Latihan Keputusan Lapangan</h2>
          <p className="text-xs sm:text-sm text-[#1E293B] bg-slate-50 rounded-xl p-3 border border-[#E2E8F0]">
            {QUIZ_DATA.question}
          </p>
          <div className="flex flex-col gap-2">
            {QUIZ_DATA.options.map((opt) => {
              const selected = selectedAnswer === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedAnswer(opt.id)}
                  className={`text-left p-3 rounded-xl border text-xs transition-colors ${
                    selected
                      ? opt.isCorrect
                        ? 'bg-[#DCFCE7] border-[#14532D] text-[#14532D]'
                        : 'bg-red-50 border-red-400 text-red-800'
                      : 'bg-white border-[#E2E8F0] hover:bg-slate-50'
                  }`}
                >
                  <div className="font-bold">
                    {opt.id}. {opt.text}
                  </div>
                  {selected && <p className="mt-1 font-medium">{opt.explanation}</p>}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {activeModule && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden border border-[#E2E8F0] shadow-2xl">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
              <span className="text-xs font-bold text-[#14532D] truncate">
                {activeModule.journalSource || activeModule.badge}
              </span>
              <button
                type="button"
                onClick={() => setActiveModule(null)}
                className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex flex-col gap-3">
              <h2 className="text-lg font-bold text-[#0F172A]">{activeModule.title}</h2>
              {(activeModule.authors || activeModule.doiOrRef) && (
                <div className="text-xs text-[#64748B] bg-slate-50 rounded-xl p-3 border border-[#E2E8F0] flex flex-wrap gap-x-4 gap-y-1">
                  {activeModule.authors && <span>Penulis: {activeModule.authors}</span>}
                  {activeModule.year && <span>Tahun: {activeModule.year}</span>}
                  {activeModule.doiOrRef && <span className="font-mono">{activeModule.doiOrRef}</span>}
                </div>
              )}
              {activeModule.keyFindings && activeModule.keyFindings.length > 0 && (
                <div className="rounded-xl bg-[#DCFCE7]/50 border border-[#BBF7D0] p-3.5">
                  <h3 className="text-xs font-bold text-[#14532D] mb-1">Temuan Utama Jurnal</h3>
                  <ul className="list-disc pl-4 text-xs text-[#0F172A] space-y-1">
                    {activeModule.keyFindings.map((k, i) => (
                      <li key={i}>{k}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="space-y-2.5 text-sm text-[#334155] leading-relaxed">
                {activeModule.content.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
              {activeModule.fieldAction && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                  <strong>Rekomendasi Lapangan: </strong>
                  {activeModule.fieldAction}
                </div>
              )}
            </div>
            <div className="px-5 py-3 border-t border-[#E2E8F0] bg-slate-50 flex items-center justify-between">
              {onOpenAgent ? (
                <button
                  type="button"
                  onClick={() => {
                    const t = activeModule.title;
                    setActiveModule(null);
                    onOpenAgent(`Jelaskan penerapan praktis dari jurnal "${t}" untuk kebun saya.`);
                  }}
                  className="h-9 px-3.5 rounded-xl bg-[#14532D] text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Bot className="w-4 h-4" />
                  <span>Tanya AI tentang Jurnal Ini</span>
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setActiveModule(null)}
                className="h-9 px-4 rounded-xl bg-white border border-[#E2E8F0] text-xs font-bold"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Encyclopedia;
