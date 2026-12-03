import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CallChatIcon as CallTransfer,
  CheckCircleIcon as CheckCircle2,
  DisketteIcon as Save,
  ShieldCheckIcon as ShieldCheck,
  RefreshIcon as RefreshCw,
  EyeIcon,
  EyeClosedIcon,
  AltArrowDownIcon as ChevronDown
} from '@solar-icons/react/bold-duotone';
import { AgentConfig, SipSettings, UserSession } from '../../types';
import { testSipNode, testFallbackPhone } from '../../lib/voiceEngineService';
import { CopyButton } from '@/components/motion';
import { ispUpdateNumberRentalMode } from '../../lib/ispDbClient';
import { FieldLabel } from './FieldHelp';

interface PhoneTabProps {
  agent: AgentConfig;
  onSaveAgent: (agent: AgentConfig) => Promise<void> | void;
  sipSettings: SipSettings;
  onSaveSip: (settings: SipSettings) => Promise<void> | void;
  numberRentalMode?: 'own_sip' | 'rental';
  onUserUpdated?: (user: UserSession) => void;
}

const INPUT_CLASS =
  'w-full px-4 py-2.5 min-h-[44px] rounded-[12px] bg-[#F5F5F5] focus:bg-white border border-black/[0.1] focus:border-black text-base sm:text-[13.5px] text-black placeholder:text-[#8C8C8C] focus:outline-none transition-colors';

const WHITE_INPUT_CLASS =
  'w-full px-4 py-2.5 min-h-[44px] rounded-[12px] bg-white border border-black/[0.1] focus:border-black text-base sm:text-[13.5px] text-black placeholder:text-[#8C8C8C] focus:outline-none transition-colors';

const nativeSwitchAttr = { switch: '' } as React.InputHTMLAttributes<HTMLInputElement>;

function buildBaselineSip(sipSettings: SipSettings, agent: AgentConfig, resolvedOwnSip: boolean): SipSettings {
  const fallbackAssigned =
    sipSettings.assignedDid ||
    (sipSettings as SipSettings & { assignedPlatformNumber?: string }).assignedPlatformNumber ||
    '';
  return {
    ...sipSettings,
    assignedDid: fallbackAssigned,
    byoSipMode: resolvedOwnSip,
    fallbackEnabled: sipSettings.fallbackEnabled ?? true,
    fallbackPhone: sipSettings.fallbackPhone || agent.phone || '',
    transferPhone: sipSettings.transferPhone || sipSettings.fallbackPhone || agent.phone || '',
    whisperMessage:
      sipSettings.whisperMessage ||
      'Секунду, перевожу звонок на дежурного менеджера, пожалуйста, оставайтесь на линии...',
    recordingDisclaimerEnabled: sipSettings.recordingDisclaimerEnabled ?? true,
    disclaimerText:
      sipSettings.disclaimerText ||
      'Для контроля качества обслуживания наш разговор записывается.'
  };
}

export const PhoneTab: React.FC<PhoneTabProps> = ({
  agent,
  onSaveAgent,
  sipSettings,
  onSaveSip,
  numberRentalMode,
  onUserUpdated
}) => {
  const resolvedOwnSip = numberRentalMode ? numberRentalMode === 'own_sip' : Boolean(sipSettings.byoSipMode ?? true);
  const baselineSip = useMemo(
    () => buildBaselineSip(sipSettings, agent, resolvedOwnSip),
    [agent, resolvedOwnSip, sipSettings]
  );

  const [localSip, setLocalSip] = useState<SipSettings>(() => baselineSip);
  const transferPhoneRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLocalSip(baselineSip);
  }, [baselineSip]);

  const [rentalRequestNotice, setRentalRequestNotice] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showSipPassword, setShowSipPassword] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [isTestingSip, setIsTestingSip] = useState(false);
  const [sipTestResult, setSipTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const [isTestingTransfer, setIsTestingTransfer] = useState(false);
  const [transferTestResult, setTransferTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const assignedGatewayNumber = localSip.assignedDid?.trim() || '';
  const hasAssignedDid = assignedGatewayNumber !== '' && assignedGatewayNumber.replace(/\D+/g, '').length >= 9;
  const assignedGatewayE164 = hasAssignedDid ? '+' + assignedGatewayNumber.replace(/\D+/g, '') : '';
  const ussdNoAnswer = hasAssignedDid ? `**61*${assignedGatewayE164}**10#` : '';
  const ussdAlways = hasAssignedDid ? `**21*${assignedGatewayE164}#` : '';

  const isDirty = useMemo(() => {
    return (
      Boolean(localSip.byoSipMode) !== Boolean(baselineSip.byoSipMode) ||
      (localSip.callerId || '').trim() !== (baselineSip.callerId || '').trim() ||
      (localSip.sipServer || '').trim() !== (baselineSip.sipServer || '').trim() ||
      (localSip.sipLogin || '').trim() !== (baselineSip.sipLogin || '').trim() ||
      (localSip.sipPassword || '') !== (baselineSip.sipPassword || '') ||
      (localSip.transferPhone || '').trim() !== (baselineSip.transferPhone || '').trim() ||
      (localSip.whisperMessage || '').trim() !== (baselineSip.whisperMessage || '').trim() ||
      Boolean(localSip.recordingDisclaimerEnabled) !== Boolean(baselineSip.recordingDisclaimerEnabled) ||
      (localSip.disclaimerText || '').trim() !== (baselineSip.disclaimerText || '').trim()
    );
  }, [baselineSip, localSip]);

  const handleSelectRentalMode = (useOwnSip: boolean) => {
    setRentalRequestNotice(null);
    setLocalSip((prev) => ({ ...prev, byoSipMode: useOwnSip }));
  };

  const handleTestSip = async () => {
    setIsTestingSip(true);
    setSipTestResult(null);
    const result = await testSipNode({
      sipServer: localSip.sipServer,
      sipLogin: localSip.sipLogin,
      callerId: localSip.callerId || localSip.sipLogin
    });
    setIsTestingSip(false);
    setSipTestResult(result);
  };

  const handleTestTransfer = async () => {
    setIsTestingTransfer(true);
    setTransferTestResult(null);
    const targetPhone = localSip.transferPhone || localSip.fallbackPhone;
    const result = await testFallbackPhone({
      fallbackPhone: targetPhone
    });
    setIsTestingTransfer(false);
    setTransferTestResult(result);
  };

  const handleDiscardChanges = () => {
    setValidationError(null);
    setLocalSip(baselineSip);
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setValidationError(null);
    const transferDigits = (localSip.transferPhone || '').replace(/\D+/g, '');
    if (localSip.transferPhone?.trim() && (transferDigits.length < 9 || transferDigits.length > 15)) {
      setValidationError('Укажите корректный номер для перевода звонка (например, +375 29 123-45-67).');
      transferPhoneRef.current?.focus();
      return;
    }

    setIsSaving(true);
    try {
      const modeChanged = Boolean(localSip.byoSipMode) !== Boolean(baselineSip.byoSipMode);
      await onSaveSip(localSip);
      if (modeChanged) {
        const freshUser = await ispUpdateNumberRentalMode(localSip.byoSipMode ? 'own_sip' : 'rental');
        if (freshUser && onUserUpdated) {
          onUserUpdated(freshUser);
        }
        if (!localSip.byoSipMode && !hasAssignedDid) {
          setRentalRequestNotice(
            'Заявка на выделение номера А1 ВАТС отправлена менеджеру. Подключим номер в рабочее время (09:00–21:00).'
          );
        } else {
          setRentalRequestNotice(null);
        }
      }
      if (localSip.transferPhone && !agent.phone?.trim()) {
        await onSaveAgent({
          ...agent,
          phone: localSip.transferPhone,
          updatedAt: new Date().toISOString()
        });
      }
    } catch {
      // Handled by toast in DashboardLayout
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form
      id="phone-settings-form"
      aria-labelledby="phone-page-heading"
      onSubmit={handleSave}
      noValidate
      className="space-y-5"
    >
      {/* Clean Editorial Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-black/[0.08]">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 id="phone-page-heading" className="font-display text-xl sm:text-2xl font-bold tracking-[-0.03em] text-black">
              Подключение номера
            </h1>
            <span
              className={`font-mono text-[10.5px] font-bold px-2.5 py-0.5 rounded-full ${
                localSip.byoSipMode ? 'bg-[#6BFF91] text-black' : 'bg-[#D8E738] text-black'
              }`}
            >
              {localSip.byoSipMode ? 'Внутренний SIP ВАТС · 0 BYN/мес' : 'Переадресация на ваш SIP-номер · 0 BYN/мес'}
            </span>
          </div>
          <p className="text-[13px] text-[#525252] mt-1">
            Подключение через внутреннюю SIP-линию Виртуальной АТС (А1, МТС, Unitalk, Битрикс24) и номер для перевода на менеджера.
          </p>
        </div>

        <button
          type="submit"
          disabled={isSaving}
          className="min-h-[40px] px-5 rounded-full bg-black hover:bg-[#171717] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors self-start sm:self-auto shrink-0 disabled:opacity-50"
        >
          <Save className="w-4 h-4 text-[#6BFF91]" />
          <span>{isSaving ? 'Сохранение...' : 'Сохранить настройки'}</span>
        </button>
      </div>

      {/* Validation Error & Rental Request Notice */}
      {validationError && (
        <div role="alert" className="p-4 rounded-[16px] bg-[#FFF5F3] border border-[#FE432A]/40 text-[#991B1B] text-[13px] font-semibold">
          {validationError}
        </div>
      )}
      <AnimatePresence>
        {rentalRequestNotice && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="p-4 rounded-[16px] bg-[#0A0A0A] text-white text-[13px] flex items-center gap-2.5 font-medium"
          >
            <CheckCircle2 className="w-4 h-4 text-[#6BFF91] shrink-0" />
            <span>{rentalRequestNotice}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CARD 01: Входящая телефонная линия */}
      <section className="p-5 sm:p-6 rounded-[22px] bg-white border border-black/[0.08] space-y-5">
        <div className="flex items-center gap-3 pb-3.5 border-b border-black/[0.08]">
          <div className="w-8 h-8 rounded-[10px] bg-[#0A0A0A] text-[#6BFF91] flex items-center justify-center font-mono font-bold text-[11.5px] shrink-0">
            01
          </div>
          <div>
            <h2 className="font-display text-[16px] font-bold text-black tracking-[-0.02em]">
              Входящая телефонная линия
            </h2>
            <p className="text-[12px] text-[#737373]">
              Внутренний добавочный Виртуальной АТС клиента (Схема 1 — без оплаты за переадресацию)
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
        <fieldset className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <legend className="visually-hidden">Режим телефонной линии</legend>

          <label
            className={`p-4 sm:p-5 rounded-[18px] text-left transition-colors border cursor-pointer select-none ${
              localSip.byoSipMode
                ? 'bg-[#0A0A0A] text-white border-black'
                : 'bg-[#F5F5F5] text-black border-black/[0.08] hover:bg-[#EBEBEB]'
            }`}
          >
            <input
              type="radio"
              name="sipRentalMode"
              checked={Boolean(localSip.byoSipMode)}
              onChange={() => void handleSelectRentalMode(true)}
              className="visually-hidden"
            />
            <div className="flex items-center justify-between mb-1.5 gap-2">
              <span className="font-display text-[14.5px] font-bold">Виртуальная АТС клиента (SIP)</span>
              <span
                className={`text-[10.5px] px-2.5 py-0.5 rounded-full font-mono font-bold whitespace-nowrap shrink-0 ${
                  localSip.byoSipMode ? 'bg-[#6BFF91] text-black' : 'bg-white text-black border border-black/[0.08]'
                }`}
              >
                0 BYN за вызов
              </span>
            </div>
            <p className={`text-[12px] leading-relaxed ${localSip.byoSipMode ? 'text-white/70' : 'text-[#525252]'}`}>
              Внутренний добавочный номер ВАТС А1, МТС, Unitalk или Битрикс24 — звонок идёт по интернету без доплат оператору.
            </p>
          </label>

          <label
            className={`p-4 sm:p-5 rounded-[18px] text-left transition-colors border cursor-pointer select-none ${
              !localSip.byoSipMode
                ? 'bg-[#0A0A0A] text-white border-black'
                : 'bg-[#F5F5F5] text-black border-black/[0.08] hover:bg-[#EBEBEB]'
            }`}
          >
            <input
              type="radio"
              name="sipRentalMode"
              checked={!localSip.byoSipMode}
              onChange={() => void handleSelectRentalMode(false)}
              className="visually-hidden"
            />
            <div className="flex items-center justify-between mb-1.5 gap-2">
              <span className="font-display text-[14.5px] font-bold">Переадресация с городского / SIM на свой SIP</span>
              <span
                className={`text-[10.5px] px-2.5 py-0.5 rounded-full font-mono font-bold whitespace-nowrap shrink-0 ${
                  !localSip.byoSipMode ? 'bg-[#D8E738] text-black' : 'bg-white text-black border border-black/[0.08]'
                }`}
              >
                Для Белтелеком / SIM
              </span>
            </div>
            <p className={`text-[12px] leading-relaxed ${!localSip.byoSipMode ? 'text-white/70' : 'text-[#525252]'}`}>
              Если основной номер на городском Белтелеком или обычной SIM — переадресация на вашу SIP-линию А1 / МТС / Unitalk.
            </p>
          </label>
        </fieldset>

        {!localSip.byoSipMode ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
              <div>
                <FieldLabel
                  htmlFor="caller-id"
                  label="Ваш рекламный номер (куда звонят клиенты)"
                  helpTitle="Рекламный номер компании"
                  helpText="Действующий номер с вашего сайта, карт или рекламы — он остаётся неизменным для клиентов."
                  helpExample="+375 (29) 600-10-20"
                />
                <input
                  id="caller-id"
                  name="callerId"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={localSip.callerId || ''}
                  onChange={(e) => setLocalSip({ ...localSip, callerId: e.target.value })}
                  placeholder="+375 (29) 600-10-20"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>

              <div>
                <FieldLabel
                  htmlFor="gateway-number"
                  label="Выделенный шлюз Voxi (А1 ВАТС)"
                  helpTitle="Номер голосового шлюза"
                  helpText="Многоканальный номер Виртуальной АТС А1, закреплённый за вашей компанией для переадресации."
                />
                <input
                  id="gateway-number"
                  name="assignedDid"
                  type="text"
                  readOnly
                  value={hasAssignedDid ? assignedGatewayNumber : 'Выделяется менеджером (до 15 мин)'}
                  className={`w-full px-4 py-2.5 min-h-[44px] rounded-[12px] border text-[13px] focus:outline-none ${
                    hasAssignedDid
                      ? 'bg-[#F5F5F5] border-black/[0.08] text-black font-mono font-bold'
                      : 'bg-[#D8E738]/35 border-black/[0.12] text-black font-semibold'
                  }`}
                />
              </div>
            </div>

            {/* USSD Instructions */}
            <div className="p-4 sm:p-5 rounded-[18px] bg-[#F5F5F5] border border-black/[0.06] space-y-3.5">
              <div className="font-display text-[14px] font-bold text-black">
                Коды переадресации (наберите на смартфоне с рабочей SIM-картой)
              </div>

              {hasAssignedDid ? (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-4 rounded-[14px] bg-white border border-black/[0.08] flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-bold text-black">Если не ответили за 10 сек</span>
                          <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#6BFF91] text-black shrink-0">
                            Рекомендуем
                          </span>
                        </div>
                        <p className="text-[12px] text-[#525252] mt-1 leading-relaxed">
                          Сначала звонит ваш телефон. Если занято или не взяли за 10 секунд — отвечает ИИ.
                        </p>
                      </div>
                      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 pt-2.5 border-t border-black/[0.06]">
                        <code className="text-[12px] font-mono font-bold text-black bg-[#F5F5F5] px-2.5 py-1 rounded-[8px] break-all select-all">
                          {ussdNoAnswer}
                        </code>
                        <CopyButton value={ussdNoAnswer} label="Скопировать" />
                      </div>
                    </div>

                    <div className="p-4 rounded-[14px] bg-white border border-black/[0.08] flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-bold text-black">Все звонки сразу на ИИ 24/7</span>
                          <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#F5F5F5] text-black border border-black/[0.08] shrink-0">
                            Автопилот
                          </span>
                        </div>
                        <p className="text-[12px] text-[#525252] mt-1 leading-relaxed">
                          ИИ отвечает с первого гудка и переводит на человека по просьбе клиента.
                        </p>
                      </div>
                      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 pt-2.5 border-t border-black/[0.06]">
                        <code className="text-[12px] font-mono font-bold text-black bg-[#F5F5F5] px-2.5 py-1 rounded-[8px] break-all select-all">
                          {ussdAlways}
                        </code>
                        <CopyButton value={ussdAlways} label="Скопировать" />
                      </div>
                    </div>
                  </div>

                  <div className="text-[12px] text-[#525252]">
                    Отмена любой переадресации:{' '}
                    <code className="font-mono font-bold text-black bg-white px-1.5 py-0.5 rounded border border-black/[0.08]">
                      ##002#
                    </code>
                    .
                  </div>
                </>
              ) : (
                <div className="p-4 rounded-[14px] bg-white border border-black/[0.08] text-[12.5px] text-black leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="font-bold">Номер шлюза в процессе закрепления</div>
                    <p className="text-[12px] text-[#525252] mt-0.5">
                      Готовые USSD-коды появятся здесь сразу после выделения линии А1 ВАТС (обычно до 15 минут).
                    </p>
                  </div>
                  <a
                    href="https://t.me/voxi_manager"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 whitespace-nowrap min-h-[36px] px-4 rounded-full bg-black hover:bg-[#171717] text-white text-[12px] font-semibold inline-flex items-center justify-center transition-colors"
                  >
                    Написать @voxi_manager ↗
                  </a>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="p-4 sm:p-5 rounded-[18px] bg-[#F5F5F5] border border-black/[0.06] space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel
                  htmlFor="sip-server"
                  label="SIP Сервер / Адрес ВАТС"
                  helpTitle="Адрес сервера SIP"
                  helpText="Например: sip.a1.by:5060, sip.mts.by:5060 или ims.beltelecom.by:5060."
                  helpExample="sip.a1.by:5060"
                />
                <input
                  id="sip-server"
                  name="sipServer"
                  type="text"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={localSip.sipServer}
                  onChange={(e) => setLocalSip({ ...localSip, sipServer: e.target.value })}
                  placeholder="sip.a1.by:5060"
                  className={`${WHITE_INPUT_CLASS} font-mono`}
                />
              </div>

              <div>
                <FieldLabel
                  htmlFor="sip-login"
                  label="SIP Логин / Номер линии"
                  helpTitle="Логин учетной записи SIP"
                  helpText="Логин SIP-сотрудника из личного кабинета Виртуальной АТС оператора."
                  helpExample="375445001001"
                />
                <input
                  id="sip-login"
                  name="sipLogin"
                  type="text"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={localSip.sipLogin}
                  onChange={(e) => setLocalSip({ ...localSip, sipLogin: e.target.value })}
                  placeholder="37544XXXXXXX"
                  className={`${WHITE_INPUT_CLASS} font-mono`}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <FieldLabel
                    htmlFor="sip-password"
                    label="SIP Пароль"
                    helpTitle="Пароль SIP-линии"
                    helpText="Пароль для авторизации на SIP-сервере вашего оператора связи."
                  />
                  <button
                    type="button"
                    aria-pressed={showSipPassword}
                    onClick={() => setShowSipPassword(!showSipPassword)}
                    className="voxi-hit-target text-[11.5px] font-medium text-[#737373] hover:text-black flex items-center gap-1 cursor-pointer mb-1.5"
                  >
                    {showSipPassword ? <EyeClosedIcon className="w-3.5 h-3.5" /> : <EyeIcon className="w-3.5 h-3.5" />}
                    <span>{showSipPassword ? 'Скрыть' : 'Показать'}</span>
                  </button>
                </div>
                <input
                  id="sip-password"
                  name="sipPassword"
                  type={showSipPassword ? 'text' : 'password'}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={localSip.sipPassword || ''}
                  onChange={(e) => setLocalSip({ ...localSip, sipPassword: e.target.value })}
                  placeholder="Пароль от SIP-учётки"
                  className={`${WHITE_INPUT_CLASS} font-mono`}
                />
              </div>

              <div>
                <FieldLabel
                  htmlFor="sip-caller-id"
                  label="АОН (Caller ID)"
                  helpTitle="Номер вашей линии"
                  helpText="Номер в формате +375, закреплённый за SIP-линией."
                  helpExample="+375 (29) 600-10-20"
                />
                <input
                  id="sip-caller-id"
                  name="sipCallerId"
                  type="tel"
                  inputMode="tel"
                  value={localSip.callerId || ''}
                  onChange={(e) => setLocalSip({ ...localSip, callerId: e.target.value })}
                  placeholder="+375 (29) ..."
                  className={`${WHITE_INPUT_CLASS} font-mono`}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-black/[0.08]">
              <button
                type="button"
                onClick={handleTestSip}
                disabled={isTestingSip}
                className="min-h-[38px] px-4 rounded-full bg-white hover:bg-black hover:text-white text-black border border-black/[0.12] text-[12px] font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isTestingSip ? 'animate-spin' : ''}`} />
                <span>{isTestingSip ? 'Проверяем связь с АТС...' : 'Проверить подключение SIP'}</span>
              </button>

              {sipTestResult && (
                <span
                  role="status"
                  className={`text-[12px] font-semibold flex items-center gap-1.5 ${
                    sipTestResult.ok ? 'text-[#15803D]' : 'text-[#FE432A]'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{sipTestResult.message}</span>
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      {/* CARD 02: Перевод звонка на сотрудника */}
      <section className="p-5 sm:p-6 rounded-[22px] bg-white border border-black/[0.08] space-y-5">
        <div className="flex items-center gap-3 pb-3.5 border-b border-black/[0.08]">
          <div className="w-8 h-8 rounded-[10px] bg-[#0A0A0A] text-[#D8E738] flex items-center justify-center font-mono font-bold text-[11.5px] shrink-0">
            02
          </div>
          <div>
            <h2 className="font-display text-[16px] font-bold text-black tracking-[-0.02em]">
              Перевод звонка на живого сотрудника
            </h2>
            <p className="text-[12px] text-[#737373]">
              Срабатывает, если клиент просит соединить с менеджером или задаёт нестандартный вопрос
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel
              htmlFor="staff-phone"
              label="Номер сотрудника для перевода"
              required
              helpTitle="Куда переводить звонок"
              helpText="Укажите мобильный или внутренний номер дежурного менеджера (+375), на который бот переключит клиента."
              helpExample="+375 (29) 111-22-33"
            />
            <input
              ref={transferPhoneRef}
              id="staff-phone"
              name="transferPhone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              aria-invalid={validationError ? 'true' : undefined}
              value={localSip.transferPhone}
              onChange={(e) => {
                if (validationError) setValidationError(null);
                setLocalSip({ ...localSip, transferPhone: e.target.value });
              }}
              placeholder="+375 (29) 111-22-33"
              className={`${INPUT_CLASS} font-mono ${validationError ? 'border-[#FE432A] bg-[#FFF5F3]' : ''}`}
            />
          </div>

          <div>
            <FieldLabel
              htmlFor="staff-whisper"
              label="Фраза перед соединением"
              helpTitle="Фраза перед переводом"
              helpText="Эту реплику бот произнесёт клиенту перед тем, как переключить линию."
              helpExample="Секунду, перевожу звонок на администратора..."
            />
            <input
              id="staff-whisper"
              name="whisperMessage"
              type="text"
              value={localSip.whisperMessage}
              onChange={(e) => setLocalSip({ ...localSip, whisperMessage: e.target.value })}
              placeholder="Секунду, перевожу звонок на администратора..."
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-black/[0.08]">
          <button
            type="button"
            onClick={handleTestTransfer}
            disabled={isTestingTransfer}
            className="min-h-[38px] px-4 rounded-full bg-[#F5F5F5] hover:bg-black hover:text-white text-black border border-black/[0.08] text-[12px] font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <CallTransfer className="w-3.5 h-3.5" />
            <span>{isTestingTransfer ? 'Проверяем номер...' : 'Проверить номер перевода'}</span>
          </button>

          {transferTestResult && (
            <span
              role="status"
              className={`text-[12px] font-semibold flex items-center gap-1.5 ${
                transferTestResult.ok ? 'text-[#15803D]' : 'text-[#FE432A]'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{transferTestResult.message}</span>
            </span>
          )}
        </div>
      </section>

      {/* CARD 03: Запись и безопасность (Disclosure) */}
      <details className="group rounded-[22px] bg-white border border-black/[0.08] overflow-hidden">
        <summary className="p-5 flex items-center justify-between text-[13.5px] font-semibold text-black hover:bg-[#F5F5F5] cursor-pointer list-none transition-colors">
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-[10px] bg-[#F5F5F5] border border-black/[0.06] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-black" />
            </span>
            <span>Запись разговоров и Закон РБ № 99-З</span>
          </div>
          <ChevronDown className="w-4 h-4 text-[#737373] transition-transform group-open:rotate-180" />
        </summary>

        <div className="p-5 pt-4 border-t border-black/[0.08] space-y-4 bg-[#F5F5F5]">
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="recording-disclaimer-toggle" className="cursor-pointer">
              <div className="text-[13.5px] font-semibold text-black">
                Предупреждать клиента о записи разговора
              </div>
              <div className="text-[12px] text-[#737373]">
                Обязательное уведомление в начале звонка
              </div>
            </label>
            <input
              id="recording-disclaimer-toggle"
              name="recordingDisclaimerEnabled"
              type="checkbox"
              {...nativeSwitchAttr}
              checked={localSip.recordingDisclaimerEnabled}
              onChange={(e) => setLocalSip({ ...localSip, recordingDisclaimerEnabled: e.target.checked })}
              className="w-4 h-4 accent-black cursor-pointer shrink-0"
            />
          </div>

          {localSip.recordingDisclaimerEnabled && (
            <div>
              <label htmlFor="recording-disclaimer-text" className="text-[12px] font-semibold text-black block mb-1.5">
                Текст предупреждения
              </label>
              <input
                id="recording-disclaimer-text"
                name="disclaimerText"
                type="text"
                value={localSip.disclaimerText}
                onChange={(e) => setLocalSip({ ...localSip, disclaimerText: e.target.value })}
                className={WHITE_INPUT_CLASS}
              />
            </div>
          )}

          <div className="p-4 rounded-[14px] bg-white border border-black/[0.08] text-[12px] text-[#525252] leading-relaxed">
            Учётные записи и журналы звонков Voxi хранятся в Республике Беларусь с шифрованием TLS 1.3 и изоляцией аккаунтов согласно Закону РБ № 99‑З «О защите персональных данных».
          </div>
        </div>
      </details>

      {/* Bottom Save / Sticky Unsaved Changes Bar */}
      {isDirty ? (
        <div
          role="region"
          aria-label="Несохранённые изменения"
          className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] lg:bottom-4 z-20 p-3.5 sm:px-5 rounded-[18px] bg-[#0A0A0A] text-white shadow-xl border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 text-[13px]">
            <span className="w-2 h-2 rounded-full bg-[#D8E738] shrink-0" />
            <span className="font-medium">Есть несохранённые изменения в телефонии</span>
          </div>
          <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
            <button
              type="button"
              onClick={handleDiscardChanges}
              className="min-h-[38px] px-3.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-[12px] font-semibold transition-colors cursor-pointer"
            >
              Сбросить
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[38px] px-5 rounded-full bg-[#6BFF91] hover:bg-[#52F07A] text-black text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? 'Сохраняем...' : 'Сохранить изменения'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={isSaving}
            className="min-h-[42px] px-6 rounded-full bg-black hover:bg-[#171717] text-white text-[13px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4 text-[#6BFF91]" />
            <span>{isSaving ? 'Сохранение...' : 'Сохранить настройки'}</span>
          </button>
        </div>
      )}
    </form>
  );
};
