import React from 'react';
import { CopyIcon } from '@solar-icons/react/bold-duotone';
import { PlatformSystemHealth } from '../../types';
import { VOXI_EXECUTOR_DETAILS } from './AdminDocumentModal';

interface AdminSettingsTabProps {
  systemHealth: PlatformSystemHealth | null;
  onNotify: (msg: string) => void;
}

export const AdminSettingsTab: React.FC<AdminSettingsTabProps> = ({
  systemHealth,
  onNotify,
}) => {
  const ex = VOXI_EXECUTOR_DETAILS;
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[22px] font-bold tracking-[-0.025em] text-[#14141A]">
          Глобальные условия платформы Voxi.by
        </h2>
        <p className="text-xs text-[#6B7280] mt-0.5">
          Базовые параметры постоплаты по умолчанию (индивидуальные ставки и лимиты настраиваются в профиле клиента)
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 p-6 rounded-[22px] bg-white border border-[#E6E8F0] space-y-4 text-xs text-[#525866]">
          <h3 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#14141A]">
            Базовые правила биллинга и безопасности
          </h3>
          <ul className="space-y-2.5">
            <li className="flex items-center justify-between gap-3 p-3 rounded-[14px] bg-[#F7F8FC] border border-[#ECEEF5]">
              <span>Настройка под ключ и ежемесячная абонплата</span>
              <strong className="font-mono text-[#14141A] whitespace-nowrap shrink-0">0.00 BYN</strong>
            </li>
            <li className="flex items-center justify-between gap-3 p-3 rounded-[14px] bg-[#F7F8FC] border border-[#ECEEF5]">
              <span>Базовая ставка перехвата (переопределяется в профиле)</span>
              <strong className="font-mono text-[#2F44FF] whitespace-nowrap shrink-0">0.65 BYN / мин</strong>
            </li>
            <li className="flex items-center justify-between gap-3 p-3 rounded-[14px] bg-[#F7F8FC] border border-[#ECEEF5]">
              <span>Порог постоплаты по умолчанию (авто-пауза + SMS)</span>
              <strong className="font-mono text-[#14141A] whitespace-nowrap shrink-0">100.00 BYN</strong>
            </li>
            <li className="flex items-center justify-between gap-3 p-3 rounded-[14px] bg-[#F7F8FC] border border-[#ECEEF5]">
              <span>Потолок длительности одного диалога (Yandex Realtime API)</span>
              <strong className="font-mono text-[#14141A] whitespace-nowrap shrink-0">5 минут (300 сек)</strong>
            </li>
            <li className="flex items-center justify-between gap-3 p-3 rounded-[14px] bg-[#F7F8FC] border border-[#ECEEF5]">
              <span>Антиспам с одного телефонного номера</span>
              <strong className="font-mono text-[#14141A] whitespace-nowrap shrink-0">5 состоявшихся звонков в час</strong>
            </li>
          </ul>
        </div>

        <div
          style={{
            backgroundColor: '#2F44FF',
            backgroundImage:
              'repeating-linear-gradient(-45deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 5px, transparent 5px, transparent 11px), linear-gradient(135deg, #2F44FF 0%, #495BFF 100%)',
          }}
          className="lg:col-span-5 p-6 rounded-[22px] bg-[#2F44FF] text-white flex flex-col justify-between gap-5 shadow-[0_18px_40px_-20px_rgba(47,68,255,0.6)]"
        >
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-white/80">
              Юридический оператор РБ
            </div>
            <div className="text-lg font-bold leading-snug">{ex.shortName}</div>
            <div className="inline-flex items-center px-3 py-1 rounded-full bg-white/15 font-mono text-xs font-semibold">
              УНП {ex.unp}
            </div>
            <p className="text-xs text-white/80 leading-relaxed pt-1">
              {ex.address}. Р/с (IBAN): {ex.iban} в {ex.bankName}, БИК {ex.bic}. Первичные учётные документы формируются единолично согласно постановлению Минфина РБ № 13.
            </p>
          </div>
          <div className="space-y-3">
            <div className="rounded-[14px] bg-white/12 border border-white/15 p-3.5 text-[11px] text-white/90">
              Соответствие Закону РБ № 99-З «О защите персональных данных» и обязательное оповещение о записи звонка.
            </div>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(ex.copyLine);
                onNotify('Реквизиты ИП и IBAN скопированы в буфер обмена');
              }}
              className="w-full py-2.5 px-4 rounded-full bg-white text-[#14141A] hover:bg-[#F4F5FA] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <CopyIcon size={14} />
              <span>Скопировать реквизиты ИП</span>
            </button>
          </div>
        </div>
      </div>

      {systemHealth && (
        <div className="p-6 rounded-[22px] bg-white border border-[#E6E8F0] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#14141A]">
                Готовность продакшена (.env и интеграции на сервере)
              </h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Автоматическая проверка конфигурации сервера без раскрытия секретных ключей
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {[
              { label: 'MySQL (ISPmanager)', ok: systemHealth.dbConnected, note: systemHealth.dbConnected ? 'Подключена' : 'Нет связи' },
              { label: 'Yandex AI Studio (Realtime / GPT / TTS)', ok: systemHealth.yandexAiConfigured, note: systemHealth.yandexAiConfigured ? 'Настроен' : 'Нет ключей' },
              {
                label: 'Платёжный шлюз bePaid',
                ok: systemHealth.bepaidConfigured && !systemHealth.bepaidTestMode,
                warn: systemHealth.bepaidConfigured && systemHealth.bepaidTestMode,
                note: !systemHealth.bepaidConfigured
                  ? 'Не настроен'
                  : systemHealth.bepaidTestMode
                  ? 'Тестовый режим'
                  : systemHealth.bepaidEripLive
                  ? 'Боевой + ЕРИП'
                  : 'Боевой (карты)',
              },
              { label: 'SIP-шлюз Voximplant.ru', ok: systemHealth.voximplantConfigured, note: systemHealth.voximplantConfigured ? 'Настроен' : 'Нет ключей' },
              { label: 'Секрет /api/voice-webhook', ok: systemHealth.voiceWebhookSecretConfigured, note: systemHealth.voiceWebhookSecretConfigured ? 'Защищён' : 'Не задан' },
              {
                label: 'Telegram-бот и чат админа',
                ok: systemHealth.telegramBotConfigured && systemHealth.telegramAdminChatConfigured,
                note: systemHealth.telegramBotConfigured && systemHealth.telegramAdminChatConfigured ? 'Активен' : 'Не настроен',
              },
              { label: 'SMTP-почта (сброс паролей)', ok: systemHealth.smtpConfigured, note: systemHealth.smtpConfigured ? 'Настроен' : 'Fallback mail()' },
              { label: 'SMS-шлюз (SMS.by / RocketSMS)', ok: systemHealth.smsGatewayConfigured, note: systemHealth.smsGatewayConfigured ? 'Активен' : 'Не настроен' },
              { label: 'Google Calendar Service Account', ok: systemHealth.googleServiceAccountConfigured, note: systemHealth.googleServiceAccountConfigured ? 'Настроен (JWT)' : 'Опционально' },
              { label: 'Секрет авто-биллинга (CRON_SECRET)', ok: systemHealth.cronSecretConfigured, note: systemHealth.cronSecretConfigured ? 'Задан' : 'Не задан' },
            ].map((item) => (
              <div
                key={item.label}
                className="p-3 rounded-[14px] bg-[#F7F8FC] border border-[#ECEEF5] flex items-center justify-between gap-2"
              >
                <span className="font-medium text-[#14141A] truncate" title={item.label}>
                  {item.label}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold shrink-0 ${
                    item.ok
                      ? 'bg-[#E7F8EE] text-[#16804A]'
                      : item.warn
                      ? 'bg-[#FEF3DC] text-[#B26A00]'
                      : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {item.note}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
