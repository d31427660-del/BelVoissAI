import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  PhoneCallingRoundedIcon as Phone,
  EndCallRoundedIcon as PhoneOff,
  VolumeLoudIcon as Volume2,
  SendSquareIcon as Send,
  MicrophoneIcon as Mic,
  Microphone2Icon as MicOff,
  KeyboardIcon as Keyboard,
  CloseCircleIcon as Close,
} from '@solar-icons/react/bold-duotone';
import { AgentConfig, CallLog } from '../../types';
import { NICHE_TEMPLATES } from '../../lib/mockData';
import { VoiceSimulator } from '../../lib/speechSynth';
import { useSpeechRecognition } from '../../lib/useSpeechRecognition';
import {
  requestBotReply,
  NICHE_QUICK_QUESTIONS,
  adaptGreetingForVoice,
  createCallLogFromDialogue,
} from '../../lib/botDialogueEngine';
import { playRingingTone, playHangupSound } from '../../lib/telephonyAudio';
import { GooThinking, SiriOrb, StreamingReply } from '@/components/motion';

interface LiveBotTesterProps {
  agent: AgentConfig;
  onCallCompleted?: (log: CallLog) => void;
  onClose?: () => void;
}

type CallStatus = 'idle' | 'dialing' | 'connected';

export const LiveBotTester: React.FC<LiveBotTesterProps> = ({ agent, onCallCompleted, onClose }) => {
  const [callStatus, setCallStatus] = useState<CallStatus>('idle');
  const [messages, setMessages] = useState<
    Array<{ speaker: 'assistant' | 'user'; text: string; time: string }>
  >([]);
  const [inputText, setInputText] = useState('');
  const [isBotSpeaking, setIsBotSpeaking] = useState(false);
  const [isBotThinking, setIsBotThinking] = useState(false);
  const [transferAlert, setTransferAlert] = useState<string | null>(null);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [showTextInput, setShowTextInput] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [waveBars, setWaveBars] = useState<number[]>([18, 32, 48, 64, 38, 24, 52, 74, 42, 26]);
  const isMicMutedRef = useRef(false);

  useEffect(() => {
    isMicMutedRef.current = isMicMuted;
  }, [isMicMuted]);

  const transcriptRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<Array<{ speaker: 'assistant' | 'user'; text: string; time: string }>>([]);
  const abortControllerRef = useRef<AbortController | null>(null);
  const connectTimerRef = useRef<number | null>(null);
  const ringtoneStopRef = useRef<(() => void) | null>(null);
  const lastBotMessageRef = useRef('');
  const callStatusRef = useRef<CallStatus>('idle');
  const isBotSpeakingRef = useRef(false);
  const isBotThinkingRef = useRef(false);
  const agentRef = useRef<AgentConfig>(agent);
  const prevNicheRef = useRef(agent.niche);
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
    const liveAgent = agentRef.current;
    const log = createCallLogFromDialogue({
      niche: liveAgent.niche,
      companyName: liveAgent.companyName,
      address: liveAgent.address,
      phone: liveAgent.phone,
      transferPhone: liveAgent.phone,
      pricingAndServices: liveAgent.pricingAndServices,
      durationSeconds: callDurationRef.current,
      messages: messagesRef.current,
      callerNotification: liveAgent.callerNotification,
    });
    if (log) {
      callLoggedRef.current = true;
      onCallCompletedRef.current?.(log);
    }
  }, []);

  useEffect(() => {
    agentRef.current = agent;
  }, [agent]);

  useEffect(() => {
    callStatusRef.current = callStatus;
  }, [callStatus]);

  useEffect(() => {
    isBotThinkingRef.current = isBotThinking;
    isBotSpeakingRef.current = isBotSpeaking || isBotThinking;
  }, [isBotSpeaking, isBotThinking]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const voiceLabel = agent.voice === 'maxim' ? 'Максим' : 'Анна';

  const quickQuestions = React.useMemo(() => {
    const mods = agent.modulesConfig;
    if (mods?.objects?.enabled) {
      return [
        { label: 'Звоню по объявлению', query: 'Здравствуйте, звоню по квартире на Притыцкого, 83, она ещё актуальна?' },
        { label: 'Хочу посмотреть завтра', query: 'Можно записаться на просмотр завтра после 18:00?' },
        { label: 'Покупка в кредит', query: 'Мы рассматриваем покупку с привлечением кредита, это подойдёт?' },
        { label: 'Соедините с агентом', query: 'Соедините меня с ответственным специалистом' },
      ];
    }
    if (mods?.qualification?.enabled && !mods?.services?.enabled) {
      return [
        { label: 'Нужен расчёт стоимости', query: 'Здравствуйте, сколько будет стоить заказать под ключ?' },
        { label: 'Сроки выполнения', query: 'Какие у вас сроки и когда может приехать специалист?' },
        { label: 'Перезвоните мне', query: 'Передайте менеджеру, пусть перезвонит мне сегодня вечером' },
        { label: 'Соедините с менеджером', query: 'Соедините меня с живым менеджером' },
      ];
    }
    return NICHE_QUICK_QUESTIONS[agent.niche] || NICHE_QUICK_QUESTIONS.driving_school;
  }, [agent.modulesConfig, agent.niche]);

  const formatCallTime = useCallback((seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }, []);

  const cleanupCallAudio = useCallback(() => {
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

  const speakBotMessage = useCallback((reply: string, voiceOverride?: AgentConfig['voice']) => {
    const activeVoice = voiceOverride ?? agentRef.current.voice;
    isBotSpeakingRef.current = true;
    setIsBotSpeaking(true);
    speechRecognition.setBotSpeaking(true);
    lastBotMessageRef.current = reply.trim().toLowerCase();

    VoiceSimulator.speak(
      reply,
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
      },
      (bars: number[]) => setWaveBars(bars.slice(0, 10)),
      agentRef.current.speechRate ?? 1.05
    );
  }, []);

  // Handle incoming user query — always uses live agentRef.current data
  const handleSendMessage = useCallback(
    async (customQuery?: string) => {
      const query = (customQuery ?? inputText).trim();
      if (!query || callStatusRef.current !== 'connected') return;

      // Barge-in: stop any active bot playback when user sends input or clicks a prompt chip
      VoiceSimulator.stop();
      isBotSpeakingRef.current = false;
      setIsBotSpeaking(false);

      if (lastBotMessageRef.current && query.length >= 25 && lastBotMessageRef.current === query.toLowerCase()) {
        return;
      }

      const liveAgent = agentRef.current;

      setIsBotThinking(true);
      isBotThinkingRef.current = true;
      isBotSpeakingRef.current = true;
      speechRecognition.setBotSpeaking(true);

      const priorHistory = messagesRef.current.map(({ speaker, text }) => ({ speaker, text }));
      const userTime = formatCallTime(callDurationRef.current);
      setMessages((prev) => [...prev, { speaker: 'user', text: query, time: userTime }]);
      setInputText('');

      if (abortControllerRef.current) abortControllerRef.current.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const { reply } = await requestBotReply(
          query,
          liveAgent,
          priorHistory,
          controller.signal
        );
        if (callStatusRef.current !== 'connected' || controller.signal.aborted) return;

        if (reply.includes('[WARM_TRANSFER_TRIGGERED:')) {
          const reasonMatch = reply.match(/\[WARM_TRANSFER_TRIGGERED:([^\]]+)\]/);
          setTransferAlert(reasonMatch?.[1] || 'Перевод на живого оператора');
        }
        let cleanReply = reply.replace(/\[(AMD_VOICEMAIL_DETECTED|WARM_TRANSFER_TRIGGERED)[^\]]*\]\s*/g, '').trim();
        if (!cleanReply) {
          if (reply.includes('[WARM_TRANSFER_TRIGGERED:')) {
            cleanReply = 'Перевожу вас на старшего администратора, секунду...';
          } else if (reply.includes('[AMD_VOICEMAIL_DETECTED:')) {
            const carrier = reply.match(/\[AMD_VOICEMAIL_DETECTED:(.*?)\]/)?.[1] || 'МТС / А1';
            cleanReply = `Обнаружен автоответчик сотового оператора (${carrier}). Вызов завершён без списания баланса.`;
          }
        }

        isBotThinkingRef.current = false;
        setIsBotThinking(false);
        const aiTime = formatCallTime(callDurationRef.current + 1);

        setMessages((prev) => [...prev, { speaker: 'assistant', text: cleanReply, time: aiTime }]);
        speakBotMessage(cleanReply, liveAgent.voice);
      } catch {
        if (controller.signal.aborted) {
          // Newer user speech already started; do not clobber active bot thinking/speaking flags
          return;
        }
        isBotThinkingRef.current = false;
        isBotSpeakingRef.current = false;
        setIsBotThinking(false);
        if (callStatusRef.current === 'connected') {
          speechRecognition.setBotSpeaking(false);
        }
      }
    },
    [formatCallTime, inputText, speakBotMessage]
  );

  // Speech Recognition Hook
  const speechRecognition = useSpeechRecognition({
    lang: 'ru-RU',
    silenceDelayMs: 2200,
    onFinalTranscript: (transcript) => {
      if (callStatusRef.current === 'connected' && !isBotSpeakingRef.current && !isMicMutedRef.current) {
        handleSendMessage(transcript);
      }
    },
  });

  const {
    interimTranscript,
    audioLevel,
    error: micError,
    startListening,
    stopListening,
    setBotSpeaking,
    setMuted,
    submitNow,
  } = speechRecognition;

  // Reset stale call session automatically when user switches business category on the left
  useEffect(() => {
    if (prevNicheRef.current !== agent.niche) {
      flushCompletedCallLog();
      prevNicheRef.current = agent.niche;
      cleanupCallAudio();
      stopListening();
      isBotSpeakingRef.current = false;
      setIsBotSpeaking(false);
      setIsBotThinking(false);
      setMessages([]);
      messagesRef.current = [];
      setCallDuration(0);
      callDurationRef.current = 0;
      callStatusRef.current = 'idle';
      setCallStatus('idle');
    }
  }, [agent.niche, cleanupCallAudio, flushCompletedCallLog, stopListening]);

  useEffect(() => {
    return () => {
      flushCompletedCallLog();
      cleanupCallAudio();
    };
  }, [cleanupCallAudio, flushCompletedCallLog]);

  useEffect(() => {
    if (transcriptRef.current) {
      transcriptRef.current.scrollTo({
        top: transcriptRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages, interimTranscript]);

  useEffect(() => {
    let timer: number | null = null;
    if (callStatus === 'connected') {
      timer = window.setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [callStatus]);

  const handleStartCall = () => {
    const liveAgent = agentRef.current;
    const tmpl = NICHE_TEMPLATES[liveAgent.niche] || NICHE_TEMPLATES.driving_school;

    cleanupCallAudio();
    callLoggedRef.current = false;
    callStatusRef.current = 'dialing';
    setCallStatus('dialing');
    setCallDuration(0);
    callDurationRef.current = 0;
    setIsMicMuted(false);
    setMessages([]);
    messagesRef.current = [];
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

      callStatusRef.current = 'connected';
      setCallStatus('connected');

      const latestAgent = agentRef.current;
      const voiceLabel = latestAgent.voice === 'maxim' ? 'Максим' : 'Анна';
      const cleanCompany = latestAgent.companyName || 'наша компания';
      const defaultGreeting = `Здравствуйте! Вас приветствует ${cleanCompany}. Меня зовут ${voiceLabel}. Разговор записывается в целях контроля качества. Чтобы переключиться на менеджера, скажите «соедините с менеджером». Чем могу вам помочь?`;
      const chosenGreeting = latestAgent.firstMessage || defaultGreeting;
      const welcome = adaptGreetingForVoice(
        chosenGreeting,
        latestAgent.voice,
        cleanCompany,
        'Компания'
      );
      const initialMsg = [{ speaker: 'assistant' as const, text: welcome, time: '00:01' }];
      messagesRef.current = initialMsg;
      setMessages(initialMsg);

      speakBotMessage(welcome, latestAgent.voice);
    }, 1050);
  };

  const handleEndCall = () => {
    flushCompletedCallLog();
    cleanupCallAudio();
    playHangupSound();
    stopListening();
    isBotSpeakingRef.current = false;
    setIsBotSpeaking(false);
    setIsBotThinking(false);
    callStatusRef.current = 'idle';
    setCallStatus('idle');
  };

  const toggleMicMute = () => {
    const next = !isMicMuted;
    setIsMicMuted(next);
    setMuted(next);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (inputText.trim()) {
      handleSendMessage(inputText.trim());
    }
  };

  const orbState: 'idle' | 'listening' | 'thinking' | 'speaking' | 'muted' = isBotThinking
    ? 'thinking'
    : isBotSpeaking
    ? 'speaking'
    : callStatus === 'connected'
    ? isMicMuted
      ? 'muted'
      : 'listening'
    : 'idle';

  const orbAmplitude = isBotSpeaking
    ? waveBars[3] ?? 50
    : !isMicMuted
    ? audioLevel
    : 0;

  const shortAddress = (agent.address || '').split('(')[0].trim();

  return (
    <div className="rounded-[26px] bg-[#141416] text-white border border-white/[0.08] overflow-hidden shadow-2xl">
      {/* Compact Top Bar */}
      <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              callStatus === 'connected'
                ? 'bg-[#6BFF91] animate-pulse'
                : callStatus === 'dialing'
                ? 'bg-[#D8E738] animate-ping'
                : 'bg-white/30'
            }`}
          />
          <span
            id={onClose ? 'live-tester-dialog-title' : undefined}
            className="font-display text-[13.5px] font-semibold text-white truncate"
          >
            Проверка ИИ-администратора
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-[10.5px] text-white/65 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/[0.08]">
            {voiceLabel}
          </span>
          {onClose && (
            <button
              type="button"
              aria-label="Закрыть проверку бота"
              onClick={() => {
                handleEndCall();
                onClose();
              }}
              className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-white/80 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <Close className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Call Screen Body */}
      <div className="px-5 py-6">
        <AnimatePresence mode="wait">
          {callStatus === 'idle' ? (
            <motion.div
              key="call-idle"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="py-4 flex flex-col items-center text-center"
            >
              <div className="mb-5">
                <SiriOrb state="idle" amplitude={0} size={88}>
                  <Phone className="w-7 h-7" />
                </SiriOrb>
              </div>

              <h4 className="font-display text-[20px] font-bold text-white tracking-tight leading-tight">
                {agent.companyName || 'Ваша организация'}
              </h4>
              <p className="text-[12.5px] text-white/55 mt-1.5 max-w-xs">
                Голос: <span className="text-white/90 font-medium">{voiceLabel}</span>
                {shortAddress ? ` · ${shortAddress}` : ''}
              </p>
              <p className="text-[12.5px] text-white/45 max-w-[290px] mt-3 leading-relaxed">
                Проверьте, как ИИ-администратор отвечает клиентам по вашим текущим настройкам и прайсу.
              </p>

              <button
                type="button"
                onClick={handleStartCall}
                className="mt-7 w-full max-w-[290px] h-12 px-6 rounded-full bg-[#6BFF91] hover:bg-[#52F07D] text-[#0A0A0A] font-semibold text-[14px] transition-all flex items-center justify-center gap-2.5 shadow-[0_8px_30px_rgba(107,255,145,0.22)] cursor-pointer"
              >
                <Phone className="w-4 h-4" />
                <span>Начать тестовый звонок</span>
              </button>
            </motion.div>
          ) : callStatus === 'dialing' ? (
            <motion.div
              key="call-dialing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="py-8 flex flex-col items-center text-center"
            >
              <div className="mb-5">
                <SiriOrb state="thinking" amplitude={35} size={88}>
                  <Phone className="w-7 h-7 animate-pulse" />
                </SiriOrb>
              </div>
              <div className="font-display text-[19px] font-bold text-white">
                {agent.companyName || 'Ваша организация'}
              </div>
              <div className="text-[13px] text-[#6BFF91] font-medium mt-1.5 animate-pulse">
                Идут гудки вызова…
              </div>

              <button
                type="button"
                onClick={handleEndCall}
                aria-label="Отменить звонок"
                className="mt-8 w-14 h-14 rounded-full bg-[#FE432A] hover:bg-[#E0351E] text-white flex items-center justify-center shadow-[0_8px_28px_rgba(254,67,42,0.35)] transition-transform active:scale-95 cursor-pointer"
              >
                <PhoneOff className="w-6 h-6" />
              </button>
            </motion.div>
          ) : (
            <motion.div
              key="call-active"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="space-y-4"
            >
              {/* Centered Caller Identity + Large Tabular Timer + Single Orb */}
              <div className="flex flex-col items-center text-center pt-1">
                <div className="text-[13px] text-white/60 font-medium truncate max-w-full">
                  {agent.companyName || 'Ваша организация'} · {voiceLabel}
                </div>
                <div className="font-mono text-[38px] font-light tracking-tight text-white tabular-nums leading-none mt-1.5">
                  {formatCallTime(callDuration)}
                </div>

                <div className="my-4">
                  <SiriOrb state={orbState} amplitude={orbAmplitude} size={84}>
                    {isBotThinking ? (
                      <span className="w-5 h-5 rounded-full border-2 border-white border-t-transparent animate-spin" />
                    ) : isBotSpeaking ? (
                      <Volume2 className="w-7 h-7" />
                    ) : isMicMuted ? (
                      <MicOff className="w-7 h-7" />
                    ) : (
                      <Mic className="w-7 h-7" />
                    )}
                  </SiriOrb>
                </div>

                <div className="h-6 flex items-center justify-center text-[12px]">
                  {isBotThinking ? (
                    <GooThinking
                      label="Формирует ответ…"
                      className="py-0.5 px-2.5 text-[11.5px] bg-white/[0.08] text-white"
                      dotClassName="bg-[#6BFF91]"
                    />
                  ) : isBotSpeaking ? (
                    <span className="text-[#6BFF91] font-medium">{voiceLabel} отвечает…</span>
                  ) : isMicMuted ? (
                    <span className="text-white/45">Микрофон отключён</span>
                  ) : (
                    <span className="text-white/80 font-medium flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#6BFF91] animate-ping" />
                      Слушаю вас — говорите
                    </span>
                  )}
                </div>
              </div>

              {/* Warm Transfer Banner */}
              {transferAlert && (
                <div
                  role="status"
                  className="px-3.5 py-2.5 rounded-[14px] bg-[#FB923C]/15 border border-[#FB923C]/35 text-[#FED7AA] text-[12px] font-medium flex items-center justify-between gap-2"
                >
                  <span>↗ Тёплый перевод на оператора ({transferAlert})</span>
                  <button
                    type="button"
                    onClick={() => setTransferAlert(null)}
                    className="text-[11px] underline underline-offset-2 text-white/75 hover:text-white cursor-pointer shrink-0"
                  >
                    Скрыть
                  </button>
                </div>
              )}

              {/* Mic Error Notice */}
              {micError && (
                <div className="px-3.5 py-2.5 rounded-[12px] bg-white/[0.05] border border-white/[0.1] text-white/65 text-[11.5px] text-center">
                  {micError}
                </div>
              )}

              {/* Live Speech Transcription Preview */}
              {interimTranscript && !isBotSpeaking && !isMicMuted && (
                <div className="px-3.5 py-2.5 rounded-[14px] bg-white/[0.08] border border-[#6BFF91]/30 text-white text-[12px] flex items-center justify-between gap-2">
                  <div className="flex items-start gap-1.5 min-w-0">
                    <span className="w-2 h-2 mt-1 rounded-full bg-[#6BFF91] animate-ping shrink-0" />
                    <span className="italic text-white/90 break-words leading-snug">
                      «{interimTranscript}»
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={submitNow}
                    className="px-2.5 py-1 rounded-full bg-[#6BFF91] hover:bg-[#52F07D] text-[#0A0A0A] font-semibold text-[11px] shrink-0 transition-colors cursor-pointer"
                  >
                    Отправить ⏎
                  </button>
                </div>
              )}

              {/* Dark Glass Transcript */}
              <div
                ref={transcriptRef}
                className="p-3 rounded-[18px] bg-white/[0.04] border border-white/[0.08] max-h-48 min-h-[120px] overflow-y-auto space-y-2 voxi-scroll text-[12.5px]"
              >
                {messages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`flex ${m.speaker === 'assistant' ? 'justify-start' : 'justify-end'}`}
                  >
                    <div
                      className={`px-3.5 py-2.5 rounded-[16px] max-w-[88%] ${
                        m.speaker === 'assistant'
                          ? 'bg-white/[0.08] text-white/95 rounded-tl-[6px]'
                          : 'bg-[#6BFF91] text-[#0A0A0A] font-medium rounded-tr-[6px]'
                      }`}
                    >
                      <div
                        className={`flex items-center justify-between gap-3 mb-0.5 font-mono text-[9.5px] ${
                          m.speaker === 'assistant' ? 'text-white/45' : 'text-black/55'
                        }`}
                      >
                        <span>{m.speaker === 'assistant' ? voiceLabel : 'Вы'}</span>
                        <span>{m.time}</span>
                      </div>
                      <p className="leading-relaxed">
                        {m.speaker === 'assistant' && idx === messages.length - 1 ? (
                          <StreamingReply text={m.text} />
                        ) : (
                          m.text
                        )}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Prompt Pills */}
              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                {quickQuestions.slice(0, 3).map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => handleSendMessage(q.query)}
                    className="px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.14] text-white/80 hover:text-white border border-white/[0.08] text-[11px] font-medium transition-colors cursor-pointer"
                  >
                    {q.label}
                  </button>
                ))}
              </div>

              {/* Collapsible Text Input (when Keyboard toggled) */}
              {showTextInput && (
                <form onSubmit={handleSubmitForm} className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && e.nativeEvent.isComposing) {
                        e.preventDefault();
                      }
                    }}
                    placeholder="Напишите вопрос клиенту..."
                    className="flex-1 min-w-0 px-3.5 py-2.5 rounded-full bg-white/[0.07] focus:bg-white/[0.11] border border-white/[0.12] focus:border-[#6BFF91]/60 text-white placeholder-white/40 text-[12.5px] focus:outline-none transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={!inputText.trim()}
                    aria-label="Отправить сообщение"
                    className="w-10 h-10 rounded-full bg-[#6BFF91] hover:bg-[#52F07D] text-[#0A0A0A] transition-colors disabled:opacity-30 shrink-0 flex items-center justify-center cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              )}

              {/* Bottom iPhone-Style Circular Control Dock */}
              <div className="pt-2 flex items-center justify-center gap-7">
                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleMicMute}
                    aria-label={isMicMuted ? 'Включить микрофон' : 'Отключить микрофон'}
                    className={`w-12 h-12 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                      isMicMuted
                        ? 'bg-white text-[#0A0A0A]'
                        : 'bg-white/[0.1] hover:bg-white/[0.18] text-white'
                    }`}
                  >
                    {isMicMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                  </button>
                  <span className="text-[10.5px] text-white/55">
                    {isMicMuted ? 'Вкл. звук' : 'Микрофон'}
                  </span>
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleEndCall}
                    aria-label="Завершить звонок"
                    className="w-14 h-14 rounded-full bg-[#FE432A] hover:bg-[#E0351E] text-white flex items-center justify-center shadow-[0_8px_28px_rgba(254,67,42,0.38)] transition-transform active:scale-95 cursor-pointer"
                  >
                    <PhoneOff className="w-6 h-6" />
                  </button>
                  <span className="text-[10.5px] text-white/55">Завершить</span>
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowTextInput((prev) => !prev)}
                    aria-label={showTextInput ? 'Скрыть клавиатуру' : 'Написать текстом'}
                    className={`w-12 h-12 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                      showTextInput
                        ? 'bg-white text-[#0A0A0A]'
                        : 'bg-white/[0.1] hover:bg-white/[0.18] text-white'
                    }`}
                  >
                    <Keyboard className="w-5 h-5" />
                  </button>
                  <span className="text-[10.5px] text-white/55">Чат</span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
