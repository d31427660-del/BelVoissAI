import React, { useState, useEffect, useRef, useCallback, useId } from 'react';
import {
  EndCallRoundedIcon as PhoneOff,
  PhoneCallingRoundedIcon as Phone,
  MicrophoneIcon as Mic,
  Microphone2Icon as MicOff,
  VolumeLoudIcon as Volume2,
  CloseCircleIcon as Close,
  SendSquareIcon as Send,
  KeyboardIcon as Keyboard,
  CheckCircleIcon as Check,
  MapPointIcon as MapPin,
} from '@solar-icons/react/bold-duotone';
import { NICHE_TEMPLATES } from '../lib/mockData';
import { BusinessNiche, VoiceId, CallLog } from '../types';
import { VoiceSimulator } from '../lib/speechSynth';
import { useSpeechRecognition } from '../lib/useSpeechRecognition';
import {
  requestBotReply,
  NICHE_QUICK_QUESTIONS,
  adaptGreetingForVoice,
  createCallLogFromDialogue,
} from '../lib/botDialogueEngine';
import { playRingingTone, playHangupSound } from '../lib/telephonyAudio';
import { GooThinking, SiriOrb, StreamingReply } from '@/components/motion';
import { VOXI_CONTACTS } from '../lib/contacts';
import { trackGoal } from '../lib/analytics';

interface VoiceTestModalProps {
  isOpen: boolean;
  initialNiche?: BusinessNiche;
  initialVoice?: VoiceId;
  userAgent?: {
    companyName?: string;
    city?: string;
    address?: string;
    phone?: string;
    workingHours?: string;
    pricingAndServices?: string;
    knowledgeBase?: string;
    firstMessage?: string;
    systemPrompt?: string;
  };
  onClose: () => void;
  onCallCompleted?: (log: CallLog) => void;
  onProceedToDashboard: (niche: BusinessNiche, voice: VoiceId) => void;
}

type CallState = 'ready' | 'dialing' | 'connected' | 'ended';

const CATEGORY_TABS: Array<{ id: BusinessNiche; shortLabel: string }> = [
  { id: 'driving_school', shortLabel: 'Автошкола' },
  { id: 'auto_service', shortLabel: 'Автосервис' },
  { id: 'medical_clinic', shortLabel: 'Клиника' },
  { id: 'beauty_salon', shortLabel: 'Салон' },
  { id: 'custom', shortLabel: 'Своя сфера' },
];

export const VoiceTestModal: React.FC<VoiceTestModalProps> = ({
  isOpen,
  initialNiche = 'auto_service',
  initialVoice = 'anna',
  userAgent,
  onClose,
  onCallCompleted,
  onProceedToDashboard,
}) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  const isPresetNiche = (n: BusinessNiche): boolean => CATEGORY_TABS.some((t) => t.id === n);
  const hasUserCompany = Boolean(userAgent?.companyName?.trim());
  const resolvedInitialNiche: BusinessNiche =
    initialNiche === 'custom' && !hasUserCompany
      ? 'auto_service'
      : isPresetNiche(initialNiche)
      ? initialNiche
      : hasUserCompany
      ? 'custom'
      : 'auto_service';

  const getTemplateForNiche = useCallback(
    (niche: BusinessNiche) => {
      if (niche === 'custom') {
        const base = NICHE_TEMPLATES.custom;
        if (userAgent?.companyName?.trim()) {
          return {
            ...base,
            companyName: userAgent.companyName.trim(),
            city: userAgent.city?.trim() || 'Минск',
            address: userAgent.address?.trim() || '',
            phone: userAgent.phone?.trim() || '',
            workingHours: userAgent.workingHours?.trim() || base.workingHours,
            pricingAndServices: userAgent.pricingAndServices?.trim() || base.pricingAndServices,
            knowledgeBase: userAgent.knowledgeBase?.trim() || base.knowledgeBase,
            firstMessage: userAgent.firstMessage?.trim() || base.firstMessage,
            systemPrompt: userAgent.systemPrompt?.trim() || '',
          };
        }
        return {
          ...base,
          companyName: 'Ваша компания (Универсальный SMB)',
          city: 'Минск',
          address: 'г. Минск · Онлайн-приём заявок 24/7',
          pricingAndServices:
            base.pricingAndServices ||
            '1. Первичная консультация и расчёт стоимости: бесплатно\n2. Базовая услуга: от 50 BYN',
        };
      }
      return isPresetNiche(niche) ? NICHE_TEMPLATES[niche] : NICHE_TEMPLATES.auto_service;
    },
    [userAgent]
  );

  const [selectedNiche, setSelectedNiche] = useState<BusinessNiche>(resolvedInitialNiche);
  const [selectedVoice, setSelectedVoice] = useState<VoiceId>(initialVoice);
  const [callState, setCallState] = useState<CallState>('ready');
  const [callDuration, setCallDuration] = useState(0);
  const [isBotSpeaking, setIsBotSpeaking] = useState(false);
  const [isBotThinking, setIsBotThinking] = useState(false);
  const [aiProvider, setAiProvider] = useState<'yandexgpt-lite' | 'local-fallback' | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [showTextInput, setShowTextInput] = useState(false);
  const [customText, setCustomText] = useState('');
  const [transcript, setTranscript] = useState<
    Array<{ speaker: 'assistant' | 'user'; text: string; time: string }>
  >([]);
  const [transferBanner, setTransferBanner] = useState<string | null>(null);

  const transcriptScrollRef = useRef<HTMLDivElement | null>(null);
  const transcriptRef = useRef<Array<{ speaker: 'assistant' | 'user'; text: string; time: string }>>([]);
  const abortControllerRef = useRef<AbortController | null>(null);
  const connectTimerRef = useRef<number | null>(null);
  const ringtoneStopRef = useRef<(() => void) | null>(null);
  const lastBotMessageRef = useRef('');
  const callStateRef = useRef<CallState>('ready');
  const isBotSpeakingRef = useRef(false);
  const isBotThinkingRef = useRef(false);
  const selectedNicheRef = useRef<BusinessNiche>(resolvedInitialNiche);
  const selectedVoiceRef = useRef<VoiceId>(initialVoice);
  const callDurationRef = useRef(0);
  const callLoggedRef = useRef(false);
  const onCallCompletedRef = useRef(onCallCompleted);

  useEffect(() => {
    onCallCompletedRef.current = onCallCompleted;
  }, [onCallCompleted]);

  useEffect(() => {
    callDurationRef.current = callDuration;
  }, [callDuration]);

  const flushCompletedCallLog = useCallback(() => {
    if (callLoggedRef.current) return;
    const niche = selectedNicheRef.current;
    const tmpl = getTemplateForNiche(niche);
    const log = createCallLogFromDialogue({
      niche,
      companyName: tmpl.companyName,
      address: tmpl.address,
      phone: tmpl.phone,
      pricingAndServices: tmpl.pricingAndServices,
      durationSeconds: callDurationRef.current,
      messages: transcriptRef.current,
    });
    if (log) {
      callLoggedRef.current = true;
      onCallCompletedRef.current?.(log);
    }
  }, [getTemplateForNiche]);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  useEffect(() => {
    isBotThinkingRef.current = isBotThinking;
    isBotSpeakingRef.current = isBotSpeaking || isBotThinking;
  }, [isBotSpeaking, isBotThinking]);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    selectedNicheRef.current = selectedNiche;
  }, [selectedNiche]);

  useEffect(() => {
    selectedVoiceRef.current = selectedVoice;
  }, [selectedVoice]);

  const currentTemplate = getTemplateForNiche(selectedNiche);
  const quickQuestions = NICHE_QUICK_QUESTIONS[selectedNiche] || NICHE_QUICK_QUESTIONS.auto_service;
  const voiceDisplayName = selectedVoice === 'maxim' ? 'Максим' : 'Анна';
  const liveTtsVoiceLabel = selectedVoice === 'maxim' ? 'Кирилл' : 'Марина';

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const cleanupActiveCallAudio = useCallback(() => {
    if (connectTimerRef.current) {
      window.clearTimeout(connectTimerRef.current);
      connectTimerRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (ringtoneStopRef.current) {
      ringtoneStopRef.current();
      ringtoneStopRef.current = null;
    }
    VoiceSimulator.stop();
  }, []);

  // Bot speech handler with soft mic ignore
  const speakBotMessage = useCallback((textToSpeak: string, voiceOverride?: VoiceId) => {
    const activeVoice = voiceOverride ?? selectedVoiceRef.current;
    isBotSpeakingRef.current = true;
    setIsBotSpeaking(true);
    speechRecognition.setBotSpeaking(true);
    lastBotMessageRef.current = textToSpeak.trim().toLowerCase();

    VoiceSimulator.speak(
      textToSpeak,
      activeVoice,
      () => {
        isBotSpeakingRef.current = true;
        setIsBotSpeaking(true);
        speechRecognition.setBotSpeaking(true);
      },
      () => {
        setIsBotSpeaking(false);
        if (!isBotThinkingRef.current) {
          isBotSpeakingRef.current = false;
          speechRecognition.setBotSpeaking(false);
        }
      }
    );
  }, []);

  // Handle incoming message from user — always reads latest selectedNicheRef & selectedVoiceRef
  const handleUserMessage = useCallback(
    async (userQuery: string) => {
      const clean = userQuery.trim();
      if (!clean || callStateRef.current !== 'connected') return;

      // Barge-in: stop any active bot playback when user clicks a prompt chip or sends input
      VoiceSimulator.stop();
      isBotSpeakingRef.current = false;
      setIsBotSpeaking(false);

      if (lastBotMessageRef.current && clean.length >= 25 && lastBotMessageRef.current === clean.toLowerCase()) {
        return;
      }

      const activeNiche = selectedNicheRef.current;
      const activeVoice = selectedVoiceRef.current;
      const tmpl = getTemplateForNiche(activeNiche);

      setIsBotThinking(true);
      isBotThinkingRef.current = true;
      isBotSpeakingRef.current = true;
      speechRecognition.setBotSpeaking(true);

      const priorHistory = transcriptRef.current.map(({ speaker, text }) => ({ speaker, text }));
      const timeStr = formatTime(callDurationRef.current);
      setTranscript((prev) => [...prev, { speaker: 'user', text: clean, time: timeStr }]);
      setCustomText('');

      if (abortControllerRef.current) abortControllerRef.current.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const { reply, provider } = await requestBotReply(
          clean,
          {
            niche: activeNiche,
            companyName: tmpl.companyName,
            city: tmpl.city,
            address: tmpl.address,
            phone: tmpl.phone,
            workingHours: tmpl.workingHours,
            pricingAndServices: tmpl.pricingAndServices,
            knowledgeBase: tmpl.knowledgeBase,
            systemPrompt: 'systemPrompt' in tmpl ? (tmpl as { systemPrompt?: string }).systemPrompt : undefined,
            voice: activeVoice,
          },
          priorHistory,
          controller.signal
        );

        if (callStateRef.current !== 'connected' || selectedNicheRef.current !== activeNiche || controller.signal.aborted) return;

        const isTransferFromReply = reply.includes('[WARM_TRANSFER_TRIGGERED:');
        const isTransferFromQuery = /соедините с человеком|позовите человека|живой оператор|переведите на оператора|переключите на администратора|перевожу вас на старшего администратора/i.test(clean) || reply.includes('Перевожу вас на старшего администратора');

        const isTransfer = isTransferFromReply || isTransferFromQuery;

        let cleanReply = reply.replace(/\[(WARM_TRANSFER_TRIGGERED)[^\]]*\]\s*/g, '');

        if (isTransfer) {
          cleanReply = 'Перевожу вас на старшего администратора, секунду...';
          const targetPhone = tmpl.phone ? ` (${tmpl.phone})` : '';
          setTransferBanner(`Перевод звонка: соединение со старшим администратором${targetPhone}...`);
        }

        setAiProvider(provider);
        isBotThinkingRef.current = false;
        setIsBotThinking(false);
        const aiTimeStr = formatTime(callDurationRef.current + 1);
        setTranscript((prev) => [...prev, { speaker: 'assistant', text: cleanReply, time: aiTimeStr }]);

        speakBotMessage(cleanReply, activeVoice);
      } catch {
        if (controller.signal.aborted) {
          // Newer user speech already started; do not clobber active bot thinking/speaking flags
          return;
        }
        isBotThinkingRef.current = false;
        isBotSpeakingRef.current = false;
        setIsBotThinking(false);
        if (callStateRef.current === 'connected') {
          speechRecognition.setBotSpeaking(false);
        }
      }
    },
    [getTemplateForNiche, speakBotMessage]
  );

  // Speech Recognition Hook
  const speechRecognition = useSpeechRecognition({
    lang: 'ru-RU',
    silenceDelayMs: 2200,
    onFinalTranscript: (spoken) => {
      if (callStateRef.current === 'connected' && !isBotSpeakingRef.current && !isMuted) {
        handleUserMessage(spoken);
      }
    },
  });

  const {
    isListening,
    interimTranscript,
    audioLevel,
    error: micError,
    startListening,
    stopListening,
    setBotSpeaking,
    setMuted,
    submitNow,
  } = speechRecognition;

  useEffect(() => {
    if (micError) {
      setShowTextInput(true);
    }
  }, [micError]);

  // Auto-scroll transcript
  useEffect(() => {
    if (transcriptScrollRef.current) {
      transcriptScrollRef.current.scrollTo({
        top: transcriptScrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [transcript, interimTranscript]);

  // Call timer
  useEffect(() => {
    let timer: number | null = null;
    if (callState === 'connected') {
      timer = window.setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [callState]);

  // Start call lifecycle — accepts optional nicheOverride & voiceOverride so switching category mid-call uses fresh data immediately
  const beginCall = useCallback(
    (nicheOverride?: BusinessNiche, voiceOverride?: VoiceId) => {
      const targetNiche = nicheOverride ?? selectedNicheRef.current;
      const targetVoice = voiceOverride ?? selectedVoiceRef.current;
      const tmpl = getTemplateForNiche(targetNiche);

      cleanupActiveCallAudio();
      callLoggedRef.current = false;

      callStateRef.current = 'dialing';
      setCallState('dialing');
      setCallDuration(0);
      callDurationRef.current = 0;
      setTranscript([]);
      transcriptRef.current = [];
      setIsBotSpeaking(false);
      setIsBotThinking(false);
      setIsMuted(false);
      setCustomText('');
      setTransferBanner(null);
      VoiceSimulator.unlock();

      startListening();
      isBotSpeakingRef.current = true;
      setBotSpeaking(true);

      ringtoneStopRef.current = playRingingTone();

      connectTimerRef.current = window.setTimeout(() => {
        connectTimerRef.current = null;
        if (ringtoneStopRef.current) {
          ringtoneStopRef.current();
          ringtoneStopRef.current = null;
        }

        callStateRef.current = 'connected';
        setCallState('connected');

        const rawGreeting = tmpl.firstMessage;
        const welcome = adaptGreetingForVoice(rawGreeting, targetVoice, tmpl.companyName, tmpl.companyName);
        const firstEntry = [{ speaker: 'assistant' as const, text: welcome, time: '00:01' }];
        transcriptRef.current = firstEntry;
        setTranscript(firstEntry);

        speakBotMessage(welcome, targetVoice);
      }, 1050);
    },
    [cleanupActiveCallAudio, setBotSpeaking, speakBotMessage, startListening]
  );

  const handleSelectCategory = (nextNiche: BusinessNiche) => {
    flushCompletedCallLog();
    selectedNicheRef.current = nextNiche;
    setSelectedNiche(nextNiche);
    setCustomText('');

    if (callStateRef.current === 'connected' || callStateRef.current === 'dialing') {
      // Restart call immediately with the NEW category data
      beginCall(nextNiche, selectedVoiceRef.current);
    } else {
      cleanupActiveCallAudio();
      callStateRef.current = 'ready';
      setCallState('ready');
      setTranscript([]);
      transcriptRef.current = [];
      setCallDuration(0);
      callDurationRef.current = 0;
    }
  };

  const handleSelectVoice = (nextVoice: VoiceId) => {
    flushCompletedCallLog();
    selectedVoiceRef.current = nextVoice;
    setSelectedVoice(nextVoice);
    if (callStateRef.current === 'connected' || callStateRef.current === 'dialing') {
      beginCall(selectedNicheRef.current, nextVoice);
    }
  };

  const handleHangup = useCallback(() => {
    flushCompletedCallLog();
    cleanupActiveCallAudio();
    playHangupSound();
    stopListening();
    isBotSpeakingRef.current = false;
    setIsBotSpeaking(false);
    setIsBotThinking(false);
    callStateRef.current = 'ended';
    setCallState('ended');
  }, [cleanupActiveCallAudio, flushCompletedCallLog, stopListening]);

  // Native <dialog> lifecycle + Safari light-dismiss fallback (Modern Web Guidance)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      selectedNicheRef.current = resolvedInitialNiche;
      setSelectedNiche(resolvedInitialNiche);
      selectedVoiceRef.current = initialVoice;
      setSelectedVoice(initialVoice);
      callLoggedRef.current = false;
      callStateRef.current = 'ready';
      setCallState('ready');
      setTranscript([]);
      transcriptRef.current = [];
      setCallDuration(0);
      callDurationRef.current = 0;
      setIsBotSpeaking(false);
      setIsBotThinking(false);
      setAiProvider(null);
      setIsMuted(false);
      setShowTextInput(false);

      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // ignore
        }
      }
    } else {
      cleanupActiveCallAudio();
      stopListening();
      if (dialog.open) {
        dialog.close();
      }
    }
  }, [isOpen, initialNiche, initialVoice, cleanupActiveCallAudio, stopListening]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleNativeClose = () => {
      flushCompletedCallLog();
      cleanupActiveCallAudio();
      stopListening();
      isBotSpeakingRef.current = false;
      setIsBotSpeaking(false);
      setIsBotThinking(false);
      onClose();
    };

    dialog.addEventListener('close', handleNativeClose);

    // Fallback for browsers without <dialog closedby="any"> support (e.g. Safari)
    let handleBackdropClick: ((event: MouseEvent) => void) | null = null;
    if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      handleBackdropClick = (event: MouseEvent) => {
        if (event.target !== dialog) return;
        // Do not drop ongoing call on accidental backdrop click
        if (callStateRef.current === 'connected' || callStateRef.current === 'dialing') {
          return;
        }
        const rect = dialog.getBoundingClientRect();
        const isDialogContent =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (isDialogContent) return;
        dialog.close();
      };
      dialog.addEventListener('click', handleBackdropClick);
    }

    return () => {
      dialog.removeEventListener('close', handleNativeClose);
      if (handleBackdropClick) {
        dialog.removeEventListener('click', handleBackdropClick);
      }
    };
  }, [cleanupActiveCallAudio, flushCompletedCallLog, onClose, stopListening]);

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    setMuted(next);
  };

  const handleCenterOrbClick = () => {
    if (callState !== 'connected' || isBotSpeaking || isBotThinking) return;

    if (interimTranscript.trim()) {
      submitNow();
    } else if (isMuted) {
      toggleMute();
    } else if (!isListening) {
      startListening();
    }
  };

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      {...(callState !== 'connected' && callState !== 'dialing' ? ({ closedby: 'any' } as any) : {})}
      className="m-auto w-[calc(100%-1.25rem)] max-w-[430px] rounded-[32px] bg-[#141416] border border-white/[0.12] text-white shadow-[0_36px_100px_-20px_rgba(0,0,0,0.75)] p-0 overflow-hidden backdrop:bg-black/75 backdrop:backdrop-blur-md"
    >
      <div className="relative flex flex-col max-h-[90dvh] bg-[radial-gradient(ellipse_at_top,rgba(107,255,145,0.09),transparent_55%)]">
        {/* Minimal iOS-like Top Bar */}
        <div className="px-5 pt-4 pb-3 flex items-center justify-between gap-2 border-b border-white/[0.08]">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                callState === 'connected'
                  ? 'bg-[#6BFF91] animate-pulse'
                  : callState === 'dialing'
                  ? 'bg-[#D8E738] animate-ping'
                  : 'bg-white/35'
              }`}
            />
            <h2 id={titleId} className="font-display text-[13.5px] font-semibold tracking-[-0.01em] text-white truncate">
              Демо-звонок · Voxi.by
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex items-center p-0.5 rounded-full bg-white/[0.08] border border-white/[0.08] text-[11px]">
              {[
                { id: 'anna' as const, label: 'Анна' },
                { id: 'maxim' as const, label: 'Максим' },
              ].map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => handleSelectVoice(v.id)}
                  className={`px-2.5 py-1 rounded-full transition-colors cursor-pointer ${
                    selectedVoice === v.id
                      ? 'bg-white text-black font-semibold'
                      : 'text-white/65 hover:text-white font-medium'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                if (callState === 'connected' || callState === 'dialing') {
                  playHangupSound();
                }
                dialogRef.current?.close();
              }}
              aria-label="Закрыть окно тестирования"
              className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.18] text-white/80 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Close size={16} />
            </button>
          </div>
        </div>

        {/* Compact Single-Row Niche Switcher */}
        <div className="px-4 py-2.5 border-b border-white/[0.07] bg-white/[0.02]">
          <div className="flex items-center gap-1.5 overflow-x-auto voxi-no-scrollbar">
            {CATEGORY_TABS.map((cat) => {
              const active = selectedNiche === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat.id)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-[11.5px] font-medium transition-colors whitespace-nowrap cursor-pointer border ${
                    active
                      ? 'bg-white text-black border-white font-semibold'
                      : 'bg-white/[0.05] text-white/70 border-white/[0.08] hover:bg-white/[0.1] hover:text-white'
                  }`}
                >
                  {cat.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Phone Call Stage */}
        <div className="px-5 py-5 flex-1 overflow-y-auto voxi-scroll space-y-4">
          {callState === 'ready' ? (
            <div className="py-5 space-y-6 text-center">
              <div className="space-y-3">
                <div className="w-20 h-20 rounded-full bg-white/[0.07] border border-white/[0.12] mx-auto flex items-center justify-center shadow-[0_0_40px_-8px_rgba(107,255,145,0.35)]">
                  <Phone size={30} className="text-[#6BFF91]" />
                </div>
                <div className="space-y-1">
                  <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-white/45">
                    YANDEX LIVETTS · {voiceDisplayName.toUpperCase()} ({liveTtsVoiceLabel.toUpperCase()})
                  </div>
                  <h3 className="font-display text-[22px] font-bold tracking-[-0.03em] text-white">
                    {currentTemplate.companyName}
                  </h3>
                  <p className="text-[12.5px] text-white/55">
                    {currentTemplate.city ? `г. ${currentTemplate.city}` : 'Беларусь'} · {currentTemplate.workingHours}
                  </p>
                </div>
              </div>

              {currentTemplate.address && (
                <div className="mx-auto max-w-xs px-3.5 py-2.5 rounded-2xl bg-white/[0.05] border border-white/[0.08] text-[12px] text-white/75 flex items-center justify-center gap-2">
                  <MapPin size={14} className="text-[#6BFF91] shrink-0" />
                  <span className="truncate">{currentTemplate.address}</span>
                </div>
              )}

              <div className="pt-2 space-y-2.5 flex flex-col items-center">
                <button
                  type="button"
                  autoFocus
                  onClick={() => beginCall(selectedNiche, selectedVoice)}
                  className="w-full min-h-[52px] px-6 rounded-full bg-[#6BFF91] hover:bg-[#52F07A] text-black font-semibold text-[14.5px] flex items-center justify-center gap-2.5 transition-all active:scale-[0.98] cursor-pointer shadow-[0_12px_32px_-8px_rgba(107,255,145,0.5)]"
                >
                  <Phone size={18} />
                  <span>Тест в браузере ({voiceDisplayName})</span>
                </button>
                <a
                  href={VOXI_CONTACTS.demoPhoneTel}
                  onClick={() => trackGoal('demo_phone_click', { source: 'voice_modal_ready' })}
                  className="w-full min-h-[44px] px-5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] text-white font-semibold text-[13px] flex items-center justify-center gap-2 transition-colors"
                >
                  <span className="w-2 h-2 rounded-full bg-[#6BFF91] shrink-0" aria-hidden="true" />
                  <span>Позвонить на живой номер: {VOXI_CONTACTS.demoPhoneDisplay}</span>
                </a>
                <p className="text-[11.5px] text-white/45">
                  Работает по кнопкам-вопросам (даже в Telegram без микрофона) или голосом
                </p>
              </div>
            </div>
          ) : callState !== 'ended' ? (
            <>
              {/* Authentic iPhone-Style Caller Identity & Large Timer */}
              <div className="text-center space-y-1 pt-1">
                <div className="text-[13px] font-semibold text-white/85 truncate">
                  {currentTemplate.companyName}
                </div>
                <div className="font-mono text-[38px] leading-none font-light tracking-[-0.03em] text-white tabular-nums py-1">
                  {callState === 'dialing' ? 'Вызов…' : formatTime(callDuration)}
                </div>
                <div className="text-[12px] font-medium h-5 flex items-center justify-center">
                  {callState === 'dialing' ? (
                    <span className="text-white/55">Соединение с линией…</span>
                  ) : isBotThinking ? (
                    <GooThinking label={`${voiceDisplayName} формирует ответ`} />
                  ) : isBotSpeaking ? (
                    <span className="text-[#6BFF91] inline-flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5 animate-pulse" />
                      <span>{voiceDisplayName} говорит…</span>
                    </span>
                  ) : isMuted ? (
                    <span className="text-[#FE432A] inline-flex items-center gap-1.5">
                      <MicOff className="w-3.5 h-3.5" />
                      <span>Микрофон выключен</span>
                    </span>
                  ) : (
                    <span className="text-white/65 inline-flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#6BFF91] animate-pulse" />
                      <span>Слушаю вас — говорите в микрофон</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Single Clean Reactive Voice Orb (no duplicate waveform button) */}
              <div className="flex justify-center py-1">
                <button
                  type="button"
                  onClick={handleCenterOrbClick}
                  title={interimTranscript ? 'Нажмите для отправки фразы' : 'Голосовой индикатор'}
                  className="relative flex items-center justify-center rounded-full focus:outline-none cursor-pointer"
                >
                  <SiriOrb
                    size={micError ? 60 : 84}
                    amplitude={audioLevel}
                    state={
                      isBotThinking
                        ? 'thinking'
                        : isBotSpeaking
                        ? 'speaking'
                        : isMuted
                        ? 'muted'
                        : 'listening'
                    }
                  >
                    {isBotThinking ? (
                      <span className="w-5 h-5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                    ) : isBotSpeaking ? (
                      <Volume2 className={micError ? 'w-5 h-5' : 'w-7 h-7'} />
                    ) : !isMuted ? (
                      <Mic className={micError ? 'w-5 h-5' : 'w-7 h-7'} />
                    ) : (
                      <MicOff className={micError ? 'w-5 h-5' : 'w-7 h-7'} />
                    )}
                  </SiriOrb>
                </button>
              </div>

              {/* Transfer Banner (clean dark amber pill) */}
              {transferBanner && (
                <div
                  role="status"
                  aria-live="polite"
                  className="p-3 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-amber-100 text-[11.5px] flex items-start gap-2.5"
                >
                  <Phone className="w-4 h-4 text-amber-300 shrink-0 mt-0.5 animate-pulse" />
                  <div className="min-w-0">
                    <div className="font-semibold text-amber-200">Перевод звонка на менеджера</div>
                    <p className="text-amber-100/80 mt-0.5 leading-snug">{transferBanner}</p>
                  </div>
                </div>
              )}

              {/* Compact Mic warning if blocked */}
              {micError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-2xl bg-white/[0.06] border border-white/[0.1] text-white/75 text-[11.5px] flex items-start gap-2 leading-snug"
                >
                  <MicOff size={14} className="text-[#FE432A] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Микрофон недоступен — нажмите на быстрый вопрос ниже или напишите в чат, бот ответит голосом.
                  </span>
                </div>
              )}

              {/* Live speech preview */}
              {interimTranscript && !isBotSpeaking && !isMuted && (
                <div className="px-3.5 py-2.5 rounded-2xl bg-[#6BFF91]/15 border border-[#6BFF91]/30 text-white text-xs flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-[#6BFF91] animate-ping shrink-0" />
                    <span className="italic truncate text-white/90">«{interimTranscript}»</span>
                  </div>
                  <button
                    type="button"
                    onClick={submitNow}
                    className="px-2.5 py-1 rounded-full bg-[#6BFF91] hover:bg-[#52F07A] text-black font-semibold text-[11px] shrink-0 transition-colors cursor-pointer"
                  >
                    Отправить
                  </button>
                </div>
              )}

              {/* Spacious Dark Glass Transcript */}
              <div
                ref={transcriptScrollRef}
                className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/[0.08] text-left space-y-2.5 max-h-48 overflow-y-auto voxi-scroll text-[12.5px]"
              >
                {transcript.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex flex-col ${msg.speaker === 'assistant' ? 'items-start' : 'items-end'}`}
                  >
                    <div className="flex items-center gap-1.5 mb-0.5 text-[10px] text-white/40 px-1">
                      <span>{msg.speaker === 'assistant' ? voiceDisplayName : 'Вы'}</span>
                      <span>· {msg.time}</span>
                    </div>
                    <div
                      className={`px-3.5 py-2 rounded-[16px] max-w-[88%] leading-relaxed ${
                        msg.speaker === 'assistant'
                          ? 'bg-white/[0.1] text-white rounded-tl-xs'
                          : 'bg-[#6BFF91] text-black font-medium rounded-tr-xs'
                      }`}
                    >
                      <p>
                        {msg.speaker === 'assistant' && i === transcript.length - 1 ? (
                          <StreamingReply text={msg.text} />
                        ) : (
                          msg.text
                        )}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            /* Clean Call Ended Summary Screen */
            <div className="py-4 space-y-5 text-center">
              <div className="w-14 h-14 rounded-full bg-[#6BFF91]/15 border border-[#6BFF91]/30 text-[#6BFF91] mx-auto flex items-center justify-center">
                <Check size={26} />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-xl font-bold tracking-[-0.025em] text-white">
                  Разговор завершён
                </h3>
                <p className="text-xs text-white/55 font-mono">
                  {currentTemplate.companyName} · {formatTime(callDuration)} · реплик: {transcript.length}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-white/[0.05] border border-white/[0.1] text-left space-y-2 text-[12px]">
                <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6BFF91]">
                  КАК ЭТО РАБОТАЕТ НА БОЕВОЙ ЛИНИИ
                </div>
                <p className="text-white/80 leading-relaxed">
                  Сразу после звонка резюме диалога, телефон и суть запроса приходят руководителю в Telegram и CRM, а звонок попадает в журнал кабинета.
                </p>
                {aiProvider === 'local-fallback' && (
                  <p className="text-[11px] text-white/45">
                    Локальный демо-режим · на боевой линии работает потоковый Yandex Realtime API.
                  </p>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => beginCall(selectedNiche, selectedVoice)}
                  className="w-full sm:flex-1 min-h-[44px] px-4 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Phone size={15} />
                  <span>Позвонить снова</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    flushCompletedCallLog();
                    dialogRef.current?.close();
                    onProceedToDashboard(selectedNiche, selectedVoice);
                  }}
                  className="w-full sm:flex-1 min-h-[44px] px-4 rounded-full bg-[#6BFF91] hover:bg-[#52F07A] text-black font-semibold text-xs transition-colors cursor-pointer"
                >
                  Подключить под ключ (0 BYN)
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Pinned Click-First Quick Prompts + Optional Text Input + iPhone Circular Call Dock */}
        {callState === 'connected' && (
          <div className="bg-black/45 border-t border-white/[0.08] shrink-0">
            <div className="px-4 pt-3 pb-2 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[10.5px] text-white/50">
                <span>Нажмите на вопрос — бот ответит голосом:</span>
                <span className="font-mono text-white/40">2 голоса · LiveTTS</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {quickQuestions.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => handleUserMessage(q.query)}
                    className="px-3 py-1.5 rounded-full bg-white/[0.1] hover:bg-[#6BFF91] hover:text-black border border-white/[0.14] text-white text-[11.5px] font-medium transition-colors cursor-pointer"
                  >
                    {q.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleUserMessage('Соедините с человеком, пожалуйста')}
                  className="px-3 py-1.5 rounded-full bg-amber-500/15 hover:bg-amber-500/30 text-amber-200 border border-amber-400/30 text-[11.5px] font-medium transition-colors cursor-pointer"
                >
                  Соедините с менеджером
                </button>
              </div>

              {showTextInput && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (customText.trim()) handleUserMessage(customText.trim());
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={customText}
                    onChange={(e) => setCustomText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && e.nativeEvent.isComposing) {
                        e.preventDefault();
                      }
                    }}
                    placeholder="Напишите вопрос — бот ответит голосом…"
                    className="flex-1 min-w-0 px-3.5 py-2 rounded-full bg-white/[0.08] border border-white/[0.14] text-xs text-white placeholder-white/40 focus:outline-none focus:border-[#6BFF91]"
                  />
                  <button
                    type="submit"
                    disabled={!customText.trim()}
                    aria-label="Отправить сообщение"
                    className="w-9 h-9 rounded-full bg-[#6BFF91] hover:bg-[#52F07A] text-black disabled:opacity-35 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <Send size={15} />
                  </button>
                </form>
              )}
            </div>

            {/* Authentic Circular iPhone Call Controls */}
            <div className="px-6 pt-2 pb-4 flex items-center justify-center gap-7">
              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted ? 'Включить микрофон' : 'Выключить микрофон'}
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    isMuted
                      ? 'bg-white text-black'
                      : 'bg-white/[0.12] hover:bg-white/[0.2] text-white'
                  }`}
                >
                  {isMuted ? <MicOff size={20} /> : <Mic size={20} />}
                </button>
                <span className="text-[10.5px] text-white/55">
                  {isMuted ? 'Вкл. звук' : 'Микрофон'}
                </span>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleHangup}
                  aria-label="Завершить вызов"
                  className="w-14 h-14 rounded-full bg-[#FE432A] hover:bg-[#DC2626] text-white flex items-center justify-center transition-transform active:scale-95 cursor-pointer shadow-[0_8px_24px_-4px_rgba(254,67,42,0.55)]"
                >
                  <PhoneOff size={22} />
                </button>
                <span className="text-[10.5px] text-white/55">Завершить</span>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowTextInput((prev) => !prev)}
                  aria-label="Открыть текстовый ввод"
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    showTextInput
                      ? 'bg-white text-black'
                      : 'bg-white/[0.12] hover:bg-white/[0.2] text-white'
                  }`}
                >
                  <Keyboard size={20} />
                </button>
                <span className="text-[10.5px] text-white/55">Чат</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
};
