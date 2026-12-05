import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  CloseCircleIcon,
  LetterIcon,
  LockKeyholeMinimalisticIcon,
  Buildings2Icon,
  PhoneCallingRoundedIcon,
  DocumentTextIcon,
  ArrowRightIcon,
  ShieldCheckIcon,
  CheckCircleIcon,
  EyeIcon,
  EyeClosedIcon,
  UserRoundedIcon,
  ChatRoundDotsIcon,
  LinkMinimalistic2Icon,
  MicrophoneIcon,
  AltArrowDownIcon,
} from '@solar-icons/react/bold-duotone';
import {
  getIspDbStatus,
  ispConfirmResetPassword,
  ispResetPassword,
  ispSignIn,
  ispSubmitLead,
  IspWorkspaceBundle,
  LeadContactChannel,
} from '../lib/ispDbClient';
import { BusinessNiche, UserSession, VoiceId } from '../types';
import { LegalDocType } from './Footer';
import { BusinessSpherePicker } from './BusinessSpherePicker';
import { LoadingSuccessButton, SlidingTabs } from '@/components/motion';

export type AuthModalMode = 'lead' | 'signin' | 'signup' | 'reset' | 'confirm_reset';

export interface AuthModalLeadContext {
  sourcePage?: string;
  sourceNiche?: string;
  initialSphere?: string;
  voiceTestNiche?: BusinessNiche;
  voiceTestVoice?: VoiceId;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
}

interface AuthModalProps {
  isOpen: boolean;
  onClose: (reason?: 'dismiss' | 'authenticated') => void;
  onLoginSuccess: (user: UserSession, workspace?: Partial<IspWorkspaceBundle>) => void;
  onOpenLegalDoc?: (doc: LegalDocType) => void;
  onOpenVoiceTest?: () => void;
  hasTriedVoiceDemo?: boolean;
  leadContext?: AuthModalLeadContext;
  initialMode?: AuthModalMode;
  initialResetEmail?: string;
  initialResetToken?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const BY_PHONE_REGEX = /^375(29|33|44|25|17|15|16|21|22|23)\d{7}$/;
const BY_OPERATOR_CODES = new Set(['29', '33', '44', '25', '17', '15', '16', '21', '22', '23']);

type FieldName = 'contact' | 'phone' | 'sphere' | 'unp' | 'email' | 'password' | 'consent';
type FieldErrors = Partial<Record<FieldName, string>>;

function normalizeMode(m?: AuthModalMode): 'lead' | 'signin' | 'reset' | 'confirm_reset' {
  if (!m || m === 'signup' || m === 'lead') return 'lead';
  return m;
}

function localizeAuthError(msg: string): string {
  const lower = msg.toLowerCase();
  if (lower.includes('invalid login credentials')) return 'Неверный адрес электронной почты или пароль';
  if (lower.includes('rate limit')) return 'Слишком много попыток. Пожалуйста, подождите минуту перед повтором';
  if (lower.includes('invalid email')) return 'Пожалуйста, введите корректный адрес электронной почты';
  return msg;
}

function extractBelarusLocalDigits(raw: string): string {
  let digits = raw.replace(/\D+/g, '');
  if (!digits) return '';

  // Handle pasting a full number right after the prefilled "+375 "
  if (digits.startsWith('375375')) {
    digits = digits.slice(3);
  } else if (digits.startsWith('37580') && digits.length >= 12) {
    digits = '375' + digits.slice(5);
  } else if (digits.startsWith('3750') && digits.length >= 11) {
    digits = '375' + digits.slice(4);
  }

  if (digits.startsWith('375')) {
    return digits.slice(3, 12);
  }
  if (digits.startsWith('80') && digits.length >= 4 && BY_OPERATOR_CODES.has(digits.slice(2, 4))) {
    return digits.slice(2, 11);
  }
  if (digits.startsWith('0') && digits.length >= 3 && BY_OPERATOR_CODES.has(digits.slice(1, 3))) {
    return digits.slice(1, 10);
  }
  if (digits.length >= 2 && BY_OPERATOR_CODES.has(digits.slice(0, 2))) {
    return digits.slice(0, 9);
  }
  if (digits === '3' || digits === '37') {
    return '';
  }
  return digits.slice(0, 9);
}

function formatBelarusPhone(localDigits: string): string {
  const d = localDigits.slice(0, 9);
  if (d.length === 0) return '+375 ';
  if (d.length <= 2) return `+375 (${d}`;
  if (d.length <= 5) return `+375 (${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 7) return `+375 (${d.slice(0, 2)}) ${d.slice(2, 5)}-${d.slice(5)}`;
  return `+375 (${d.slice(0, 2)}) ${d.slice(2, 5)}-${d.slice(5, 7)}-${d.slice(7, 9)}`;
}

function detectBelarusCarrier(localDigits: string): { name: string; badgeClass: string } | null {
  if (localDigits.length < 2) return null;
  const code = localDigits.slice(0, 2);
  const third = localDigits.slice(2, 3);

  if (code === '44') {
    return { name: 'A1', badgeClass: 'bg-[#FFF1F0] text-[#B91C1C] border-[#B91C1C]/20' };
  }
  if (code === '33') {
    return { name: 'МТС', badgeClass: 'bg-[#FFF1F2] text-[#BE123C] border-[#BE123C]/20' };
  }
  if (code === '25') {
    return { name: 'life:)', badgeClass: 'bg-[#FFFBEB] text-[#92400E] border-[#D97706]/25' };
  }
  if (code === '29') {
    if (third === '1' || third === '3' || third === '6' || third === '9') {
      return { name: 'A1', badgeClass: 'bg-[#FFF1F0] text-[#B91C1C] border-[#B91C1C]/20' };
    }
    if (third === '2' || third === '5' || third === '7' || third === '8') {
      return { name: 'МТС', badgeClass: 'bg-[#FFF1F2] text-[#BE123C] border-[#BE123C]/20' };
    }
    return null;
  }
  if (code === '17' || code === '15' || code === '16' || code === '21' || code === '22' || code === '23') {
    return { name: 'Белтелеком', badgeClass: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#1D4ED8]/20' };
  }
  return null;
}

const CONTACT_CHANNEL_OPTIONS: Array<{ value: LeadContactChannel; label: string }> = [
  { value: 'telegram', label: 'Telegram' },
  { value: 'call', label: 'Звонок' },
  { value: 'viber', label: 'Viber' },
];

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess,
  onOpenLegalDoc,
  onOpenVoiceTest,
  hasTriedVoiceDemo = false,
  leadContext,
  initialMode,
  initialResetEmail,
  initialResetToken,
}) => {
  const [mode, setMode] = useState<'lead' | 'signin' | 'reset' | 'confirm_reset'>(
    initialResetToken ? 'confirm_reset' : normalizeMode(initialMode)
  );

  // Sign-in / Reset state
  const [email, setEmail] = useState(initialResetEmail || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Turnkey Lead Form state
  const [contactName, setContactName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('+375 ');
  const [contactChannel, setContactChannel] = useState<LeadContactChannel>('telegram');
  const [telegramUsername, setTelegramUsername] = useState('');
  const [businessSphere, setBusinessSphere] = useState(() => leadContext?.initialSphere || '');
  const [unp, setUnp] = useState('');
  const [showCommentBlock, setShowCommentBlock] = useState(false);
  const [commentOrLink, setCommentOrLink] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [leadSuccessMessage, setLeadSuccessMessage] = useState('');

  const [loading, setLoading] = useState(false);
  const [serverErrorMessage, setServerErrorMessage] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const contactInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const unpInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const consentInputRef = useRef<HTMLInputElement>(null);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);

  const localPhoneDigits = useMemo(() => extractBelarusLocalDigits(ownerPhone), [ownerPhone]);
  const detectedCarrier = useMemo(() => detectBelarusCarrier(localPhoneDigits), [localPhoneDigits]);

  const clearFieldError = (field: FieldName) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (serverErrorMessage) setServerErrorMessage('');
  };

  useEffect(() => {
    if (initialResetToken) {
      setMode('confirm_reset');
      if (initialResetEmail) setEmail(initialResetEmail);
    } else if (isOpen) {
      setMode(normalizeMode(initialMode));
      setLeadSuccessMessage('');
      if (leadContext?.initialSphere && !businessSphere) {
        setBusinessSphere(leadContext.initialSphere);
      }
    }
  }, [initialResetEmail, initialResetToken, isOpen, initialMode, leadContext?.initialSphere]);

  const switchMode = (nextMode: 'lead' | 'signin' | 'reset' | 'confirm_reset') => {
    setServerErrorMessage('');
    setInfoMessage('');
    setLeadSuccessMessage('');
    setFieldErrors({});
    setMode(nextMode);
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen) {
      setServerErrorMessage('');
      setInfoMessage('');
      setFieldErrors({});
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const isPointerOutside = (e: React.PointerEvent<HTMLDialogElement>, dialog: HTMLDialogElement) => {
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  };

  const hasStackedDialogOnTop = () => {
    const openDialogs = document.querySelectorAll('dialog[open]');
    return openDialogs.length > 1 && openDialogs[openDialogs.length - 1] !== dialogRef.current;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDialogElement>) => {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const dialog = dialogRef.current;
    if (!dialog || hasStackedDialogOnTop()) {
      pressedOutsideRef.current = false;
      return;
    }
    pressedOutsideRef.current = isPointerOutside(e, dialog);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDialogElement>) => {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const dialog = dialogRef.current;
    if (!dialog || hasStackedDialogOnTop()) {
      pressedOutsideRef.current = false;
      return;
    }
    if (pressedOutsideRef.current && isPointerOutside(e, dialog)) {
      onClose();
    }
    pressedOutsideRef.current = false;
  };

  const handleCancel = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    if (hasStackedDialogOnTop()) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const handlePhoneChange = (rawNext: string) => {
    let nextLocal = extractBelarusLocalDigits(rawNext);
    // Allow smooth backspacing through mask punctuation like ") " or "-"
    if (rawNext.length < ownerPhone.length && nextLocal === localPhoneDigits && nextLocal.length > 0) {
      nextLocal = nextLocal.slice(0, -1);
    }
    setOwnerPhone(formatBelarusPhone(nextLocal));
    clearFieldError('phone');
  };

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setServerErrorMessage('');

    const nextErrors: FieldErrors = {};
    let firstInvalid: FieldName | null = null;

    if (!contactName.trim()) {
      nextErrors.contact = 'Укажите, как к вам обращаться';
      firstInvalid ??= 'contact';
    }

    const fullPhoneDigits = '375' + localPhoneDigits;
    if (!BY_PHONE_REGEX.test(fullPhoneDigits)) {
      nextErrors.phone = 'Введите корректный номер в Беларуси (+375 XX XXX-XX-XX)';
      firstInvalid ??= 'phone';
    }

    if (!businessSphere.trim()) {
      nextErrors.sphere = 'Выберите сферу бизнеса из списка или укажите свою';
      firstInvalid ??= 'sphere';
    }

    const unpDigits = unp.replace(/\D+/g, '');
    if (unpDigits.length > 0 && unpDigits.length !== 9) {
      nextErrors.unp = 'УНП в Беларуси состоит из 9 цифр (или оставьте поле пустым)';
      firstInvalid ??= 'unp';
    }

    if (!consentAccepted) {
      nextErrors.consent = 'Подтвердите согласие на обработку персональных данных (Закон РБ № 99-З)';
      firstInvalid ??= 'consent';
    }

    if (firstInvalid) {
      setFieldErrors(nextErrors);
      if (firstInvalid === 'contact') contactInputRef.current?.focus();
      else if (firstInvalid === 'phone') phoneInputRef.current?.focus();
      else if (firstInvalid === 'unp') unpInputRef.current?.focus();
      else if (firstInvalid === 'consent') consentInputRef.current?.focus();
      return;
    }

    setFieldErrors({});
    setLoading(true);
    try {
      const cleanTg = telegramUsername.trim().replace(/^@+/, '');
      const res = await ispSubmitLead({
        contactName: contactName.trim(),
        companyName: companyName.trim() || undefined,
        ownerPhone: '+' + fullPhoneDigits,
        businessSphere: businessSphere.trim(),
        unp: unpDigits || undefined,
        contactChannel,
        telegramUsername: contactChannel === 'telegram' && cleanTg ? '@' + cleanTg : undefined,
        commentOrLink: commentOrLink.trim() || undefined,
        sourcePage:
          leadContext?.sourcePage ||
          (typeof window !== 'undefined' ? window.location.pathname : undefined),
        sourceNiche: leadContext?.sourceNiche,
        voiceTestNiche: leadContext?.voiceTestNiche,
        voiceTestVoice: leadContext?.voiceTestVoice,
        utmSource: leadContext?.utmSource,
        utmMedium: leadContext?.utmMedium,
        utmCampaign: leadContext?.utmCampaign,
        utmContent: leadContext?.utmContent,
        utmTerm: leadContext?.utmTerm,
      });
      setLeadSuccessMessage(res.message);
    } catch (err: unknown) {
      setServerErrorMessage(
        err instanceof Error
          ? err.message
          : 'Не удалось отправить заявку. Напишите нам напрямую в Telegram @voxi_manager.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setServerErrorMessage('');
    setInfoMessage('');

    const nextErrors: FieldErrors = {};
    let firstInvalid: FieldName | null = null;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      nextErrors.email = 'Укажите корректный email (например, name@company.by)';
      firstInvalid ??= 'email';
    }

    if (mode !== 'reset' && (!password || password.length < 6)) {
      nextErrors.password = 'Пароль должен содержать не менее 6 символов';
      firstInvalid ??= 'password';
    }

    if (firstInvalid) {
      setFieldErrors(nextErrors);
      if (firstInvalid === 'email') emailInputRef.current?.focus();
      else if (firstInvalid === 'password') passwordInputRef.current?.focus();
      return;
    }

    setFieldErrors({});
    setLoading(true);
    try {
      const ispStatus = await getIspDbStatus();
      if (!ispStatus.available || !ispStatus.configured || !ispStatus.connected) {
        throw new Error('Сервис временно недоступен. Попробуйте позже или напишите в поддержку.');
      }

      if (mode === 'reset') {
        const msg = await ispResetPassword(trimmedEmail);
        setInfoMessage(msg);
        return;
      }

      if (mode === 'confirm_reset' && initialResetToken) {
        const bundle = await ispConfirmResetPassword(trimmedEmail, initialResetToken, password);
        onLoginSuccess(bundle.user, bundle);
        onClose('authenticated');
        return;
      }

      const bundle = await ispSignIn(trimmedEmail, password);
      onLoginSuccess(bundle.user, bundle);
      onClose('authenticated');
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : 'Ошибка авторизации';
      setServerErrorMessage(localizeAuthError(rawMsg));
    } finally {
      setLoading(false);
    }
  };

  const telegramPrefillUrl = useMemo(() => {
    const parts = [
      'Здравствуйте! Оставил(а) заявку на подключение Voxi.by.',
      contactName.trim() ? `Имя: ${contactName.trim()}` : '',
      companyName.trim() ? `Компания: ${companyName.trim()}` : '',
      businessSphere.trim() ? `Сфера: ${businessSphere.trim()}` : '',
      localPhoneDigits.length === 9 ? `Телефон: ${formatBelarusPhone(localPhoneDigits)}` : '',
    ].filter(Boolean);
    return `https://t.me/voxi_manager?text=${encodeURIComponent(parts.join(' | '))}`;
  }, [contactName, companyName, businessSphere, localPhoneDigits]);

  const isLeadMode = mode === 'lead';
  const showModeTabs = mode === 'lead' || mode === 'signin';

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as React.DialogHTMLAttributes<HTMLDialogElement>)}
      aria-labelledby="auth-modal-title"
      onCancel={handleCancel}
      onClose={() => {
        if (!hasStackedDialogOnTop()) onClose();
      }}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      className={`w-[calc(100%-1.5rem)] ${
        isLeadMode ? 'max-w-lg' : 'max-w-md'
      } rounded-[24px] bg-white border border-black/[0.1] shadow-2xl p-0 text-black backdrop:bg-black/65 backdrop:backdrop-blur-sm open:animate-fadeIn m-auto transition-[max-width] duration-200`}
    >
      {/* Header */}
      <div className="px-6 sm:px-7 pt-5 pb-4 border-b border-black/[0.08] space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#737373] mb-1">
              {isLeadMode ? 'ЗАПУСК ЗА 1–2 РАБОЧИХ ДНЯ · БЕЗ АБОНПЛАТЫ' : 'VOXI.BY · КАБИНЕТ КЛИЕНТА'}
            </p>
            <h1 id="auth-modal-title" className="font-display text-xl font-bold tracking-[-0.025em] text-black">
              {isLeadMode
                ? 'Оставить заявку на подключение'
                : mode === 'reset'
                ? 'Восстановление доступа'
                : mode === 'confirm_reset'
                ? 'Новый пароль'
                : 'Вход в кабинет'}
            </h1>
          </div>
          <button
            type="button"
            aria-label="Закрыть окно"
            onClick={() => onClose('dismiss')}
            className="w-11 h-11 rounded-full bg-[#F5F5F5] hover:bg-black hover:text-white text-[#525252] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <CloseCircleIcon size={18} aria-hidden="true" />
          </button>
        </div>

        {showModeTabs && !leadSuccessMessage && (
          <SlidingTabs<'lead' | 'signin'>
            ariaLabel="Режим окна: заявка или вход"
            value={mode}
            onChange={(next) => switchMode(next)}
            options={[
              { value: 'lead', label: 'Оставить заявку' },
              { value: 'signin', label: 'Войти в кабинет' },
            ]}
            className="w-full grid grid-cols-2 bg-[#F5F5F5] border-black/[0.08] p-1"
            tabClassName="w-full min-h-[38px] text-[13px] font-semibold"
            activePillClassName="bg-white shadow-sm"
          />
        )}
      </div>

      {/* Body */}
      <div className="p-6 sm:p-7 space-y-5 max-h-[82vh] overflow-y-auto">
        {serverErrorMessage && (
          <div
            id="auth-form-server-error"
            role="alert"
            className="p-3.5 rounded-[14px] bg-[#FFF5F3] border border-[#FE432A]/40 text-[#991B1B] font-medium text-[12.5px]"
          >
            {serverErrorMessage}
          </div>
        )}

        {infoMessage && (
          <div role="status" className="p-3.5 rounded-[14px] bg-[#0A0A0A] text-white font-medium text-[12.5px]">
            {infoMessage}
          </div>
        )}

        {isLeadMode ? (
          leadSuccessMessage ? (
            <div role="status" className="py-2 space-y-4 text-center">
              <div className="w-14 h-14 rounded-full bg-[#6BFF91] text-black flex items-center justify-center mx-auto">
                <CheckCircleIcon size={30} />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-lg font-bold text-black">
                  Заявка отправлена инженеру!
                </h2>
                <p className="text-[13px] text-[#525252] leading-relaxed">
                  {leadSuccessMessage}
                </p>
              </div>
              <div className="p-3.5 rounded-[14px] bg-[#F5F5F5] text-[12px] text-[#404040] text-left space-y-1.5">
                <div className="font-semibold text-black">Что дальше:</div>
                <div>
                  1. Свяжемся с вами ({contactChannel === 'call' ? 'звонком' : contactChannel === 'viber' ? 'в Viber' : 'в Telegram'}) за 10–15 минут.
                </div>
                <div>2. Сами соберём сценарий по вашему прайсу и подключим номер.</div>
                <div>3. Выдадим готовый доступ в кабинет (0 BYN/мес, 0.65 BYN/мин в конце месяца).</div>
              </div>

              {/* Прогрессивное ускорение без давления */}
              <div className="p-4 rounded-[16px] bg-[#FAFAFA] border border-black/[0.08] text-left space-y-2.5">
                <p className="text-[12.5px] font-semibold text-black leading-snug">
                  Хотите ускорить настройку?
                </p>
                <p className="text-[12px] text-[#525252] leading-relaxed">
                  Скиньте ссылку на ваш сайт/прайс или напишите инженеру напрямую в Telegram — мы начнём сборку сценария ещё быстрее.
                </p>
                <a
                  href={telegramPrefillUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] px-4 rounded-full bg-black hover:bg-[#171717] text-white text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <ChatRoundDotsIcon size={16} aria-hidden="true" />
                  <span>Написать инженеру в Telegram</span>
                  <ArrowRightIcon size={15} aria-hidden="true" />
                </a>
              </div>

              <div className="space-y-2 pt-1">
                {!hasTriedVoiceDemo && onOpenVoiceTest && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose('dismiss');
                      onOpenVoiceTest();
                    }}
                    className="w-full min-h-[44px] px-4 rounded-full bg-[#F5F5F5] hover:bg-[#EBEBEB] border border-black/[0.08] text-black text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <MicrophoneIcon size={16} aria-hidden="true" />
                    <span>Пока ждёте ответа — протестируйте голос ИИ</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onClose('dismiss')}
                  className="w-full min-h-[42px] rounded-full text-[#525252] hover:text-black text-[13px] font-medium cursor-pointer transition-colors"
                >
                  Отлично, закрыть окно
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleLeadSubmit} method="POST" noValidate className="space-y-4">
              <div className="p-3 rounded-[14px] bg-[#F5F5F5] text-[12px] text-[#404040] flex items-center justify-between gap-2">
                <span>Запуск за 1–2 дня · отмена без штрафов:</span>
                <strong className="font-mono text-black shrink-0">0.65 BYN/мин по факту</strong>
              </div>

              {/* Имя * + Компания (необязательно) в одну строку на десктопе */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="lead-contact-name" className="block text-[12.5px] font-semibold text-black mb-1.5">
                    Ваше имя *
                  </label>
                  <div className="relative">
                    <UserRoundedIcon
                      size={17}
                      className="text-[#737373] absolute left-3.5 top-3.5 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      ref={contactInputRef}
                      id="lead-contact-name"
                      name="name"
                      type="text"
                      autoComplete="given-name"
                      enterKeyHint="next"
                      required
                      aria-invalid={fieldErrors.contact ? true : undefined}
                      aria-describedby={fieldErrors.contact ? 'lead-error-contact' : undefined}
                      value={contactName}
                      onChange={(e) => {
                        setContactName(e.target.value);
                        clearFieldError('contact');
                      }}
                      placeholder="Алексей"
                      className={`w-full pl-10 pr-3.5 py-2.5 min-h-[46px] rounded-[12px] bg-[#F5F5F5] focus:bg-white border text-black text-[16px] sm:text-[14px] focus:outline-none transition-colors ${
                        fieldErrors.contact ? 'border-[#FE432A] bg-[#FFF5F3]' : 'border-black/[0.1] focus:border-black'
                      }`}
                    />
                  </div>
                  {fieldErrors.contact && (
                    <p id="lead-error-contact" role="alert" className="mt-1 text-[11.5px] text-[#B91C1C] font-medium">
                      {fieldErrors.contact}
                    </p>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <label htmlFor="lead-company-name" className="block text-[12.5px] font-semibold text-black">
                      Компания
                    </label>
                    <span className="text-[11px] text-[#737373]">необязательно</span>
                  </div>
                  <div className="relative">
                    <Buildings2Icon
                      size={17}
                      className="text-[#737373] absolute left-3.5 top-3.5 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="lead-company-name"
                      name="organization"
                      type="text"
                      autoComplete="organization"
                      enterKeyHint="next"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="СТО «АвтоГрад»"
                      className="w-full pl-10 pr-3.5 py-2.5 min-h-[46px] rounded-[12px] bg-[#F5F5F5] focus:bg-white border border-black/[0.1] focus:border-black text-black text-[16px] sm:text-[14px] focus:outline-none transition-colors"
                    />
                  </div>
                </div>
              </div>

              {/* Телефон с умной маской +375 (XX) XXX-XX-XX и бейджем оператора */}
              <div>
                <label htmlFor="lead-owner-phone" className="block text-[12.5px] font-semibold text-black mb-1.5">
                  Номер телефона *
                </label>
                <div className="relative">
                  <PhoneCallingRoundedIcon
                    size={17}
                    className="text-[#737373] absolute left-3.5 top-3.5 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    ref={phoneInputRef}
                    id="lead-owner-phone"
                    name="tel"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    enterKeyHint="next"
                    required
                    aria-invalid={fieldErrors.phone ? true : undefined}
                    aria-describedby={fieldErrors.phone ? 'lead-error-phone' : undefined}
                    value={ownerPhone}
                    onChange={(e) => handlePhoneChange(e.target.value)}
                    placeholder="+375 (29) 123-45-67"
                    className={`w-full pl-10 ${
                      detectedCarrier ? 'pr-28' : 'pr-4'
                    } py-2.5 min-h-[46px] rounded-[12px] bg-[#F5F5F5] focus:bg-white border text-black font-mono text-[16px] sm:text-[14px] focus:outline-none transition-colors ${
                      fieldErrors.phone ? 'border-[#FE432A] bg-[#FFF5F3]' : 'border-black/[0.1] focus:border-black'
                    }`}
                  />
                  {detectedCarrier && (
                    <span
                      className={`pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-[10.5px] font-semibold px-2 py-0.5 rounded-[7px] border ${detectedCarrier.badgeClass}`}
                    >
                      {detectedCarrier.name}
                    </span>
                  )}
                </div>
                {fieldErrors.phone && (
                  <p id="lead-error-phone" role="alert" className="mt-1 text-[11.5px] text-[#B91C1C] font-medium">
                    {fieldErrors.phone}
                  </p>
                )}
              </div>

              {/* Канал связи: Telegram / Звонок / Viber + опциональный @username для Telegram */}
              <div className="space-y-2">
                <span className="block text-[12.5px] font-semibold text-black">
                  Где удобнее связаться?
                </span>
                <div
                  role="radiogroup"
                  aria-label="Предпочтительный канал связи"
                  className="grid grid-cols-3 gap-1.5 p-1 rounded-[12px] bg-[#F5F5F5] border border-black/[0.08]"
                >
                  {CONTACT_CHANNEL_OPTIONS.map((opt) => {
                    const active = contactChannel === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setContactChannel(opt.value)}
                        className={`min-h-[38px] rounded-[9px] text-[12.5px] font-semibold transition-all cursor-pointer ${
                          active
                            ? 'bg-black text-white shadow-xs'
                            : 'text-[#525252] hover:text-black hover:bg-white/70'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {contactChannel === 'telegram' && (
                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className="font-mono text-[13px] font-semibold text-[#737373] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    >
                      @
                    </span>
                    <input
                      id="lead-telegram-username"
                      name="telegramUsername"
                      type="text"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={telegramUsername}
                      onChange={(e) => setTelegramUsername(e.target.value.replace(/^@+/, '').replace(/\s+/g, ''))}
                      placeholder="username в Telegram (если поиск по номеру скрыт)"
                      aria-label="Ваш username в Telegram (необязательно)"
                      className="w-full pl-8 pr-3.5 py-2 min-h-[40px] rounded-[11px] bg-[#FAFAFA] focus:bg-white border border-black/[0.08] focus:border-black text-black text-[13px] focus:outline-none transition-colors"
                    />
                  </div>
                )}
              </div>

              {/* Сфера бизнеса РБ с живым поиском + Другое */}
              <div>
                <label className="block text-[12.5px] font-semibold text-black mb-1.5">
                  Сфера бизнеса в Беларуси *
                </label>
                <BusinessSpherePicker
                  value={businessSphere}
                  onChange={(nextSphere) => {
                    setBusinessSphere(nextSphere);
                    clearFieldError('sphere');
                  }}
                  invalid={Boolean(fieldErrors.sphere)}
                  describedBy={fieldErrors.sphere ? 'lead-error-sphere' : undefined}
                />
                {fieldErrors.sphere && (
                  <p id="lead-error-sphere" role="alert" className="mt-1 text-[11.5px] text-[#B91C1C] font-medium">
                    {fieldErrors.sphere}
                  </p>
                )}
              </div>

              {/* УНП (опционально) */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="lead-unp" className="block text-[12.5px] font-semibold text-black">
                    УНП организации / ИП (9 цифр)
                  </label>
                  <span id="lead-unp-hint" className="text-[11px] text-[#737373]">
                    можно при подключении
                  </span>
                </div>
                <div className="relative">
                  <DocumentTextIcon
                    size={17}
                    className="text-[#737373] absolute left-3.5 top-3.5 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    ref={unpInputRef}
                    id="lead-unp"
                    name="unp"
                    type="text"
                    inputMode="numeric"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="done"
                    maxLength={9}
                    aria-invalid={fieldErrors.unp ? true : undefined}
                    aria-describedby={fieldErrors.unp ? 'lead-error-unp lead-unp-hint' : 'lead-unp-hint'}
                    value={unp}
                    onChange={(e) => {
                      setUnp(e.target.value.replace(/\D+/g, '').slice(0, 9));
                      clearFieldError('unp');
                    }}
                    placeholder="Например: 193991846"
                    className={`w-full pl-10 pr-4 py-2.5 min-h-[46px] rounded-[12px] bg-[#F5F5F5] focus:bg-white border text-black font-mono text-[16px] sm:text-[14px] focus:outline-none transition-colors ${
                      fieldErrors.unp ? 'border-[#FE432A] bg-[#FFF5F3]' : 'border-black/[0.1] focus:border-black'
                    }`}
                  />
                </div>
                {fieldErrors.unp && (
                  <p id="lead-error-unp" role="alert" className="mt-1 text-[11.5px] text-[#B91C1C] font-medium">
                    {fieldErrors.unp}
                  </p>
                )}
              </div>

              {/* Скрытый раскрывающийся блок: ссылка на сайт, Instagram или комментарий */}
              <div>
                <button
                  type="button"
                  aria-expanded={showCommentBlock}
                  onClick={() => setShowCommentBlock((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#525252] hover:text-black transition-colors cursor-pointer"
                >
                  <LinkMinimalistic2Icon size={15} aria-hidden="true" />
                  <span>{showCommentBlock ? 'Скрыть ссылку / комментарий' : '+ Ссылка на сайт, Instagram или комментарий'}</span>
                  <AltArrowDownIcon
                    size={14}
                    aria-hidden="true"
                    className={`transition-transform duration-150 ${showCommentBlock ? 'rotate-180' : ''}`}
                  />
                </button>

                {showCommentBlock && (
                  <div className="mt-2">
                    <textarea
                      id="lead-comment-link"
                      name="commentOrLink"
                      rows={2}
                      maxLength={500}
                      value={commentOrLink}
                      onChange={(e) => setCommentOrLink(e.target.value)}
                      placeholder="Например: https://instagram.com/avtograd_minsk или краткое описание задачи"
                      className="w-full px-3.5 py-2.5 rounded-[12px] bg-[#F5F5F5] focus:bg-white border border-black/[0.1] focus:border-black text-black text-[13.5px] focus:outline-none transition-colors resize-none"
                    />
                  </div>
                )}
              </div>

              {/* Согласие 99-З (снято по умолчанию) */}
              <div className="pt-0.5">
                <div className="flex items-start gap-2.5">
                  <input
                    ref={consentInputRef}
                    id="lead-consent-99z"
                    name="consent99z"
                    type="checkbox"
                    checked={consentAccepted}
                    aria-invalid={fieldErrors.consent ? true : undefined}
                    aria-describedby={fieldErrors.consent ? 'lead-error-consent' : undefined}
                    onChange={(e) => {
                      setConsentAccepted(e.target.checked);
                      clearFieldError('consent');
                    }}
                    required
                    className="mt-0.5 h-4 w-4 rounded border-black/25 text-black shrink-0 accent-black cursor-pointer"
                  />
                  <label htmlFor="lead-consent-99z" className="text-[11.5px] text-[#525252] leading-snug">
                    Согласен с{' '}
                    <button
                      type="button"
                      onClick={() => onOpenLegalDoc?.('offer')}
                      className="text-black hover:underline font-semibold cursor-pointer"
                    >
                      публичной офертой
                    </button>{' '}
                    и обработкой данных по{' '}
                    <button
                      type="button"
                      onClick={() => onOpenLegalDoc?.('privacy')}
                      className="text-black hover:underline font-semibold cursor-pointer"
                    >
                      Закону РБ № 99‑З
                    </button>
                    .
                  </label>
                </div>
                {fieldErrors.consent && (
                  <p id="lead-error-consent" role="alert" className="mt-1 pl-6 text-[11.5px] text-[#B91C1C] font-medium">
                    {fieldErrors.consent}
                  </p>
                )}
              </div>

              <LoadingSuccessButton
                type="submit"
                status={loading ? 'loading' : 'idle'}
                loadingLabel="Отправляем заявку…"
                successLabel="Отправлено"
                idleLabel={
                  <>
                    <span>Оставить заявку</span>
                    <ArrowRightIcon size={17} aria-hidden="true" />
                  </>
                }
                className="w-full h-12 rounded-full bg-black hover:bg-[#171717] disabled:bg-[#171717] text-white font-semibold text-[13.5px]"
              />
            </form>
          )
        ) : (
          <form onSubmit={handleAuthSubmit} method="POST" noValidate className="space-y-4">
            <div>
              <label htmlFor="auth-email" className="block text-[12.5px] font-semibold text-black mb-1.5">
                Корпоративный Email
              </label>
              <div className="relative">
                <LetterIcon size={17} className="text-[#737373] absolute left-3.5 top-3.5 pointer-events-none" aria-hidden="true" />
                <input
                  ref={emailInputRef}
                  id="auth-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-invalid={fieldErrors.email ? true : undefined}
                  aria-describedby={fieldErrors.email ? 'auth-error-email' : undefined}
                  required
                  value={email}
                  readOnly={mode === 'confirm_reset' && Boolean(initialResetEmail)}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError('email');
                  }}
                  placeholder="name@company.by"
                  className={`w-full pl-10 pr-4 py-2.5 min-h-[46px] rounded-[12px] bg-[#F5F5F5] focus:bg-white border text-black text-[16px] sm:text-[14px] focus:outline-none transition-colors read-only:opacity-65 ${
                    fieldErrors.email ? 'border-[#FE432A] bg-[#FFF5F3]' : 'border-black/[0.1] focus:border-black'
                  }`}
                />
              </div>
              {fieldErrors.email && (
                <p id="auth-error-email" role="alert" className="mt-1 text-[11.5px] text-[#B91C1C] font-medium">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="auth-password" className="block text-[12.5px] font-semibold text-black">
                    Пароль
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-[11.5px] text-[#525252] hover:text-black underline underline-offset-4 cursor-pointer"
                    >
                      Забыли пароль?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <LockKeyholeMinimalisticIcon
                    size={17}
                    className="text-[#737373] absolute left-3.5 top-3.5 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    ref={passwordInputRef}
                    id="auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'confirm_reset' ? 'new-password' : 'current-password'}
                    aria-invalid={fieldErrors.password ? true : undefined}
                    aria-describedby={fieldErrors.password ? 'auth-error-password' : undefined}
                    minLength={6}
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearFieldError('password');
                    }}
                    placeholder="••••••••"
                    className={`w-full pl-10 pr-11 py-2.5 min-h-[46px] rounded-[12px] bg-[#F5F5F5] focus:bg-white border text-black text-[16px] sm:text-[14px] focus:outline-none transition-colors ${
                      fieldErrors.password ? 'border-[#FE432A] bg-[#FFF5F3]' : 'border-black/[0.1] focus:border-black'
                    }`}
                  />
                  <button
                    type="button"
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-[#737373] hover:text-black p-1 rounded-full cursor-pointer"
                  >
                    {showPassword ? <EyeClosedIcon size={17} /> : <EyeIcon size={17} />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p id="auth-error-password" role="alert" className="mt-1 text-[11.5px] text-[#B91C1C] font-medium">
                    {fieldErrors.password}
                  </p>
                )}
              </div>
            )}

            <LoadingSuccessButton
              type="submit"
              status={loading ? 'loading' : infoMessage ? 'success' : 'idle'}
              loadingLabel={
                mode === 'reset'
                  ? 'Отправляем ссылку…'
                  : mode === 'confirm_reset'
                  ? 'Сохраняем пароль…'
                  : 'Выполняем вход…'
              }
              successLabel="Готово"
              idleLabel={
                <>
                  <span>
                    {mode === 'reset'
                      ? 'Отправить ссылку сброса'
                      : mode === 'confirm_reset'
                      ? 'Сохранить новый пароль'
                      : 'Войти в кабинет'}
                  </span>
                  <ArrowRightIcon size={17} aria-hidden="true" />
                </>
              }
              className="w-full h-12 rounded-full bg-black hover:bg-[#171717] disabled:bg-[#171717] text-white font-semibold text-[13.5px]"
            />
          </form>
        )}

        {/* Reset mode back link */}
        {(mode === 'reset' || mode === 'confirm_reset') && (
          <div className="flex items-center justify-between text-[12.5px] text-[#737373] pt-1">
            <span>Вспомнили пароль?</span>
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className="text-black hover:underline font-semibold cursor-pointer"
            >
              Войти по паролю
            </button>
          </div>
        )}

        <div className="text-center text-[11.5px] text-[#737373] flex items-center justify-center gap-1.5 pt-2 border-t border-black/[0.06]">
          <ShieldCheckIcon size={15} className="text-black" aria-hidden="true" />
          <span>Закон РБ №{'\u00A0'}99‑З · ИП{'\u00A0'}Беляков{'\u00A0'}К.{'\u00A0'}О.</span>
        </div>
      </div>
    </dialog>
  );
};
