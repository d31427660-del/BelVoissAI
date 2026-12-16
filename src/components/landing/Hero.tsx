import React from 'react';
import {
  ArrowRightUpIcon,
  PhoneCallingRoundedIcon,
} from '@solar-icons/react/bold-duotone';
import { VOXI_CONTACTS } from '../../lib/contacts';
import { trackGoal } from '../../lib/analytics';

interface HeroProps {
  onOpenVoiceTest?: () => void;
  onOpenAuth: () => void;
}

export const Hero: React.FC<HeroProps> = ({ onOpenVoiceTest, onOpenAuth }) => {
  return (
    <section id="showcase" className="relative bg-white pb-12 lg:pb-16">
      <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12">
        {/* Centered Hero Lockup with Focused Primary Action */}
        <div className="pt-6 sm:pt-10 lg:pt-12 pb-6 sm:pb-8 text-center flex flex-col items-center justify-center">
          <h1 className="font-display font-bold text-black text-[44px] sm:text-[82px] lg:text-[112px] xl:text-[128px] leading-[0.94] tracking-[-0.048em] select-none">
            Каждый звонок
            <br />
            в запись 24/7
          </h1>

          <p className="mt-4 sm:mt-6 max-w-[600px] text-[15px] sm:text-[17px] leading-[1.48] font-medium text-[#262626]">
            Голосовой ИИ-администратор отвечает за ~1 сек, называет цены в BYN и записывает клиентов в CRM и Telegram. Подключаем ваш номер А1, МТС или Белтелеком.
          </p>

          {/* Clear Primary (Demo) & Secondary (Lead Form) Hierarchy */}
          <div className="mt-6 sm:mt-7 flex flex-wrap items-center justify-center gap-3 w-full">
            <button
              type="button"
              onClick={() => onOpenVoiceTest?.()}
              className="inline-flex items-center justify-center gap-2.5 min-h-[46px] sm:min-h-[48px] px-6 sm:px-7 rounded-full bg-black hover:bg-[#FE432A] text-white text-[13.5px] sm:text-[14px] font-semibold transition-colors cursor-pointer"
            >
              <PhoneCallingRoundedIcon size={17} className="text-[#6BFF91]" />
              <span>Послушать демо</span>
            </button>
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] sm:min-h-[48px] px-6 sm:px-7 rounded-full bg-[#F5F5F5] hover:bg-[#D8E738] border border-black/[0.14] text-black text-[13.5px] sm:text-[14px] font-semibold transition-colors cursor-pointer"
            >
              <span>Оставить заявку</span>
              <ArrowRightUpIcon size={16} aria-hidden="true" />
            </button>
          </div>

          {/* Live +375 Demo Phone Line */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[13px] text-[#404040]">
            <span>Или позвоните живому демо-боту 24/7:</span>
            <a
              href={VOXI_CONTACTS.demoPhoneTel}
              onClick={() => trackGoal('demo_phone_click', { source: 'hero' })}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5F5F5] hover:bg-black hover:text-white border border-black/[0.1] font-mono text-[12.5px] font-semibold text-black transition-colors"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" aria-hidden="true" />
              <span>{VOXI_CONTACTS.demoPhoneDisplay}</span>
            </a>
          </div>

          <p className="mt-3 text-[13px] text-[#6e6e73]">
            Запуск за 1–2 дня · 0 BYN/мес · 0,65 BYN/мин по факту · отмена без штрафов
          </p>
        </div>
      </div>
    </section>
  );
};
