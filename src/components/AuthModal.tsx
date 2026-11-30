import React, { useState, useEffect, useRef } from 'react';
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
} from '@solar-icons/react/bold-duotone';
import {
  getIspDbStatus,
  ispConfirmResetPassword,
  ispResetPassword,
  ispSignIn,
  ispSubmitLead,
  IspWorkspaceBundle,
} from '../lib/ispDbClient';
import { UserSession } from '../types';
import { LegalDocType } from './Footer';
import { BusinessSpherePicker } from './BusinessSpherePicker';
import { LoadingSuccessButton } from '@/components/motion';

export type AuthModalMode = 'lead' | 'signin' | 'signup' | 'reset' | 'confirm_reset';

interface AuthModalProps {
  isOpen: boolean;
  onClose: (reason?: 'dismiss' | 'authenticated') => void;
  onLoginSuccess: (user: UserSession, workspace?: Partial<IspWorkspaceBundle>) => void;
  onOpenLegalDoc?: (doc: LegalDocType) => void;
  initialMode?: AuthModalMode;
  initialResetEmail?: string;
  initialResetToken?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const BY_PHONE_REGEX = /^375(29|33|44|25|17|15|16|21|22|23)\d{7}$/;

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

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess,
  onOpenLegalDoc,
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

  // Turnkey Lead Form state (4 fields)
  const [contactAndCompany, setContactAndCompany] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('+375 ');
  const [businessSphere, setBusinessSphere] = useState('');
  const [unp, setUnp] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(true);
  const [leadSuccessMessage, setLeadSuccessMessage] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [invalidField, setInvalidField] = useState<
    'contact' | 'phone' | 'sphere' | 'unp' | 'email' | 'password' | 'consent' | null
  >(null);

  const contactInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const unpInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const consentInputRef = useRef<HTMLInputElement>(null);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    if (initialResetToken) {
      setMode('confirm_reset');
      if (initialResetEmail) setEmail(initialResetEmail);
    } else if (isOpen) {
      setMode(normalizeMode(initialMode));
      setLeadSuccessMessage('');
    }
  }, [initialResetEmail, initialResetToken, isOpen, initialMode]);

  const switchMode = (nextMode: 'lead' | 'signin' | 'reset' | 'confirm_reset') => {
    setErrorMessage('');
    setInfoMessage('');
    setLeadSuccessMessage('');
    setInvalidField(null);
    setMode(nextMode);
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen) {
      setErrorMessage('');
      setInfoMessage('');
      setInvalidField(null);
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

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setErrorMessage('');
    setInvalidField(null);

    if (!contactAndCompany.trim()) {
      setInvalidField('contact');
      setErrorMessage('Пожалуйста, укажите ваше имя и название компании');
      contactInputRef.current?.focus();
      return;
    }

    const phoneDigits = ownerPhone.replace(/\D+/g, '');
    if (!BY_PHONE_REGEX.test(phoneDigits)) {
      setInvalidField('phone');
      setErrorMessage('Введите корректный белорусский номер руководителя (+375 29/33/44/25/17 XXX-XX-XX)');
      phoneInputRef.current?.focus();
      return;
    }

    if (!businessSphere.trim()) {
      setInvalidField('sphere');
      setErrorMessage('Пожалуйста, выберите сферу бизнеса из списка или впишите свою');
      return;
    }

    const unpDigits = unp.replace(/\D+/g, '');
    if (unpDigits.length > 0 && unpDigits.length !== 9) {
      setInvalidField('unp');
      setErrorMessage('УНП в Республике Беларусь состоит из 9 цифр (либо оставьте поле пустым)');
      unpInputRef.current?.focus();
      return;
    }

    if (!consentAccepted) {
      setInvalidField('consent');
      setErrorMessage('Необходимо согласие на обработку персональных данных (Закон РБ № 99-З)');
      consentInputRef.current?.focus();
      return;
    }

    setLoading(true);
    try {
      const res = await ispSubmitLead({
        contactName: contactAndCompany.trim(),
        companyName: contactAndCompany.trim(),
        ownerPhone: '+' + phoneDigits,
        businessSphere: businessSphere.trim(),
        unp: unpDigits || undefined,
      });
      setLeadSuccessMessage(res.message);
    } catch (err: unknown) {
      setErrorMessage(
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
    setErrorMessage('');
    setInfoMessage('');
    setInvalidField(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      setInvalidField('email');
      setErrorMessage('Пожалуйста, укажите корректный email (например, name@company.by)');
      emailInputRef.current?.focus();
      return;
    }

    if (mode !== 'reset' && (!password || password.length < 6)) {
      setInvalidField('password');
      setErrorMessage('Пароль должен содержать не менее 6 символов');
      passwordInputRef.current?.focus();
      return;
    }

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
      setErrorMessage(localizeAuthError(rawMsg));
    } finally {
      setLoading(false);
    }
  };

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
      className="w-[calc(100%-1.5rem)] max-w-md rounded-[24px] bg-white border border-black/[0.1] shadow-2xl p-0 text-black backdrop:bg-black/65 backdrop:backdrop-blur-sm open:animate-fadeIn m-auto"
    >
      {/* Header */}
      <div className="px-6 sm:px-7 py-5 border-b border-black/[0.08] flex items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#737373] mb-1">
            {mode === 'lead' ? 'ЗАПУСК ЗА 1–2 РАБОЧИХ ДНЯ · БЕЗ АБОНПЛАТЫ' : 'VOXI.BY · КАБИНЕТ КЛИЕНТА'}
          </p>
          <h1 id="auth-modal-title" className="font-display text-xl font-bold tracking-[-0.025em] text-black">
            {mode === 'lead'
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

      {/* Body */}
      <div className="p-6 sm:p-7 space-y-5 max-h-[82vh] overflow-y-auto">
        {errorMessage && (
          <div
            id="auth-form-error"
            role="alert"
            className="p-3.5 rounded-[14px] bg-[#FFF5F3] border border-[#FE432A]/40 text-[#991B1B] font-medium text-[12.5px]"
          >
            {errorMessage}
          </div>
        )}

        {infoMessage && (
          <div role="status" className="p-3.5 rounded-[14px] bg-[#0A0A0A] text-white font-medium text-[12.5px]">
            {infoMessage}
          </div>
        )}

        {mode === 'lead' ? (
          leadSuccessMessage ? (
            <div role="status" className="py-4 space-y-4 text-center">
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
              <div className="p-3.5 rounded-[14px] bg-[#F5F5F5] text-[12px] text-[#404040] text-left space-y-1">
                <div className="font-semibold text-black">Что дальше:</div>
                <div>1. Свяжемся с вами в Telegram / по телефону за 10–15 минут.</div>
                <div>2. Сами соберём сценарий по вашему прайсу и подключим номер.</div>
                <div>3. Выдадим готовый доступ в кабинет (0 BYN/мес, 0.65 BYN/мин в конце месяца).</div>
              </div>
              <button
                type="button"
                onClick={() => onClose('dismiss')}
                className="w-full min-h-[46px] rounded-full bg-black hover:bg-[#171717] text-white text-[13.5px] font-semibold cursor-pointer"
              >
                Отлично, жду звонка
              </button>
            </div>
          ) : (
            <form onSubmit={handleLeadSubmit} method="POST" noValidate className="space-y-4">
              <div className="p-3 rounded-[14px] bg-[#F5F5F5] text-[12px] text-[#404040] flex items-center justify-between gap-2">
                <span>Запуск за 1–2 дня · отмена без штрафов:</span>
                <strong className="font-mono text-black shrink-0">0.65 BYN/мин по факту</strong>
              </div>

              {/* 1. Имя и компания */}
              <div>
                <label htmlFor="lead-contact-company" className="block text-[12.5px] font-semibold text-black mb-1.5">
                  1. Ваше имя и название компании *
                </label>
                <div className="relative">
                  <Buildings2Icon size={17} className="text-[#737373] absolute left-3.5 top-3.5 pointer-events-none" aria-hidden="true" />
                  <input
                    ref={contactInputRef}
                    id="lead-contact-company"
                    name="name"
                    type="text"
                    autoComplete="name"
                    enterKeyHint="next"
                    required
                    aria-invalid={invalidField === 'contact' ? true : undefined}
                    aria-describedby={invalidField === 'contact' ? 'auth-form-error' : undefined}
                    value={contactAndCompany}
                    onChange={(e) => {
                      setContactAndCompany(e.target.value);
                      if (invalidField === 'contact') {
                        setInvalidField(null);
                        setErrorMessage('');
                      }
                    }}
                    placeholder="Алексей, СТО «АвтоГрад»"
                    className={`w-full pl-10 pr-4 py-2.5 min-h-[46px] rounded-[12px] bg-[#F5F5F5] focus:bg-white border text-black text-[16px] sm:text-[14px] focus:outline-none transition-colors ${
                      invalidField === 'contact' ? 'border-[#FE432A]' : 'border-black/[0.1] focus:border-black'
                    }`}
                  />
                </div>
              </div>

              {/* 2. Телефон руководителя */}
              <div>
                <label htmlFor="lead-owner-phone" className="block text-[12.5px] font-semibold text-black mb-1.5">
                  2. Телефон руководителя (Telegram / SMS) *
                </label>
                <div className="relative">
                  <PhoneCallingRoundedIcon size={17} className="text-[#737373] absolute left-3.5 top-3.5 pointer-events-none" aria-hidden="true" />
                  <input
                    ref={phoneInputRef}
                    id="lead-owner-phone"
                    name="tel"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    enterKeyHint="next"
                    required
                    aria-invalid={invalidField === 'phone' ? true : undefined}
                    aria-describedby={invalidField === 'phone' ? 'auth-form-error' : undefined}
                    value={ownerPhone}
                    onChange={(e) => {
                      setOwnerPhone(e.target.value);
                      if (invalidField === 'phone') {
                        setInvalidField(null);
                        setErrorMessage('');
                      }
                    }}
                    placeholder="+375 (29) 123-45-67"
                    className={`w-full pl-10 pr-4 py-2.5 min-h-[46px] rounded-[12px] bg-[#F5F5F5] focus:bg-white border text-black font-mono text-[16px] sm:text-[14px] focus:outline-none transition-colors ${
                      invalidField === 'phone' ? 'border-[#FE432A]' : 'border-black/[0.1] focus:border-black'
                    }`}
                  />
                </div>
              </div>

              {/* 3. Сфера бизнеса РБ с живым поиском + Другое */}
              <div>
                <label className="block text-[12.5px] font-semibold text-black mb-1.5">
                  3. Сфера бизнеса в Беларуси *
                </label>
                <BusinessSpherePicker
                  value={businessSphere}
                  onChange={(nextSphere) => {
                    setBusinessSphere(nextSphere);
                    if (invalidField === 'sphere') {
                      setInvalidField(null);
                      setErrorMessage('');
                    }
                  }}
                  invalid={invalidField === 'sphere'}
                  describedBy={invalidField === 'sphere' ? 'auth-form-error' : undefined}
                />
              </div>

              {/* 4. УНП (опционально на этапе заявки) */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="lead-unp" className="block text-[12.5px] font-semibold text-black">
                    4. УНП организации / ИП (9 цифр)
                  </label>
                  <span id="lead-unp-hint" className="text-[11px] text-[#737373]">
                    можно при подключении
                  </span>
                </div>
                <div className="relative">
                  <DocumentTextIcon size={17} className="text-[#737373] absolute left-3.5 top-3.5 pointer-events-none" aria-hidden="true" />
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
                    aria-invalid={invalidField === 'unp' ? true : undefined}
                    aria-describedby={invalidField === 'unp' ? 'auth-form-error lead-unp-hint' : 'lead-unp-hint'}
                    value={unp}
                    onChange={(e) => {
                      setUnp(e.target.value.replace(/\D+/g, '').slice(0, 9));
                      if (invalidField === 'unp') {
                        setInvalidField(null);
                        setErrorMessage('');
                      }
                    }}
                    placeholder="Например: 193991846"
                    className={`w-full pl-10 pr-4 py-2.5 min-h-[46px] rounded-[12px] bg-[#F5F5F5] focus:bg-white border text-black font-mono text-[16px] sm:text-[14px] focus:outline-none transition-colors ${
                      invalidField === 'unp' ? 'border-[#FE432A]' : 'border-black/[0.1] focus:border-black'
                    }`}
                  />
                </div>
              </div>

              {/* Согласие 99-З */}
              <div className="flex items-start gap-2.5 pt-1">
                <input
                  ref={consentInputRef}
                  id="lead-consent-99z"
                  name="consent99z"
                  type="checkbox"
                  checked={consentAccepted}
                  aria-invalid={invalidField === 'consent' ? true : undefined}
                  onChange={(e) => {
                    setConsentAccepted(e.target.checked);
                    if (invalidField === 'consent') {
                      setInvalidField(null);
                      setErrorMessage('');
                    }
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
                  aria-invalid={invalidField === 'email' ? true : undefined}
                  aria-describedby={invalidField === 'email' ? 'auth-form-error' : undefined}
                  required
                  value={email}
                  readOnly={mode === 'confirm_reset' && Boolean(initialResetEmail)}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (invalidField === 'email') {
                      setInvalidField(null);
                      setErrorMessage('');
                    }
                  }}
                  placeholder="name@company.by"
                  className={`w-full pl-10 pr-4 py-2.5 min-h-[46px] rounded-[12px] bg-[#F5F5F5] focus:bg-white border text-black text-[16px] sm:text-[14px] focus:outline-none transition-colors read-only:opacity-65 ${
                    invalidField === 'email' ? 'border-[#FE432A]' : 'border-black/[0.1] focus:border-black'
                  }`}
                />
              </div>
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
                  <LockKeyholeMinimalisticIcon size={17} className="text-[#737373] absolute left-3.5 top-3.5 pointer-events-none" aria-hidden="true" />
                  <input
                    ref={passwordInputRef}
                    id="auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'confirm_reset' ? 'new-password' : 'current-password'}
                    aria-invalid={invalidField === 'password' ? true : undefined}
                    aria-describedby={invalidField === 'password' ? 'auth-form-error' : undefined}
                    minLength={6}
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (invalidField === 'password') {
                        setInvalidField(null);
                        setErrorMessage('');
                      }
                    }}
                    placeholder="••••••••"
                    className={`w-full pl-10 pr-11 py-2.5 min-h-[46px] rounded-[12px] bg-[#F5F5F5] focus:bg-white border text-black text-[16px] sm:text-[14px] focus:outline-none transition-colors ${
                      invalidField === 'password' ? 'border-[#FE432A]' : 'border-black/[0.1] focus:border-black'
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

        {/* Mode Switcher */}
        <div className="flex items-center justify-between text-[12.5px] text-[#737373] pt-1">
          <span>
            {mode === 'lead'
              ? 'Уже подключены?'
              : mode === 'reset' || mode === 'confirm_reset'
              ? 'Вспомнили пароль?'
              : 'Ещё нет кабинета?'}
          </span>
          <button
            type="button"
            onClick={() => switchMode(mode === 'signin' ? 'lead' : 'signin')}
            className="text-black hover:underline font-semibold cursor-pointer"
          >
            {mode === 'signin' ? 'Оставить заявку под ключ' : 'Войти по паролю'}
          </button>
        </div>

        <div className="text-center text-[11.5px] text-[#737373] flex items-center justify-center gap-1.5 pt-1 border-t border-black/[0.06]">
          <ShieldCheckIcon size={15} className="text-black" aria-hidden="true" />
          <span>Закон РБ №{'\u00A0'}99‑З · ИП{'\u00A0'}Беляков{'\u00A0'}К.{'\u00A0'}О.</span>
        </div>
      </div>
    </dialog>
  );
};
