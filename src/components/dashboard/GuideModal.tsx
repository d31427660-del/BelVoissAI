import React, { useEffect, useRef } from 'react';
import {
  CloseCircleIcon as X,
  QuestionCircleIcon as HelpCircle,
  LightbulbBoltIcon as Lightbulb,
} from '@solar-icons/react/bold-duotone';
import { VOXI_CONTACTS, TelegramIcon, WhatsAppIcon } from '../../lib/contacts';

interface GuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const GuideModal: React.FC<GuideModalProps> = ({ isOpen, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDialogElement>) => {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const r = dialog.getBoundingClientRect();
    pressedOutsideRef.current =
      e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDialogElement>) => {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const dialog = dialogRef.current;
    if (!dialog || !pressedOutsideRef.current) return;
    const r = dialog.getBoundingClientRect();
    const isOutside =
      e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    pressedOutsideRef.current = false;
    if (isOutside) {
      dialog.close();
    }
  };

  const steps = [
    {
      num: '01',
      title: 'Укажите сферу бизнеса и голос («Настройка бота»)',
      time: '1 мин',
      desc: 'Напишите своими словами, чем занимается компания («Автосервис», «Стоматология», «Аренда спецтехники») и выберите голос — ИИ сам подстроит сценарий диалога.',
      tip: 'Голос Анны чаще выбирают для клиник, салонов и автошкол, а голос Максима — для СТО и сервисных центров.',
    },
    {
      num: '02',
      title: 'Добавьте цены в BYN, адрес и часы работы',
      time: '1 мин',
      desc: 'Впишите название компании, точный адрес с ориентиром, график работы и основные услуги с ценами в BYN. Рядом с каждым полем есть кнопка «Подсказка» с примером.',
      tip: 'Достаточно основных позиций — бот сам аккуратно озвучит сумму словами.',
    },
    {
      num: '03',
      title: 'Проверьте бота голосом прямо в браузере',
      time: '1 мин',
      desc: 'Нажмите «Тестовый звонок» в верхней панели кабинета и спросите про цены, адрес или запись на вечер — можно тестировать даже до сохранения черновика.',
      tip: 'Если хотите скорректировать ответ — уточните услугу в прайс-листе и нажмите «Сохранить».',
    },
    {
      num: '04',
      title: 'Включите уведомления в Telegram и телефонный номер',
      time: '2 мин',
      desc: 'Во вкладке «Заявки» откройте «Уведомления и CRM» для привязки Telegram, а в «Телефонии» выберите номер А1 ВАТС или свою линию SIP.',
      tip: 'По клику на «Где взять ID?» есть инструкция, как узнать свой Telegram ID за 5 секунд.',
    },
  ];

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as React.DialogHTMLAttributes<HTMLDialogElement>)}
      aria-labelledby="guide-modal-title"
      onClose={onClose}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      style={{ '--dialog-max-w': '40rem' } as React.CSSProperties}
      className="voxi-modal-dialog rounded-[24px] shadow-2xl overflow-hidden"
    >
      {isOpen && (
        <div className="flex flex-col max-h-[88dvh]">
          {/* Header */}
          <div className="px-6 py-4 border-b border-black/[0.08] flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-[10px] bg-black text-[#6BFF91] flex items-center justify-center shrink-0">
                <HelpCircle className="w-5 h-5" />
              </div>
              <div>
                <h1 id="guide-modal-title" className="font-display text-[16px] font-bold text-black tracking-tight">
                  Как настроить и запустить бота за 5 минут
                </h1>
                <p className="text-[12px] text-[#666666]">
                  Пошаговая шпаргалка без сложных технических настроек
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть шпаргалку"
              className="w-9 h-9 rounded-full bg-[#F5F5F5] hover:bg-black hover:text-white text-black inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Body */}
          <div className="p-5 sm:p-6 overflow-y-auto space-y-3 voxi-scroll">
            {steps.map((s) => (
              <div
                key={s.num}
                className="p-4 rounded-[16px] bg-[#F5F5F5] border border-black/[0.06] space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-black text-white font-mono text-[10.5px] font-semibold flex items-center justify-center shrink-0">
                      {s.num}
                    </span>
                    <strong className="font-display text-[13.5px] font-bold text-black">
                      {s.title}
                    </strong>
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white border border-black/[0.08] text-black shrink-0">
                    {s.time}
                  </span>
                </div>

                <p className="text-[12.5px] text-[#404040] leading-relaxed pl-8">{s.desc}</p>

                <div className="ml-8 p-2.5 rounded-[10px] bg-white border border-black/[0.06] text-[12px] text-[#262626] flex items-start gap-2">
                  <Lightbulb className="w-4 h-4 text-black shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-black">Совет:</strong> {s.tip}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Footer */}
          <div className="px-6 py-3.5 border-t border-black/[0.08] bg-[#F5F5F5] flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#525252]">
              <span>Нужна помощь?</span>
              <a
                href={VOXI_CONTACTS.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-black hover:underline"
              >
                <TelegramIcon size={12} />
                <span>{VOXI_CONTACTS.telegramHandle}</span>
              </a>
              <span>·</span>
              <a
                href={VOXI_CONTACTS.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-black hover:underline"
              >
                <WhatsAppIcon size={12} />
                <span>WhatsApp</span>
              </a>
            </div>
            <button
              type="button"
              autoFocus
              onClick={onClose}
              className="min-h-[38px] px-6 rounded-full bg-black hover:bg-[#222222] text-white text-[13px] font-medium transition-colors shrink-0 cursor-pointer"
            >
              Понятно
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
};
