import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  CloseCircleIcon,
  LetterIcon,
  LockKeyholeMinimalisticIcon,
  PhoneCallingRoundedIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  EyeIcon,
  EyeClosedIcon,
  UserRoundedIcon,
  ChatRoundDotsIcon,
  MicrophoneIcon,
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
import { LoadingSuccessButton } from '@/components/motion';
import { trackGoal } from '../lib/analytics';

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

type FieldName = 'contact' | 'phone' | 'sphere' | 'email' | 'password' | 'consent';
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

const VoiceWaveLine: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();

  const primaryWavePath =
    'M 0 22 C 20 8, 40 8, 60 22 C 80 36, 100 36, 120 22 C 140 8, 160 8, 180 22 C 200 36, 220 36, 240 22 C 260 8, 280 8, 300 22 C 320 36, 340 36, 360 22 C 380 8, 400 8, 420 22 C 440 36, 460 36, 480 22 C 500 8, 520 8, 540 22 C 560 36, 580 36, 600 22 C 620 8, 640 8, 660 22 C 680 36, 700 36, 720 22';
  const secondaryWavePath =
    'M 0 22 C 30 11, 60 11, 90 22 C 120 33, 150 33, 180 22 C 210 11, 240 11, 270 22 C 300 33, 330 33, 360 22 C 390 11, 420 11, 450 22 C 480 33, 510 33, 540 22 C 570 11, 600 11, 630 22 C 660 33, 690 33, 720 22';

  return (
    <div
      aria-hidden="true"
      className="relative flex-1 h-10 rounded-[14px] bg-[#F5F5F7]/90 border border-black/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.95)] overflow-hidden flex items-center"
    >
      {/* Subtle liquid glass sheen */}
      <div className="pointer-events-none absolute inset-x-10 top-1/2 -translate-y-1/2 h-4 rounded-full bg-emerald-400/15 blur-xl" />
      <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-gradient-to-r from-transparent via-black/[0.06] to-transparent" />

      <div
        className="relative w-full h-full overflow-hidden flex items-center"
        style={{
          maskImage: 'linear-gradient(90deg, transparent 0%, black 14%, black 86%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(90deg, transparent 0%, black 14%, black 86%, transparent 100%)',
        }}
      >
        <motion.svg
          viewBox="0 0 720 44"
          preserveAspectRatio="none"
          className="absolute left-0 top-0 h-full w-[200%] will-change-transform"
          animate={
            prefersReducedMotion
              ? undefined
              : {
                  x: ['0%', '-50%'],
                  scaleY: [0.65, 1.05, 0.78, 1.12, 0.65],
                }
          }
          transition={{
            x: { repeat: Infinity, duration: 5.2, ease: 'linear' },
            scaleY: { repeat: Infinity, duration: 3.4, ease: 'easeInOut' },
          }}
        >
          <path
            d={secondaryWavePath}
            fill="none"
            stroke="rgba(16, 185, 129, 0.38)"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </motion.svg>

        <motion.svg
          viewBox="0 0 720 44"
          preserveAspectRatio="none"
          className="absolute left-0 top-0 h-full w-[200%] blur-[2.5px] opacity-30 will-change-transform"
          animate={
            prefersReducedMotion
              ? undefined
              : {
                  x: ['-50%', '0%'],
                  scaleY: [0.8, 1.2, 0.72, 1.14, 0.8],
                }
          }
          transition={{
            x: { repeat: Infinity, duration: 3.8, ease: 'linear' },
            scaleY: { repeat: Infinity, duration: 2.7, ease: 'easeInOut' },
          }}
        >
          <path
            d={primaryWavePath}
            fill="none"
            stroke="#10B981"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </motion.svg>

        <motion.svg
          viewBox="0 0 720 44"
          preserveAspectRatio="none"
          className="absolute left-0 top-0 h-full w-[200%] will-change-transform"
          animate={
            prefersReducedMotion
              ? undefined
              : {
                  x: ['-50%', '0%'],
                  scaleY: [0.8, 1.2, 0.72, 1.14, 0.8],
                }
          }
          transition={{
            x: { repeat: Infinity, duration: 3.8, ease: 'linear' },
            scaleY: { repeat: Infinity, duration: 2.7, ease: 'easeInOut' },
          }}
        >
          <path
            d={primaryWavePath}
            fill="none"
            stroke="#1d1d1f"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </motion.svg>
      </div>
    </div>
  );
};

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

  // Minimal 3-step Turnkey Lead Form state
  const [contactName, setContactName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('+375 ');
  const [contactChannel, setContactChannel] = useState<LeadContactChannel>('telegram');
  const [businessSphere, setBusinessSphere] = useState(() => leadContext?.initialSphere || '');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [leadSuccessMessage, setLeadSuccessMessage] = useState('');

  const [loading, setLoading] = useState(false);
  const [serverErrorMessage, setServerErrorMessage] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const contactInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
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
    if (ownerPhone.length - rawNext.length === 1 && nextLocal === localPhoneDigits && nextLocal.length > 0) {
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
      nextErrors.sphere = 'Выберите сферу бизнеса или укажите свою';
      firstInvalid ??= 'sphere';
    }

    if (!consentAccepted) {
      nextErrors.consent = 'Подтвердите согласие на обработку данных (Закон РБ № 99-З)';
      firstInvalid ??= 'consent';
    }

    if (firstInvalid) {
      setFieldErrors(nextErrors);
      if (firstInvalid === 'contact') contactInputRef.current?.focus();
      else if (firstInvalid === 'phone') phoneInputRef.current?.focus();
      else if (firstInvalid === 'consent') consentInputRef.current?.focus();
      return;
    }

    setFieldErrors({});
    setLoading(true);
    try {
      const res = await ispSubmitLead({
        contactName: contactName.trim(),
        ownerPhone: '+' + fullPhoneDigits,
        businessSphere: businessSphere.trim(),
        contactChannel,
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
      trackGoal('lead_submitted', { sphere: businessSphere.trim(), channel: contactChannel });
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
      trackGoal('auth_login_success');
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
      businessSphere.trim() ? `Сфера: ${businessSphere.trim()}` : '',
      localPhoneDigits.length === 9 ? `Телефон: ${formatBelarusPhone(localPhoneDigits)}` : '',
    ].filter(Boolean);
    return `https://t.me/voxi_manager?text=${encodeURIComponent(parts.join(' | '))}`;
  }, [contactName, businessSphere, localPhoneDigits]);

  const isLeadMode = mode === 'lead';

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
      className="w-[calc(100%-1.5rem)] max-w-[440px] rounded-[28px] bg-white/90 backdrop-blur-2xl backdrop-saturate-150 border border-white/85 shadow-[0_32px_90px_-24px_rgba(15,23,42,0.26),0_0_0_1px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.95)] p-0 text-[#1d1d1f] overflow-hidden backdrop:bg-black/32 backdrop:backdrop-blur-md open:animate-fadeIn m-auto"
    >
      <div className="p-6 sm:p-7 space-y-5 max-h-[88vh] overflow-y-auto">
        {/* Header */}
        {isLeadMode ? (
          leadSuccessMessage ? (
            <div className="flex justify-end">
              <button
                type="button"
                aria-label="Закрыть окно"
                onClick={() => onClose('dismiss')}
                className="w-9 h-9 rounded-full bg-black/[0.045] hover:bg-black/[0.09] text-[#525252] hover:text-black flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <CloseCircleIcon size={18} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <VoiceWaveLine />
                <button
                  type="button"
                  aria-label="Закрыть окно"
                  onClick={() => onClose('dismiss')}
                  className="w-10 h-10 rounded-full bg-black/[0.045] hover:bg-black/[0.09] text-[#525252] hover:text-black flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <CloseCircleIcon size={18} aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-1">
                <h1
                  id="auth-modal-title"
                  className="font-display text-[22px] font-bold tracking-[-0.03em] leading-tight text-[#1d1d1f]"
                >
                  Подключим Voxi под ключ
                </h1>
                <p className="text-[13px] text-[#6e6e73]">
                  Запуск за 1–2 дня · 0 BYN/мес · 0.65 BYN/мин
                </p>
              </div>
            </div>
          )
        ) : (
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#86868b]">
                VOXI.BY · КАБИНЕТ
              </p>
              <h1
                id="auth-modal-title"
                className="font-display text-[21px] font-bold tracking-[-0.025em] text-[#1d1d1f]"
              >
                {mode === 'reset'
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
              className="w-10 h-10 rounded-full bg-black/[0.045] hover:bg-black/[0.09] text-[#525252] hover:text-black flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <CloseCircleIcon size={18} aria-hidden="true" />
            </button>
          </div>
        )}

        {serverErrorMessage && (
          <div
            id="auth-form-server-error"
            role="alert"
            className="p-3.5 rounded-[14px] bg-[#FFF5F3] border border-[#FE432A]/35 text-[#991B1B] font-medium text-[12.5px]"
          >
            {serverErrorMessage}
          </div>
        )}

        {infoMessage && (
          <div role="status" className="p-3.5 rounded-[14px] bg-[#1d1d1f] text-white font-medium text-[12.5px]">
            {infoMessage}
          </div>
        )}

        {/* Lead Mode */}
        {isLeadMode ? (
          leadSuccessMessage ? (
            <div role="status" className="space-y-4 text-center">
              <div className="w-13 h-13 rounded-full bg-emerald-500/12 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircleIcon size={28} />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-[19px] font-bold tracking-[-0.02em] text-[#1d1d1f]">
                  Заявка отправлена
                </h2>
                <p className="text-[13px] text-[#6e6e73] leading-relaxed">
                  Инженер свяжется с вами ({contactChannel === 'call' ? 'звонком' : contactChannel === 'viber' ? 'в Viber' : 'в Telegram'}) в течение 15 минут.
                </p>
              </div>

              <div className="p-4 rounded-[18px] bg-[#F5F5F7]/90 border border-black/[0.06] text-left space-y-2.5">
                <p className="text-[12.5px] font-semibold text-[#1d1d1f]">
                  Хотите ускорить настройку?
                </p>
                <p className="text-[12px] text-[#6e6e73] leading-relaxed">
                  Скиньте ссылку на сайт или прайс напрямую инженеру в Telegram.
                </p>
                <a
                  href={telegramPrefillUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[42px] px-4 rounded-full bg-[#1d1d1f] hover:bg-black text-white text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <ChatRoundDotsIcon size={16} aria-hidden="true" />
                  <span>Написать в Telegram</span>
                  <ArrowRightIcon size={15} aria-hidden="true" />
                </a>
              </div>

              <div className="space-y-1.5 pt-0.5">
                {!hasTriedVoiceDemo && onOpenVoiceTest && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose('dismiss');
                      onOpenVoiceTest();
                    }}
                    className="w-full min-h-[42px] px-4 rounded-full bg-[#F5F5F7] hover:bg-[#EAEAEF] text-[#1d1d1f] text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <MicrophoneIcon size={16} aria-hidden="true" />
                    <span>Пока ждёте — протестируйте голос ИИ</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onClose('dismiss')}
                  className="w-full min-h-[38px] rounded-full text-[#86868b] hover:text-[#1d1d1f] text-[12.5px] font-medium cursor-pointer transition-colors"
                >
                  Закрыть окно
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleLeadSubmit} method="POST" noValidate className="space-y-4">
              {/* 1. Имя */}
              <div>
                <label htmlFor="lead-contact-name" className="block text-[12.5px] font-medium text-[#1d1d1f] mb-1.5">
                  Как к вам обращаться
                </label>
                <div className="relative">
                  <UserRoundedIcon
                    size={17}
                    className="text-[#86868b] absolute left-3.5 top-3.5 pointer-events-none"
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
                    className={`w-full pl-10 pr-3.5 py-2.5 min-h-[46px] rounded-[14px] bg-[#F5F5F7] hover:bg-[#EFEFF4] focus:bg-white border text-[#1d1d1f] placeholder-[#86868b] text-[16px] sm:text-[14px] focus:outline-none focus:ring-4 focus:ring-black/[0.04] transition-all ${
                      fieldErrors.contact ? 'border-[#FE432A] bg-[#FFF5F3]' : 'border-black/[0.08] focus:border-black/35'
                    }`}
                  />
                </div>
                {fieldErrors.contact && (
                  <p id="lead-error-contact" role="alert" className="mt-1 text-[11.5px] text-[#B91C1C] font-medium">
                    {fieldErrors.contact}
                  </p>
                )}
              </div>

              {/* 2. Телефон + лаконичный выбор Telegram · Звонок · Viber */}
              <div>
                <label htmlFor="lead-owner-phone" className="block text-[12.5px] font-medium text-[#1d1d1f] mb-1.5">
                  Номер телефона
                </label>
                <div className="relative">
                  <PhoneCallingRoundedIcon
                    size={17}
                    className="text-[#86868b] absolute left-3.5 top-3.5 pointer-events-none"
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
                    } py-2.5 min-h-[46px] rounded-[14px] bg-[#F5F5F7] hover:bg-[#EFEFF4] focus:bg-white border text-[#1d1d1f] font-mono text-[16px] sm:text-[14px] focus:outline-none focus:ring-4 focus:ring-black/[0.04] transition-all ${
                      fieldErrors.phone ? 'border-[#FE432A] bg-[#FFF5F3]' : 'border-black/[0.08] focus:border-black/35'
                    }`}
                  />
                  {detectedCarrier && (
                    <span
                      className={`pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-[10.5px] font-semibold px-2 py-0.5 rounded-[8px] border ${detectedCarrier.badgeClass}`}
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

                <div
                  role="radiogroup"
                  aria-label="Где удобнее связаться"
                  className="mt-2 grid grid-cols-3 gap-1 p-1 rounded-[12px] bg-[#F5F5F7] border border-black/[0.05]"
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
                        className={`min-h-[32px] rounded-[9px] text-[12px] font-medium transition-all cursor-pointer ${
                          active
                            ? 'bg-white text-[#1d1d1f] font-semibold shadow-[0_1px_6px_-1px_rgba(15,23,42,0.12),0_0_0_0.5px_rgba(15,23,42,0.06)]'
                            : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Сфера бизнеса */}
              <div>
                <label className="block text-[12.5px] font-medium text-[#1d1d1f] mb-1.5">
                  Сфера бизнеса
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

              {/* Согласие 99-З */}
              <div className="pt-0.5">
                <div className="flex items-start gap-2.5">
                  <input
                    ref={consentInputRef}
                    id="lead-consent-99z"
                    name="consent99z"
                    type="checkbox"
                    checked={consentAccepted}
                    aria-labelledby="lead-consent-99z-label"
                    aria-invalid={fieldErrors.consent ? true : undefined}
                    aria-describedby={fieldErrors.consent ? 'lead-error-consent' : undefined}
                    onChange={(e) => {
                      setConsentAccepted(e.target.checked);
                      clearFieldError('consent');
                    }}
                    required
                    className="mt-0.5 h-4 w-4 rounded border-black/25 text-[#1d1d1f] shrink-0 accent-[#1d1d1f] cursor-pointer"
                  />
                  <div id="lead-consent-99z-label" className="text-[11.5px] text-[#6e6e73] leading-snug">
                    <label htmlFor="lead-consent-99z" className="cursor-pointer">
                      Согласен с
                    </label>{' '}
                    <button
                      type="button"
                      onClick={() => onOpenLegalDoc?.('offer')}
                      className="text-[#1d1d1f] hover:underline font-medium cursor-pointer"
                    >
                      публичной офертой
                    </button>{' '}
                    <label htmlFor="lead-consent-99z" className="cursor-pointer">
                      и обработкой данных по
                    </label>{' '}
                    <button
                      type="button"
                      onClick={() => onOpenLegalDoc?.('privacy')}
                      className="text-[#1d1d1f] hover:underline font-medium cursor-pointer"
                    >
                      Закону РБ №{'\u00A0'}99‑З
                    </button>
                  </div>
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
                className="w-full h-12 rounded-full bg-[#1d1d1f] hover:bg-black disabled:bg-[#1d1d1f] text-white font-semibold text-[14px] shadow-[0_8px_20px_-6px_rgba(15,23,42,0.28)]"
              />

              <div className="flex items-center justify-between text-[12px] text-[#86868b] pt-0.5">
                <a
                  href="https://t.me/voxi_manager"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#1d1d1f] transition-colors"
                >
                  Написать в Telegram →
                </a>
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="hover:text-[#1d1d1f] font-medium transition-colors cursor-pointer"
                >
                  Войти в кабинет
                </button>
              </div>
            </form>
          )
        ) : (
          /* Sign-in / Password Reset Mode */
          <form onSubmit={handleAuthSubmit} method="POST" noValidate className="space-y-4">
            <div>
              <label htmlFor="auth-email" className="block text-[12.5px] font-medium text-[#1d1d1f] mb-1.5">
                Корпоративный Email
              </label>
              <div className="relative">
                <LetterIcon
                  size={17}
                  className="text-[#86868b] absolute left-3.5 top-3.5 pointer-events-none"
                  aria-hidden="true"
                />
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
                  className={`w-full pl-10 pr-4 py-2.5 min-h-[46px] rounded-[14px] bg-[#F5F5F7] hover:bg-[#EFEFF4] focus:bg-white border text-[#1d1d1f] placeholder-[#86868b] text-[16px] sm:text-[14px] focus:outline-none focus:ring-4 focus:ring-black/[0.04] transition-all read-only:opacity-65 ${
                    fieldErrors.email ? 'border-[#FE432A] bg-[#FFF5F3]' : 'border-black/[0.08] focus:border-black/35'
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
                  <label htmlFor="auth-password" className="block text-[12.5px] font-medium text-[#1d1d1f]">
                    Пароль
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-[11.5px] text-[#6e6e73] hover:text-[#1d1d1f] transition-colors cursor-pointer"
                    >
                      Забыли пароль?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <LockKeyholeMinimalisticIcon
                    size={17}
                    className="text-[#86868b] absolute left-3.5 top-3.5 pointer-events-none"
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
                    className={`w-full pl-10 pr-11 py-2.5 min-h-[46px] rounded-[14px] bg-[#F5F5F7] hover:bg-[#EFEFF4] focus:bg-white border text-[#1d1d1f] placeholder-[#86868b] text-[16px] sm:text-[14px] focus:outline-none focus:ring-4 focus:ring-black/[0.04] transition-all ${
                      fieldErrors.password ? 'border-[#FE432A] bg-[#FFF5F3]' : 'border-black/[0.08] focus:border-black/35'
                    }`}
                  />
                  <button
                    type="button"
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-[#86868b] hover:text-[#1d1d1f] p-1 rounded-full cursor-pointer"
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
              className="w-full h-12 rounded-full bg-[#1d1d1f] hover:bg-black disabled:bg-[#1d1d1f] text-white font-semibold text-[14px] shadow-[0_8px_20px_-6px_rgba(15,23,42,0.28)]"
            />

            <div className="flex items-center justify-between text-[12px] text-[#86868b] pt-0.5">
              <span>{mode === 'signin' ? 'Ещё нет кабинета?' : 'Вспомнили пароль?'}</span>
              <button
                type="button"
                onClick={() => switchMode(mode === 'signin' ? 'lead' : 'signin')}
                className="text-[#1d1d1f] hover:underline font-medium cursor-pointer"
              >
                {mode === 'signin' ? 'Оставить заявку' : 'Войти по паролю'}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
};
