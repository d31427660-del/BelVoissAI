import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowRightUpIcon,
  CheckCircleIcon,
  PhoneCallingRoundedIcon,
  PlayIcon,
  PauseIcon,
  AltArrowLeftIcon,
} from '@solar-icons/react/bold-duotone';
import { NichePageConfig, NICHE_SEO_PAGES } from '../../lib/nichePages';
import { VoiceSimulator } from '../../lib/speechSynth';
import { ValueAndPricing } from './ValueAndPricing';
import { BusinessNiche } from '../../types';

interface NicheLandingPageProps {
  page: NichePageConfig;
  onBackHome: () => void;
  onNavigateRoute: (path: string) => void;
  onOpenAuth: () => void;
  onTestNiche: (niche: BusinessNiche) => void;
}

export const NicheLandingPage: React.FC<NicheLandingPageProps> = ({
  page,
  onBackHome,
  onNavigateRoute,
  onOpenAuth,
  onTestNiche,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeTurn, setActiveTurn] = useState<number | null>(null);
  const runIdRef = useRef(0);

  useEffect(() => {
    runIdRef.current += 1;
    VoiceSimulator.stop();
    setIsPlaying(false);
    setActiveTurn(null);
    return () => {
      runIdRef.current += 1;
      VoiceSimulator.stop();
    };
  }, [page.slug]);

  const togglePlayDialogue = async () => {
    if (isPlaying) {
      runIdRef.current += 1;
      VoiceSimulator.stop();
      setIsPlaying(false);
      setActiveTurn(null);
      return;
    }

    VoiceSimulator.unlock();
    VoiceSimulator.stop();
    const runId = ++runIdRef.current;
    setIsPlaying(true);

    for (let i = 0; i < page.dialogue.length; i++) {
      if (runId !== runIdRef.current) return;
      const line = page.dialogue[i];
      setActiveTurn(i);
      await VoiceSimulator.speak(line.text, line.voice);
      if (runId !== runIdRef.current) return;
      await new Promise((r) => setTimeout(r, 240));
    }

    if (runId === runIdRef.current) {
      setIsPlaying(false);
      setActiveTurn(null);
    }
  };

  return (
    <div className="bg-white text-black">
      {/* Niche Hero Section */}
      <section className="pt-8 pb-16 lg:pt-12 lg:pb-24 border-b border-black/[0.08]">
        <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 space-y-10">
          {/* Breadcrumbs */}
          <nav aria-label="Хлебные крошки" className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.09em] text-[#737373]">
            <a
              href="/"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  onBackHome();
                }
              }}
              className="inline-flex items-center gap-1 text-black hover:underline"
            >
              <AltArrowLeftIcon size={14} aria-hidden="true" />
              <span>Главная Voxi.by</span>
            </a>
            <span aria-hidden="true">/</span>
            <span>Ниши Беларуси</span>
            <span aria-hidden="true">/</span>
            <span className="text-black font-semibold">{page.shortLabel}</span>
          </nav>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F5F5F5] border border-black/[0.08] font-mono text-[11px] uppercase tracking-[0.09em] text-black">
                <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" aria-hidden="true" />
                <span>{page.badge}</span>
              </div>

              <h1 className="font-display font-bold text-black text-[36px] sm:text-[54px] lg:text-[66px] leading-[0.98] tracking-[-0.045em]">
                {page.h1}
              </h1>

              <p className="text-[16px] sm:text-[18px] leading-[1.55] text-[#404040] max-w-2xl">
                {page.subtitle}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onTestNiche(page.niche)}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-full bg-black hover:bg-[#FE432A] text-white text-[14px] font-semibold transition-colors cursor-pointer"
                >
                  <PhoneCallingRoundedIcon size={17} className="text-[#6BFF91]" />
                  <span>Послушать демо для этой сферы</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-full bg-[#D8E738] hover:bg-[#CFE02A] text-black text-[14px] font-semibold transition-colors cursor-pointer"
                >
                  <span>Оставить заявку</span>
                  <ArrowRightUpIcon size={16} aria-hidden="true" />
                </button>
              </div>

              <p className="font-mono text-[11px] text-[#525252]">
                Запуск за 1–2 рабочих дня · 0 BYN абонплата · 0,65 BYN/мин посекундно (после 5 сек) · отключение без штрафов
              </p>
            </div>

            {/* Right: Interactive Sample Call Dialogue Card */}
            <div className="lg:col-span-5 voxi-dot-surface rounded-[26px] p-6 sm:p-7 text-white space-y-5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-[#6BFF91]">
                  ПРИМЕР ТЕЛЕФОННОГО ДИАЛОГА (ОБРАЗЕЦ)
                </span>
                <span className="font-mono text-[10.5px] text-white/60">ОТКЛИК ~1 СЕК</span>
              </div>

              <div className="space-y-2.5">
                {page.dialogue.map((line, idx) => {
                  const isCurrent = activeTurn === idx;
                  const isCaller = line.speaker === 'caller';
                  return (
                    <div
                      key={idx}
                      className={`rounded-[15px] p-3.5 text-[13px] leading-snug transition-colors ${
                        isCurrent
                          ? 'bg-[#6BFF91] text-black font-medium ring-2 ring-white'
                          : isCaller
                          ? 'bg-white/[0.08] text-white/85'
                          : 'bg-white text-black font-medium'
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] opacity-70 mb-0.5">
                        <span>{isCaller ? 'Абонент' : 'ИИ-администратор'}</span>
                        <span>{line.time}</span>
                      </div>
                      <div>«{line.text}»</div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => void togglePlayDialogue()}
                className={`w-full min-h-[44px] px-4 rounded-full text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  isPlaying
                    ? 'bg-[#6BFF91] text-black'
                    : 'bg-white/15 hover:bg-white text-white hover:text-black'
                }`}
              >
                {isPlaying ? <PauseIcon size={15} /> : <PlayIcon size={15} />}
                <span>{isPlaying ? 'Остановить пример записи' : 'Прослушать пример диалога'}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Industry Pain Points & Tasks */}
      <section className="py-16 lg:py-24 bg-[#F5F5F5] border-b border-black/[0.08]">
        <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="rounded-[24px] bg-white border border-black/[0.08] p-7 sm:p-8 space-y-5">
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#C82A14] font-semibold">
              ГДЕ ТЕРЯЮТСЯ ЗВОНКИ В ЭТОЙ СФЕРЕ
            </span>
            <h2 className="font-display text-[26px] sm:text-[32px] font-bold tracking-[-0.03em] leading-tight text-black">
              Типичные узкие места на входящей линии
            </h2>
            <ul className="space-y-3 text-[14.5px] text-[#404040] leading-relaxed">
              {page.painPoints.map((pt) => (
                <li key={pt} className="flex items-start gap-3">
                  <span className="w-2 h-2 rounded-full bg-[#FE432A] mt-2 shrink-0" aria-hidden="true" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-[24px] bg-[#0A0A0A] text-white p-7 sm:p-8 space-y-5">
            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#6BFF91] font-semibold">
              ЧТО БЕРЁТ НА СЕБЯ ИИ-АДМИНИСТРАТОР
            </span>
            <h2 className="font-display text-[26px] sm:text-[32px] font-bold tracking-[-0.03em] leading-tight text-white">
              Автоматизация записи и первичной консультации
            </h2>
            <ul className="space-y-3 text-[14.5px] text-white/85 leading-relaxed">
              {page.tasks.map((task) => (
                <li key={task} className="flex items-start gap-2.5">
                  <CheckCircleIcon size={18} className="text-[#6BFF91] shrink-0 mt-0.5" />
                  <span>{task}</span>
                </li>
              ))}
            </ul>
            <p className="pt-3 border-t border-white/10 text-[12.5px] text-white/65">
              Официальное подключение по всей Беларуси через вашу облачную АТС / SIP-транк: А1 «Виртуальная АТС», МТС «Облачная АТС», Белтелеком IMS, Unitalk, Битрикс24.
            </p>
          </div>
        </div>
      </section>

      {/* Reusable Calculator (pre-filled with industry average check) & Unified Pricing */}
      <ValueAndPricing onOpenAuth={onOpenAuth} defaultAverageCheck={page.defaultAvgCheck} />

      {/* Open Niche-Specific FAQ & Other Niches Internal Links */}
      <section id="faq" className="py-16 lg:py-24 bg-[#F5F5F5] border-t border-black/[0.08] scroll-mt-24">
        <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 space-y-12">
          <div className="space-y-6">
            <h2 className="font-display text-[30px] sm:text-[42px] font-bold tracking-[-0.035em] text-black">
              Вопросы по запуску для сферы «{page.shortLabel}»
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {page.faq.map((item) => (
                <div
                  key={item.q}
                  className="rounded-[22px] bg-white border border-black/[0.08] p-6 space-y-2.5"
                >
                  <h3 className="font-display text-[17px] font-bold leading-snug text-black">
                    {item.q}
                  </h3>
                  <p className="text-[14px] text-[#404040] leading-relaxed">{item.a}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-8 border-t border-black/[0.1] space-y-4">
            <div className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#525252] font-semibold">
              ДРУГИЕ ОТРАСЛЕВЫЕ РЕШЕНИЯ VOXI.BY В БЕЛАРУСИ
            </div>
            <div className="flex flex-wrap gap-2">
              {NICHE_SEO_PAGES.filter((other) => other.slug !== page.slug).map((other) => (
                <a
                  key={other.slug}
                  href={other.slug}
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                      e.preventDefault();
                      onNavigateRoute(other.slug);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white hover:bg-black hover:text-white border border-black/[0.1] text-[13px] font-medium text-black transition-colors"
                >
                  <span>{other.shortLabel}</span>
                  <ArrowRightUpIcon size={14} aria-hidden="true" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
