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
import { GooThinking, SiriOrb, StreamingReply, VoiceInputButton } from '@/components/motion';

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
      className="m-auto w-[calc(100%-1.5rem)] max-w-lg rounded-[24px] bg-white border border-black/[0.12] text-black shadow-2xl p-0 overflow-hidden backdrop:bg-black/60 backdrop:backdrop-blur-sm"
    >
      <div className="flex flex-col max-h-[90vh]">
        {/* Top Bar (Editorial Obsidian Header matching Voxi.by) */}
        <div className="px-5 py-3.5 bg-[#0A0A0A] text-white border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                callState === 'connected' ? 'bg-[#6BFF91] animate-pulse' : 'bg-[#D8E738]'
              }`}
            />
            <span className="font-display text-[13px] font-bold tracking-[-0.01em] text-white">Тест голоса Voxi.by</span>
            <span className="px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 font-mono text-[10px] text-[#6BFF91]">
              {aiProvider === 'yandexgpt-lite'
                ? 'YandexGPT Lite + SpeechKit'
                : aiProvider === 'local-fallback'
                ? 'Локальный режим + SpeechKit'
                : 'Yandex SpeechKit'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {callState === 'connected' && (
              <span className="font-mono font-semibold text-black bg-[#6BFF91] px-2.5 py-0.5 rounded-full text-[11px] tabular-nums">
                {formatTime(callDuration)}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                if (callState === 'connected' || callState === 'dialing') {
                  playHangupSound();
                }
                dialogRef.current?.close();
              }}
              aria-label="Закрыть окно тестирования"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white hover:text-black text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Close size={17} />
            </button>
          </div>
        </div>

        {/* Category & Voice Selector */}
        <div className="px-5 py-3 bg-[#F5F5F5] border-b border-black/[0.08] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#525252]">Сфера бизнеса</span>
            <div className="inline-flex items-center p-0.5 rounded-full bg-white border border-black/[0.1] text-[11px]">
              {[
                { id: 'anna' as const, short: 'Анна', label: 'Анна (женский)' },
                { id: 'maxim' as const, short: 'Максим', label: 'Максим (мужской)' },
              ].map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => handleSelectVoice(v.id)}
                  className={`px-2.5 py-1 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                    selectedVoice === v.id
                      ? 'bg-black text-white font-semibold'
                      : 'text-[#525252] hover:text-black font-medium'
                  }`}
                >
                  <span className="sm:hidden">{v.short}</span>
                  <span className="hidden sm:inline">{v.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_TABS.map((cat) => {
              const active = selectedNiche === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat.id)}
                  className={`flex-1 min-w-[84px] px-2.5 py-1.5 rounded-full text-[11.5px] font-semibold transition-colors flex items-center justify-center whitespace-nowrap cursor-pointer border ${
                    active
                      ? 'bg-black text-white border-black'
                      : 'bg-white text-black border-black/[0.1] hover:border-black'
                  }`}
                >
                  <span>{cat.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Light Stage */}
        <div className="p-5 sm:p-6 flex-1 overflow-y-auto voxi-scroll bg-white space-y-4">
          {callState === 'ready' ? (
            <div className="py-3 space-y-5 text-center max-w-md mx-auto">
              <div className="w-16 h-16 rounded-[20px] bg-[#0A0A0A] text-[#6BFF91] mx-auto flex items-center justify-center">
                <Phone size={28} />
              </div>

              <div className="space-y-1.5">
                <h2 id={titleId} className="font-display text-xl font-bold tracking-[-0.025em] text-black">
                  {currentTemplate.companyName}
                </h2>
                <p className="text-xs text-[#525252] font-mono">
                  {[currentTemplate.phone, currentTemplate.city ? `г. ${currentTemplate.city}` : '']
                    .filter(Boolean)
                    .join(' • ')}
                </p>
              </div>

              {/* Live Category Context Preview Card */}
              <div className="p-4 rounded-[18px] bg-[#F5F5F5] border border-black/[0.08] text-left space-y-1.5 text-xs">
                {currentTemplate.address && (
                  <div className="flex items-start gap-2 text-black font-medium">
                    <MapPin size={15} className="text-black shrink-0 mt-0.5" />
                    <span>{currentTemplate.address}</span>
                  </div>
                )}
                <div className={`text-[11.5px] text-[#525252] ${currentTemplate.address ? 'pl-5' : ''}`}>
                  График: {currentTemplate.workingHours} • Голос: <strong className="text-black">{voiceDisplayName}</strong>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  autoFocus
                  onClick={() => beginCall(selectedNiche, selectedVoice)}
                  className="w-full min-h-[48px] px-6 rounded-full bg-black hover:bg-[#FE432A] text-white font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors active:scale-[0.99] cursor-pointer"
                >
                  <Phone size={18} className="text-[#6BFF91]" />
                  <span>Позвонить боту ({voiceDisplayName}) · 1 клик</span>
                </button>
                <p className="text-[11.5px] text-[#525252]">
                  Мгновенный голосовой тест через микрофон. Номер телефона не требуется.
                </p>
              </div>
            </div>
          ) : callState !== 'ended' ? (
            <>
              {/* Active Call Identity Header */}
              <div className="text-center space-y-1">
                <h2 id={titleId} className="font-display text-lg sm:text-xl font-bold tracking-[-0.025em] text-black">
                  {currentTemplate.companyName}
                </h2>
                <p className="text-xs text-[#525252] font-mono">
                  {[
                    currentTemplate.phone,
                    currentTemplate.address
                      ? currentTemplate.address.split('(')[0].trim()
                      : currentTemplate.city
                      ? `г. ${currentTemplate.city}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                </p>
                <div className="pt-1 flex justify-center">
                  {callState === 'dialing' ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5F5F5] border border-black/[0.08] text-xs text-black font-medium">
                      <span className="w-2 h-2 rounded-full bg-black animate-ping" />
                      Гудки вызова... Соединение с линией...
                    </span>
                  ) : isBotThinking ? (
                    <div className="inline-flex flex-col items-center gap-1 px-3 py-1 rounded-full bg-[#F5F5F5] border border-black/[0.08] text-black">
                      <span className="text-xs font-medium">
                        {voiceDisplayName} сверяет прайс и формирует ответ...
                      </span>
                      <progress
                        aria-label="Генерация ответа ассистента"
                        className="w-36 h-1 rounded-full overflow-hidden accent-black"
                      />
                    </div>
                  ) : isBotSpeaking ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0A0A0A] text-white text-xs font-semibold">
                      <Volume2 className="w-4 h-4 text-[#6BFF91] animate-pulse" />
                      {voiceDisplayName} отвечает голосом...
                    </span>
                  ) : isMuted ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF5F3] border border-[#FE432A]/30 text-xs text-[#991B1B] font-semibold">
                      <MicOff className="w-4 h-4 text-[#FE432A]" />
                      Микрофон выключен
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1C3B36] text-[#6BFF91] text-xs font-semibold">
                      <span className="w-2 h-2 rounded-full bg-[#6BFF91] animate-ping" />
                      Слушаю вас... Говорите в микрофон
                    </span>
                  )}
                </div>
              </div>

              {/* Warm Handoff / Transfer UI Status Indicator */}
              {transferBanner && (
                <div
                  role="status"
                  aria-live="polite"
                  className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300 text-amber-950 flex items-start gap-3 shadow-xs"
                >
                  <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                    <Phone className="w-4 h-4 animate-pulse" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-amber-950">
                        SIP Warm Transfer активен
                      </span>
                      <span className="text-[10px] font-semibold bg-amber-200 text-amber-900 px-2 py-0.5 rounded-full">
                        Перевод на администратора
                      </span>
                    </div>
                    <p className="text-[11px] text-amber-950 mt-0.5 font-medium leading-relaxed">
                      {transferBanner}
                    </p>
                    <div className="mt-1 text-[10px] text-amber-900 bg-white/80 px-2 py-0.5 rounded-md border border-amber-200/80 inline-block font-mono">
                      Шёпотный брифинг: бот передаёт суть запроса дежурному персоналу
                    </div>
                  </div>
                </div>
              )}

              {/* SmoothUI Siri Orb + Waveform + Kokonut Voice Input */}
              <div className={`flex flex-col items-center ${micError ? 'gap-1.5 py-0' : 'gap-3 py-1'}`}>
                <button
                  type="button"
                  onClick={handleCenterOrbClick}
                  title={interimTranscript ? 'Нажмите для отправки фразы' : 'Микрофон активен'}
                  className="relative flex items-center justify-center rounded-full focus:outline-none cursor-pointer"
                >
                  <SiriOrb
                    size={micError ? 64 : 92}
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
                      <Volume2 className={micError ? 'w-6 h-6' : 'w-8 h-8'} />
                    ) : !isMuted ? (
                      <Mic className={micError ? 'w-6 h-6' : 'w-8 h-8'} />
                    ) : (
                      <MicOff className={micError ? 'w-6 h-6' : 'w-8 h-8'} />
                    )}
                  </SiriOrb>
                </button>

                {isBotThinking ? (
                  <div className="h-7 flex items-center justify-center">
                    <GooThinking label="Voxi формирует ответ" />
                  </div>
                ) : (
                  <VoiceInputButton
                    isListening={callState === 'connected'}
                    isMuted={isMuted}
                    isBotSpeaking={isBotSpeaking}
                    durationSeconds={callDuration}
                    audioLevel={audioLevel}
                    onClick={toggleMute}
                  />
                )}
              </div>

              {/* Compact Mic warning if blocked — keeps greeting & quick prompts visible */}
              {micError && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] text-left flex items-start gap-2 leading-snug"
                >
                  <MicOff size={14} className="text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <strong className="text-amber-950">Микрофон недоступен:</strong> общайтесь через быстрые вопросы или текстовое поле ниже — бот ответит голосом.
                  </span>
                </div>
              )}

              {/* Live speech preview with immediate SEND button */}
              {interimTranscript && !isBotSpeaking && !isMuted && (
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs flex items-center justify-between gap-2 text-left">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping shrink-0" />
                    <span className="font-semibold text-emerald-800 shrink-0">Вы:</span>
                    <span className="italic truncate">«{interimTranscript}»</span>
                  </div>
                  <button
                    type="button"
                    onClick={submitNow}
                    className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] shrink-0 transition-colors"
                  >
                    Отправить ⏎
                  </button>
                </div>
              )}

              {/* Light Transcript Box */}
              <div
                ref={transcriptScrollRef}
                className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200/90 text-left space-y-2.5 max-h-40 overflow-y-auto voxi-scroll text-xs"
              >
                {transcript.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex flex-col ${msg.speaker === 'assistant' ? 'items-start' : 'items-end'}`}
                  >
                    <div className="flex items-center gap-2 mb-0.5 text-[10px] text-slate-500 px-1">
                      <span className="font-medium">
                        {msg.speaker === 'assistant'
                          ? `${voiceDisplayName} • ${currentTemplate.companyName}`
                          : 'Вы'}
                      </span>
                      <span>{msg.time}</span>
                    </div>
                    <div
                      className={`p-3 rounded-[12px] max-w-[86%] leading-relaxed ${
                        msg.speaker === 'assistant'
                          ? 'liquid-glass-card text-black'
                          : 'liquid-glass-dark text-white'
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
            /* Call Ended Summary Screen (Editorial Voxi Theme) */
            <div className="py-4 space-y-5 text-center max-w-sm mx-auto">
              <div className="w-14 h-14 rounded-[18px] bg-[#0A0A0A] text-[#6BFF91] mx-auto flex items-center justify-center">
                <Check size={28} />
              </div>
              <div className="space-y-1">
                <h2 id={titleId} className="font-display text-xl font-bold tracking-[-0.025em] text-black">
                  Звонок завершён
                </h2>
                <p className="text-xs text-[#525252] font-mono">
                  {currentTemplate.companyName} • {formatTime(callDuration)}
                </p>
              </div>

              <div className="p-4 rounded-[18px] bg-[#F5F5F5] border border-black/[0.08] text-xs text-[#262626] text-left space-y-2">
                <div className="font-display text-[13px] font-bold text-black">Итог тестового вызова:</div>
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="text-[#525252]">Голосовой движок:</span>
                  <span className="font-semibold text-black">Yandex SpeechKit ({voiceDisplayName})</span>
                </div>
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="text-[#525252]">Языковая модель:</span>
                  <span className="font-semibold text-black">
                    {aiProvider === 'yandexgpt-lite'
                      ? 'YandexGPT Lite'
                      : aiProvider === 'local-fallback'
                      ? 'Локальный симулятор (офлайн)'
                      : 'Только приветствие (без вопросов)'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="text-[#525252]">Передача заявки в CRM / Telegram:</span>
                  <span className="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[#6BFF91] text-black">Готово</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => beginCall(selectedNiche, selectedVoice)}
                  className="min-h-[42px] px-5 rounded-full bg-[#F5F5F5] hover:bg-[#EBEBEB] border border-black/[0.12] text-black font-semibold text-xs flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Phone size={15} />
                  <span>Позвонить ещё раз</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    flushCompletedCallLog();
                    dialogRef.current?.close();
                    onProceedToDashboard(selectedNiche, selectedVoice);
                  }}
                  className="min-h-[42px] px-5 rounded-full bg-black hover:bg-[#171717] text-white font-semibold text-xs transition-colors cursor-pointer"
                >
                  Настроить под себя (+15 мин)
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Pinned Quick Prompts + Text Input + Bottom Phone Action Bar */}
        {callState === 'connected' && (
          <div className="bg-white border-t border-slate-200/80 shrink-0">
            <div className="px-4 sm:px-5 pt-2.5 pb-2 space-y-2 border-b border-slate-100">
              <div className="flex flex-wrap gap-1.5">
                {quickQuestions.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => handleUserMessage(q.query)}
                    className="px-2.5 py-1 rounded-full liquid-glass-pill text-black hover:bg-slate-100 text-[11px] font-normal transition-colors cursor-pointer"
                  >
                    {q.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleUserMessage('Соедините с человеком, пожалуйста')}
                  className="px-2.5 py-1 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-semibold transition-colors shadow-2xs cursor-pointer"
                >
                  Соедините с человеком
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
                    placeholder="Напишите вопрос — бот ответит голосом..."
                    className="flex-1 min-w-0 px-3.5 py-2 rounded-full bg-white border border-black/[0.12] text-xs text-black placeholder-zinc-400 focus:outline-none focus:border-black"
                  />
                  <button
                    type="submit"
                    disabled={!customText.trim()}
                    aria-label="Отправить сообщение"
                    className="px-4 py-2 rounded-full liquid-glass-btn-primary text-white text-xs font-normal disabled:opacity-40 flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Send size={15} />
                  </button>
                </form>
              )}
            </div>

            <div className="px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={toggleMute}
                className={`px-3.5 py-2 rounded-full border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isMuted
                    ? 'bg-[#FFF5F3] text-[#991B1B] border-[#FE432A]/40'
                    : 'bg-[#F5F5F5] hover:bg-[#EBEBEB] text-black border-black/[0.1]'
                }`}
              >
                {isMuted ? <MicOff size={16} /> : <Mic size={16} className="text-black" />}
                <span>{isMuted ? 'Вкл. микрофон' : 'Микрофон'}</span>
              </button>

              <button
                type="button"
                onClick={handleHangup}
                title="Завершить вызов"
                className="px-5 py-2 rounded-full bg-[#FE432A] hover:bg-[#DC2626] text-white font-semibold text-xs flex items-center gap-2 transition-colors active:scale-95 cursor-pointer"
              >
                <PhoneOff size={17} />
                <span>Завершить</span>
              </button>

              <button
                type="button"
                onClick={() => setShowTextInput((prev) => !prev)}
                className={`px-3.5 py-2 rounded-full border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  showTextInput
                    ? 'bg-black text-white border-black'
                    : 'bg-[#F5F5F5] text-black border-black/[0.1] hover:bg-[#EBEBEB]'
                }`}
              >
                <Keyboard size={16} />
                <span>Текст</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
};
