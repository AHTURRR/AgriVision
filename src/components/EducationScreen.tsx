import React, { useState } from 'react';
import { EDUCATION_MODULES, QUIZ_DATA } from '../data/mockData';
import { EducationModule } from '../types';

export const EducationScreen: React.FC = () => {
  const [activeModule, setActiveModule] = useState<EducationModule | null>(null);
  const [selectedAnswer, setSelectedAnswer] = useState<'A' | 'B' | 'C' | null>(null);

  return (
    <div className="flex flex-col w-full max-w-5xl mx-auto gap-3 pb-6">
      {/* Compact PPL Direct Call Strip */}
      <section className="bg-white rounded-2xl p-3.5 sm:p-4 border border-[#DCE2DA] shadow-[0_1px_2px_rgba(20,38,28,0.06)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#EDF5EE] text-[#123F23] flex items-center justify-center flex-shrink-0">
            <span aria-hidden="true" className="material-symbols-outlined text-[22px]">
              support_agent
            </span>
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-[#14261C] leading-tight">
              Panduan & Bantuan Penyuluh (PPL)
            </h1>
            <p className="text-xs text-[#4A5A4E] truncate">
              Layanan konsultasi penyuluh kecamatan: 07.00 sampai 16.00 WIB
            </p>
          </div>
        </div>

        <a
          href="tel:08001234567"
          className="h-10 px-4 rounded-xl bg-[#123F23] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 flex-shrink-0 btn-press"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
            call
          </span>
          <span>Telepon PPL</span>
        </a>
      </section>

      {/* 2-Column Split: Compact Reading List + Quick Case Exercise */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        {/* Left: Compact Horizontal Reading Cards */}
        <section className="lg:col-span-7 flex flex-col gap-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-sm sm:text-base font-bold text-[#14261C]">
              Bacaan Singkat Petani
            </h2>
            <span className="text-xs text-[#4A5A4E] tabular-nums">
              {EDUCATION_MODULES.length} materi
            </span>
          </div>

          {EDUCATION_MODULES.map((mod) => (
            <article
              key={mod.id}
              className="bg-white rounded-2xl p-3 border border-[#DCE2DA] shadow-[0_1px_2px_rgba(20,38,28,0.06)] flex items-center gap-3"
            >
              <div className="w-15 h-15 rounded-xl overflow-hidden flex-shrink-0 bg-[#ECEAE2]">
                {mod.image ? (
                  <img
                    width={60}
                    height={60}
                    loading="lazy"
                    className="w-full h-full object-cover"
                    alt={mod.title}
                    src={mod.image}
                  />
                ) : (
                  <div className="w-full h-full bg-[#123F23] flex items-center justify-center text-white">
                    <span aria-hidden="true" className="material-symbols-outlined text-[24px]">
                      menu_book
                    </span>
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <span className="text-[11px] font-semibold text-[#123F23]">
                  {mod.readingTime}
                </span>
                <h3 className="text-sm font-bold text-[#14261C] leading-snug line-clamp-1">
                  {mod.title}
                </h3>
                <p className="text-xs text-[#4A5A4E] line-clamp-2 leading-snug mt-0.5">
                  {mod.summary}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setActiveModule(mod)}
                className="h-9 px-3 rounded-xl bg-[#EDF5EE] border border-[#C8DEC9] text-xs font-bold text-[#123F23] flex-shrink-0 btn-press"
              >
                Baca
              </button>
            </article>
          ))}
        </section>

        {/* Right: Compact Case Exercise */}
        <section className="lg:col-span-5 bg-white rounded-2xl p-3.5 sm:p-4 border border-[#DCE2DA] shadow-[0_1px_2px_rgba(20,38,28,0.06)] flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm sm:text-base font-bold text-[#14261C]">
              Latihan Singkat Kebun
            </h2>
            {selectedAnswer && (
              <button
                type="button"
                onClick={() => setSelectedAnswer(null)}
                className="text-xs font-bold text-[#123F23] underline"
              >
                Ulangi
              </button>
            )}
          </div>

          <p className="text-xs sm:text-sm text-[#14261C] font-semibold bg-[#F6F5F0] p-3 rounded-xl border border-[#E6EAE4] leading-snug">
            {QUIZ_DATA.question}
          </p>

          <div className="flex flex-col gap-2">
            {QUIZ_DATA.options.map((opt) => {
              const isChosen = selectedAnswer === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => setSelectedAnswer(opt.id)}
                  type="button"
                  aria-pressed={isChosen}
                  className={`w-full text-left p-2.5 rounded-xl border flex items-start gap-2.5 btn-press ${
                    isChosen
                      ? opt.isCorrect
                        ? 'bg-[#EDF5EE] border-[#123F23] text-[#14261C]'
                        : 'bg-[#FDEBEC] border-[#8A1F1D] text-[#14261C]'
                      : 'bg-white border-[#DCE2DA] text-[#14261C]'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-lg font-bold text-xs flex items-center justify-center flex-shrink-0 ${
                      isChosen
                        ? opt.isCorrect
                          ? 'bg-[#123F23] text-white'
                          : 'bg-[#8A1F1D] text-white'
                        : 'bg-[#F6F5F0] text-[#14261C]'
                    }`}
                  >
                    {opt.id}
                  </span>

                  <div className="flex-1 min-w-0">
                    <span className="text-xs font-medium block leading-snug">{opt.text}</span>
                    {isChosen && (
                      <span
                        className={`text-[11px] font-semibold block mt-1.5 pt-1.5 border-t ${
                          opt.isCorrect
                            ? 'border-[#C8DEC9] text-[#123F23]'
                            : 'border-[#F3C2C5] text-[#8A1F1D]'
                        }`}
                      >
                        {opt.explanation}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Module Reader Modal */}
      {activeModule && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="judul-bacaan"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 overscroll-contain"
        >
          <div className="w-full max-w-lg bg-white rounded-2xl p-4 sm:p-5 flex flex-col gap-3 shadow-xl max-h-[82vh] overflow-y-auto border border-[#DCE2DA]">
            <div className="flex items-center justify-between pb-2 border-b border-[#E6EAE4]">
              <span className="px-2.5 py-0.5 rounded-full bg-[#EDF5EE] text-[#123F23] text-xs font-bold">
                Bacaan {activeModule.readingTime}
              </span>
              <button
                type="button"
                onClick={() => setActiveModule(null)}
                aria-label="Tutup bacaan"
                className="w-8 h-8 rounded-lg bg-[#F6F5F0] flex items-center justify-center text-[#3E5244] btn-press"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                  close
                </span>
              </button>
            </div>

            <h2 id="judul-bacaan" className="text-base sm:text-lg font-bold text-[#14261C] leading-snug">
              {activeModule.title}
            </h2>

            {activeModule.image && (
              <div className="w-full h-40 rounded-xl overflow-hidden bg-[#ECEAE2]">
                <img
                  src={activeModule.image}
                  alt={activeModule.title}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div className="flex flex-col gap-2 text-sm text-[#14261C] leading-relaxed">
              {activeModule.content.map((p, i) => (
                <p key={i} className="bg-[#F6F5F0] p-3 rounded-xl border border-[#E6EAE4]">
                  {p}
                </p>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setActiveModule(null)}
              className="w-full h-10 rounded-xl bg-[#123F23] text-white text-xs sm:text-sm font-bold flex items-center justify-center btn-press"
            >
              Selesai Membaca
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
