import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  DisketteIcon as Save,
  PlayIcon as Play,
  PauseIcon as Pause,
  AltArrowDownIcon as ChevronDown,
  MagicWand3Icon as Sparkles,
  PhoneCallingRoundedIcon as Phone,
  CloseCircleIcon as X
} from '@solar-icons/react/bold-duotone';
import { AgentConfig, VoiceId } from '../../types';
import { generateSystemPrompt } from '../../lib/voiceEngineService';
import { requestAiPromptImprovement, adaptGreetingForVoice, isMockCompanyOrTest } from '../../lib/botDialogueEngine';
import { VoiceSimulator } from '../../lib/speechSynth';
import { FieldLabel, AutoGrowTextarea } from './FieldHelp';

interface SimpleAgentTabProps {
  agent: AgentConfig;
  initialDraft?: AgentConfig | null;
  onDraftChange?: (draft: AgentConfig, isDirty: boolean) => void;
  onSaveAgent: (agent: AgentConfig) => Promise<void> | void;
  onOpenVoiceTest?: () => void;
}

interface ServiceItem {
  id: string;
  name: string;
  price: string;
}

function parsePricing(raw: string): ServiceItem[] {
  if (!raw?.trim()) return [];
  const lines = raw.split('\n').filter((l) => l.trim().length > 0);
  return lines.map((line, idx) => {
    const cleaned = line.replace(/^\d+[\.\)]\s*/, '').trim();
    const match = cleaned.match(
      /^(.*\S)\s*(?::|—|–|\s-\s)\s*(?:от\s+)?(\d+(?:[.,]\d+)?)\s*(?:BYN|бел\.?\s*руб[а-я.]*|руб[а-я.]*|р\.?)?\s*\.?\s*$/i
    );
    if (match) {
      return {
        id: `svc-${idx}-${Date.now()}`,
        name: match[1].trim(),
        price: match[2].replace(',', '.').trim()
      };
    }
    return {
      id: `svc-${idx}-${Date.now()}`,
      name: cleaned,
      price: ''
    };
  });
}

function serializePricing(items: ServiceItem[]): string {
  return items
    .filter((i) => i.name.trim().length > 0)
    .map((item, idx) => {
      const priceStr = item.price.trim() ? `: ${item.price.trim()} BYN` : '';
      return `${idx + 1}. ${item.name.trim()}${priceStr}`;
    })
    .join('\n');
}

function sanitizeAgentConfig(rawAgent: AgentConfig): AgentConfig {
  const isDemo = isMockCompanyOrTest(rawAgent.companyName);
  const cleanCompany = isDemo ? '' : rawAgent.companyName;
  const cleanAddress = isDemo && rawAgent.address?.includes('Сурганова') ? '' : (rawAgent.address || '');
  const cleanPhone =
    isDemo && (rawAgent.phone === '+375 (29) 112-44-55' || rawAgent.phone === '+375 (29) 700-11-22')
      ? ''
      : (rawAgent.phone || '');
  const cleanPricing =
    isDemo && rawAgent.pricingAndServices?.includes('категории "B"') ? '' : (rawAgent.pricingAndServices || '');
  const cleanKnowledge =
    isDemo && rawAgent.knowledgeBase?.includes('Volkswagen Polo') ? '' : (rawAgent.knowledgeBase || '');
  const voiceLabel = rawAgent.voice === 'maxim' ? 'Максим' : 'Анна';
  const cleanName = `${voiceLabel} — ${cleanCompany || 'Голосовой ассистент'}`;
  const companyGreeting = cleanCompany ? `компания «${cleanCompany}»` : 'наша компания';
  const cleanFirstMessage =
    rawAgent.firstMessage && !isMockCompanyOrTest(rawAgent.firstMessage)
      ? rawAgent.firstMessage
      : `Здравствуйте! Вас приветствует ${companyGreeting}. Меня зовут ${voiceLabel}. Разговор записывается в целях контроля качества. Чтобы переключиться на менеджером, скажите «соедините с менеджером». Чем могу вам помочь?`.replace('на менеджером', 'на менеджера');

  return {
    ...rawAgent,
    companyName: cleanCompany,
    name: cleanName,
    address: cleanAddress,
    phone: cleanPhone,
    pricingAndServices: cleanPricing,
    knowledgeBase: cleanKnowledge,
    firstMessage: cleanFirstMessage
  };
}

const INPUT_CLASS =
  'w-full px-4 py-2.5 min-h-[44px] rounded-[12px] bg-[#F5F5F5] focus:bg-white border border-black/[0.1] focus:border-black text-base sm:text-[13.5px] text-black placeholder:text-[#8C8C8C] focus:outline-none transition-colors';

export const SimpleAgentTab: React.FC<SimpleAgentTabProps> = ({
  agent,
  initialDraft,
  onDraftChange,
  onSaveAgent,
  onOpenVoiceTest
}) => {
  const baselineAgent = useMemo(() => sanitizeAgentConfig(agent), [agent]);

  const [formData, setFormData] = useState<AgentConfig>(() => initialDraft || baselineAgent);
  const [services, setServices] = useState<ServiceItem[]>(() =>
    parsePricing((initialDraft || baselineAgent).pricingAndServices)
  );
  const [isCustomPrompt, setIsCustomPrompt] = useState<boolean>(() => {
    const source = initialDraft || baselineAgent;
    if (!source.systemPrompt?.trim()) return false;
    return source.systemPrompt.trim() !== generateSystemPrompt(source).trim();
  });

  const [playingVoiceId, setPlayingVoiceId] = useState<VoiceId | null>(null);
  const [isGeneratingPrompt, setIsGeneratingPrompt] = useState(false);
  const [promptGenStatus, setPromptGenStatus] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<'companyName' | 'businessActivity' | null>(null);

  const businessActivityRef = useRef<HTMLInputElement>(null);
  const companyNameRef = useRef<HTMLInputElement>(null);

  // Sync when saved `agent` changes externally (e.g. after save or initial session load), unless user has an active draft
  const prevSavedStampRef = useRef(agent.updatedAt + '|' + agent.companyName + '|' + agent.pricingAndServices);
  useEffect(() => {
    const nextStamp = agent.updatedAt + '|' + agent.companyName + '|' + agent.pricingAndServices;
    if (prevSavedStampRef.current !== nextStamp) {
      prevSavedStampRef.current = nextStamp;
      const cleaned = sanitizeAgentConfig(agent);
      setFormData(cleaned);
      setServices(parsePricing(cleaned.pricingAndServices));
      setIsCustomPrompt(
        Boolean(agent.systemPrompt?.trim() && agent.systemPrompt.trim() !== generateSystemPrompt(cleaned).trim())
      );
    }
  }, [agent]);

  useEffect(() => {
    return () => {
      VoiceSimulator.stop();
    };
  }, []);

  const serializedCurrentPricing = useMemo(() => serializePricing(services), [services]);

  const effectiveSystemPrompt = useMemo(() => {
    if (isCustomPrompt && formData.systemPrompt?.trim()) {
      return formData.systemPrompt;
    }
    return generateSystemPrompt({
      ...formData,
      pricingAndServices: serializedCurrentPricing
    });
  }, [formData, isCustomPrompt, serializedCurrentPricing]);

  const isDirty = useMemo(() => {
    const bPrompt = effectiveSystemPrompt.trim();
    const savedPrompt = (baselineAgent.systemPrompt || generateSystemPrompt(baselineAgent)).trim();

    return (
      formData.companyName.trim() !== baselineAgent.companyName.trim() ||
      (formData.businessActivity || '').trim() !== (baselineAgent.businessActivity || '').trim() ||
      (formData.phone || '').trim() !== (baselineAgent.phone || '').trim() ||
      (formData.city || '').trim() !== (baselineAgent.city || '').trim() ||
      (formData.address || '').trim() !== (baselineAgent.address || '').trim() ||
      (formData.workingHours || '').trim() !== (baselineAgent.workingHours || '').trim() ||
      formData.voice !== baselineAgent.voice ||
      (formData.firstMessage || '').trim() !== (baselineAgent.firstMessage || '').trim() ||
      serializedCurrentPricing.trim() !== serializePricing(parsePricing(baselineAgent.pricingAndServices)).trim() ||
      (isCustomPrompt && bPrompt !== savedPrompt)
    );
  }, [baselineAgent, effectiveSystemPrompt, formData, isCustomPrompt, serializedCurrentPricing]);

  useEffect(() => {
    if (!onDraftChange) return;
    onDraftChange(
      {
        ...formData,
        pricingAndServices: serializedCurrentPricing,
        systemPrompt: effectiveSystemPrompt.trim()
      },
      isDirty
    );
  }, [effectiveSystemPrompt, formData, isDirty, onDraftChange, serializedCurrentPricing]);

  const getVoiceDisplayName = (voice: VoiceId): string => {
    return voice === 'maxim' ? 'Максим' : 'Анна';
  };

  const handleBusinessActivityChange = (val: string) => {
    if (invalidField === 'businessActivity') {
      setInvalidField(null);
      setValidationError(null);
    }
    const lower = val.toLowerCase();
    const inferredNiche: AgentConfig['niche'] = /(?:сто|автосерв|шиномонт|ремонт авто|детейл|мойк)/i.test(lower)
      ? 'auto_service'
      : /(?:автошкол|вожден|пдд|категор)/i.test(lower)
      ? 'driving_school'
      : /(?:стомат|клиник|мед|врач|зуб|терапевт)/i.test(lower)
      ? 'medical_clinic'
      : /(?:салон|барбер|стрижк|маникюр|косметол|красот|бьюти)/i.test(lower)
      ? 'beauty_salon'
      : 'custom';
    const updated: AgentConfig = {
      ...formData,
      niche: inferredNiche,
      businessActivity: val,
      updatedAt: new Date().toISOString()
    };
    if (!isCustomPrompt) {
      updated.systemPrompt = generateSystemPrompt(updated);
    }
    setFormData(updated);
  };

  const handleSelectVoice = (voice: VoiceId) => {
    const voiceLabel = getVoiceDisplayName(voice);
    const defaultGreeting = `Здравствуйте! Вас приветствует компания. Меня зовут ${voiceLabel}. Разговор записывается в целях контроля качества. Чтобы переключиться на менеджера, скажите «соедините с менеджером». Чем могу вам помочь?`;
    const updated: AgentConfig = {
      ...formData,
      voice,
      name: `${voiceLabel} — ${formData.companyName || 'Голосовой ассистент'}`,
      firstMessage: adaptGreetingForVoice(
        formData.firstMessage || defaultGreeting,
        voice,
        formData.companyName,
        formData.companyName
      )
    };
    setFormData(updated);
  };

  const handlePlayVoiceSample = (voice: VoiceId) => {
    if (playingVoiceId === voice) {
      VoiceSimulator.stop();
      setPlayingVoiceId(null);
      return;
    }

    VoiceSimulator.stop();
    const phrase =
      voice === 'maxim'
        ? `Добрый день! ${formData.companyName || 'Компания'}, специалист Максим. Подскажу по услугам и ценам.`
        : `Здравствуйте! ${formData.companyName || 'Компания'}, меня зовут Анна. С радостью подскажу вам цены и запишу на удобное время!`;

    VoiceSimulator.speak(
      phrase,
      voice,
      () => setPlayingVoiceId(voice),
      () => setPlayingVoiceId(null)
    );
  };

  const handleCompanyNameChange = (nextCompany: string) => {
    if (invalidField === 'companyName') {
      setInvalidField(null);
      setValidationError(null);
    }
    const prevCompany = formData.companyName;
    const voiceLabel = getVoiceDisplayName(formData.voice);
    const syncedGreeting = adaptGreetingForVoice(
      formData.firstMessage,
      formData.voice,
      nextCompany,
      prevCompany
    );
    setFormData({
      ...formData,
      companyName: nextCompany,
      name: `${voiceLabel} — ${nextCompany}`,
      firstMessage: syncedGreeting
    });
  };

  const handleAddService = () => {
    const newItem: ServiceItem = {
      id: `svc-${Date.now()}`,
      name: '',
      price: ''
    };
    const nextServices = [...services, newItem];
    setServices(nextServices);
    setFormData({
      ...formData,
      pricingAndServices: serializePricing(nextServices)
    });
  };

  const handleUpdateService = (id: string, field: 'name' | 'price', value: string) => {
    const nextServices = services.map((s) => (s.id === id ? { ...s, [field]: value } : s));
    setServices(nextServices);
    setFormData({
      ...formData,
      pricingAndServices: serializePricing(nextServices)
    });
  };

  const handleRemoveService = (id: string) => {
    const nextServices = services.filter((s) => s.id !== id);
    setServices(nextServices);
    setFormData({
      ...formData,
      pricingAndServices: serializePricing(nextServices)
    });
  };

  const handleClearServices = () => {
    setServices([]);
    setFormData({
      ...formData,
      pricingAndServices: ''
    });
  };

  const handleDiscardChanges = () => {
    setValidationError(null);
    setInvalidField(null);
    setFormData(baselineAgent);
    setServices(parsePricing(baselineAgent.pricingAndServices));
    setIsCustomPrompt(
      Boolean(
        baselineAgent.systemPrompt?.trim() &&
          baselineAgent.systemPrompt.trim() !== generateSystemPrompt(baselineAgent).trim()
      )
    );
  };

  const handleGenerateAiPrompt = async () => {
    setIsGeneratingPrompt(true);
    setPromptGenStatus(null);
    const currentSnapshot: AgentConfig = {
      ...formData,
      pricingAndServices: serializedCurrentPricing
    };
    const result = await requestAiPromptImprovement(currentSnapshot);
    setIsGeneratingPrompt(false);

    if (result?.systemPrompt) {
      setIsCustomPrompt(true);
      setFormData((prev) => ({
        ...prev,
        pricingAndServices: serializedCurrentPricing,
        systemPrompt: result.systemPrompt
      }));
      setPromptGenStatus('Правила разговора улучшены нейросетью. Нажмите «Сохранить настройки», чтобы закрепить их.');
    } else {
      const localPrompt = generateSystemPrompt(currentSnapshot);
      setIsCustomPrompt(false);
      setFormData((prev) => ({
        ...prev,
        pricingAndServices: serializedCurrentPricing,
        systemPrompt: localPrompt
      }));
      setPromptGenStatus('Сервер ИИ временно недоступен — правила пересобраны локально по вашему прайсу и графику.');
    }
    setTimeout(() => setPromptGenStatus(null), 5000);
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setValidationError(null);
    setInvalidField(null);

    if (!formData.businessActivity?.trim()) {
      setValidationError('Заполните обязательное поле «Сфера бизнеса и деятельность компании».');
      setInvalidField('businessActivity');
      businessActivityRef.current?.focus();
      return;
    }
    if (!formData.companyName.trim()) {
      setValidationError('Укажите название вашей компании или ИП.');
      setInvalidField('companyName');
      companyNameRef.current?.focus();
      return;
    }

    const serializedPricing = serializePricing(services);
    const nextSystemPrompt =
      isCustomPrompt && formData.systemPrompt?.trim()
        ? formData.systemPrompt.trim()
        : generateSystemPrompt({ ...formData, pricingAndServices: serializedPricing });

    const finalized: AgentConfig = {
      ...formData,
      pricingAndServices: serializedPricing,
      systemPrompt: nextSystemPrompt,
      updatedAt: new Date().toISOString()
    };

    setFormData(finalized);
    setIsSaving(true);
    try {
      await onSaveAgent(finalized);
    } catch {
      // Error toast is already displayed by DashboardLayout
    } finally {
      setIsSaving(false);
    }
  };

  const schedulePresets = [
    'Пн-Пт: 09:00 - 18:00, Сб-Вс: выходной',
    'Пн-Сб: 09:00 - 20:00, Вс: 10:00 - 16:00',
    'Ежедневно: 08:30 - 20:30 без обеда'
  ];

  return (
    <form
      id="agent-settings-form"
      aria-labelledby="agent-page-heading"
      onSubmit={handleSave}
      noValidate
      className="space-y-5"
    >
      {/* Clean Editorial Page Header (replaces heavy 220px black banner) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-black/[0.08]">
        <div>
          <h1 id="agent-page-heading" className="font-display text-xl sm:text-2xl font-bold tracking-[-0.03em] text-black">
            Настройка голосового бота
          </h1>
          <p className="text-[13px] text-[#525252] mt-1">
            Заполните профиль компании, голос и прайс в BYN — бот сразу отвечает клиентам по этим данным.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenVoiceTest && (
            <button
              type="button"
              onClick={onOpenVoiceTest}
              className="min-h-[40px] px-4 rounded-full bg-[#F5F5F5] hover:bg-[#EBEBEB] text-black border border-black/[0.08] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Phone className="w-3.5 h-3.5 text-black" />
              <span>Проверить диалог</span>
            </button>
          )}

          <button
            type="submit"
            disabled={isSaving}
            className="min-h-[40px] px-5 rounded-full bg-black hover:bg-[#171717] text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4 text-[#6BFF91]" />
            <span>{isSaving ? 'Сохранение...' : 'Сохранить настройки'}</span>
          </button>
        </div>
      </div>

      {/* Validation Error Alert */}
      {validationError && (
        <div
          role="alert"
          className="p-4 rounded-[16px] bg-[#FFF5F3] border border-[#FE432A]/40 text-[#991B1B] text-[13px] font-semibold"
        >
          {validationError}
        </div>
      )}

      {/* SECTION 01: О вашей компании */}
      <section className="p-5 sm:p-6 rounded-[22px] bg-white border border-black/[0.08] space-y-5">
        <div className="flex items-center gap-3 pb-3.5 border-b border-black/[0.08]">
          <div className="w-8 h-8 rounded-[10px] bg-[#0A0A0A] text-[#D8E738] flex items-center justify-center font-mono font-bold text-[11.5px] shrink-0">
            01
          </div>
          <div>
            <h2 className="font-display text-[16px] font-bold text-black tracking-[-0.02em]">
              О вашей компании
            </h2>
            <p className="text-[12px] text-[#737373]">
              Основная информация для телефонных консультаций
            </p>
          </div>
        </div>

        {/* Сфера бизнеса */}
        <div>
          <FieldLabel
            htmlFor="business-activity"
            label="Сфера бизнеса и деятельность компании"
            required
            helpTitle="Сфера бизнеса вашей компании"
            helpText="Напишите своими словами, чем занимается компания (аренда спецтехники, грузоперевозки, отделка помещений, юруслуги, доставка еды, авторемонт, медицинские услуги и др.). Бот подстраивается под специфику вашей деятельности."
            helpExample={'Аренда автовышек и строительной техники\nРемонт и отделка квартир под ключ\nАвтосервис и шиномонтаж\nСтоматологическая клиника'}
          />
          <input
            ref={businessActivityRef}
            id="business-activity"
            name="businessActivity"
            type="text"
            required
            aria-invalid={invalidField === 'businessActivity' ? 'true' : undefined}
            value={formData.businessActivity || ''}
            onChange={(e) => handleBusinessActivityChange(e.target.value)}
            placeholder="Например: Автосервис и шиномонтаж / Автошкола / Стоматология"
            className={`${INPUT_CLASS} ${invalidField === 'businessActivity' ? 'border-[#FE432A] bg-[#FFF5F3]' : ''}`}
          />
        </div>

        {/* Название и Телефон */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel
              htmlFor="company-name"
              label="Название компании"
              required
              helpTitle="Как написать название компании"
              helpText="Напишите понятное на слух название без «ООО», «ЗАО» и «УНП». Оно автоматически подставится в приветствие бота."
              helpExample={'СпецТрансГрупп\nЮрист Консалт\nМинск Ремонт'}
            />
            <input
              ref={companyNameRef}
              id="company-name"
              name="companyName"
              type="text"
              required
              autoComplete="organization"
              aria-invalid={invalidField === 'companyName' ? 'true' : undefined}
              value={formData.companyName}
              onChange={(e) => handleCompanyNameChange(e.target.value)}
              placeholder="Название вашей компании"
              className={`${INPUT_CLASS} ${invalidField === 'companyName' ? 'border-[#FE432A] bg-[#FFF5F3]' : ''}`}
            />
          </div>

          <div>
            <FieldLabel
              htmlFor="company-phone"
              label="Контактный телефон для клиентов"
              helpTitle="Контактный телефон офиса"
              helpText="Номер в формате +375, который бот назовёт клиенту или отправит в SMS-визитке."
              helpExample="+375 (29) 112-44-55"
            />
            <input
              id="company-phone"
              name="companyPhone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              placeholder="+375 (29) 112-44-55"
              className={`${INPUT_CLASS} font-mono`}
            />
          </div>
        </div>

        {/* Город и Адрес */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <FieldLabel
              htmlFor="company-city"
              label="Город"
              helpTitle="Город обслуживания"
              helpText="Город, в котором находится компания или филиал (Минск, Брест, Гродно и др.)."
              helpExample="Минск"
            />
            <input
              id="company-city"
              name="city"
              type="text"
              autoComplete="address-level2"
              value={formData.city}
              onChange={(e) => setFormData({ ...formData, city: e.target.value })}
              placeholder="Минск"
              className={INPUT_CLASS}
            />
          </div>

          <div className="sm:col-span-2">
            <FieldLabel
              htmlFor="company-address"
              label="Точный адрес (улица, дом, ориентир)"
              helpTitle="Как указать адрес для бота"
              helpText="Укажите точный адрес с ориентиром или ближайшей станцией метро, чтобы бот подсказал клиенту, как проехать."
              helpExample="ул. Тимирязева, 121 (ст.м. Пушкинская, въезд со двора)"
            />
            <input
              id="company-address"
              name="address"
              type="text"
              autoComplete="street-address"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              placeholder="ул. Тимирязева, 121 (район Ждановичи)"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        {/* График работы */}
        <div className="space-y-2">
          <FieldLabel
            htmlFor="company-hours"
            label="График работы компании"
            helpTitle="Как указать график работы"
            helpText="Укажите рабочие дни, часы и выходные — бот сверяется с этим графиком при записи клиента."
            helpExample="Пн-Пт: 09:00 - 20:00, Сб: 10:00 - 16:00, Вс: выходной"
          />
          <input
            id="company-hours"
            name="workingHours"
            type="text"
            value={formData.workingHours}
            onChange={(e) => setFormData({ ...formData, workingHours: e.target.value })}
            placeholder="Пн-Пт: 09:00 - 18:00, Сб-Вс: выходной"
            className={INPUT_CLASS}
          />

          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#737373] mr-1">
              Быстрый выбор:
            </span>
            {schedulePresets.map((preset, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setFormData({ ...formData, workingHours: preset })}
                className="min-h-[30px] text-[11.5px] px-3 py-1 rounded-full bg-[#F5F5F5] hover:bg-black hover:text-white border border-black/[0.06] text-[#404040] font-medium transition-colors cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 02: Голос и приветствие */}
      <section className="p-5 sm:p-6 rounded-[22px] bg-white border border-black/[0.08] space-y-5">
        <div className="flex items-center gap-3 pb-3.5 border-b border-black/[0.08]">
          <div className="w-8 h-8 rounded-[10px] bg-[#0A0A0A] text-[#6BFF91] flex items-center justify-center font-mono font-bold text-[11.5px] shrink-0">
            02
          </div>
          <div>
            <h2 className="font-display text-[16px] font-bold text-black tracking-[-0.02em]">
              Голос и приветствие
            </h2>
            <p className="text-[12px] text-[#737373]">
              Кликните по карточке, чтобы выбрать голос, и прослушайте звучание
            </p>
          </div>
        </div>

        {/* Выбор голоса — вся верхняя область карточки является радио-label */}
        <fieldset className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <legend className="visually-hidden">Тембр голоса бота</legend>
          {[
            { id: 'anna' as const, name: 'Анна · женский', desc: 'Приветливый голос администратора клиники, салона или офиса' },
            { id: 'maxim' as const, name: 'Максим · мужской', desc: 'Спокойный голос мастера-консультанта для СТО и сервиса' }
          ].map((v) => {
            const isSelected = formData.voice === v.id;
            const isPlayingThis = playingVoiceId === v.id;
            return (
              <div
                key={v.id}
                className={`rounded-[18px] border transition-colors flex flex-col justify-between ${
                  isSelected
                    ? 'bg-[#0A0A0A] text-white border-black'
                    : 'bg-[#F5F5F5] text-black border-black/[0.08] hover:bg-[#EBEBEB]'
                }`}
              >
                <label className="p-4 pb-3 flex items-start justify-between gap-3 cursor-pointer select-none">
                  <div className="min-w-0">
                    <div className="font-display text-[15px] font-bold">{v.name}</div>
                    <div className={`text-[12px] mt-1 leading-snug ${isSelected ? 'text-white/65' : 'text-[#525252]'}`}>
                      {v.desc}
                    </div>
                  </div>
                  <input
                    type="radio"
                    name="botVoice"
                    value={v.id}
                    checked={isSelected}
                    onChange={() => handleSelectVoice(v.id)}
                    className="visually-hidden"
                  />
                  <span
                    aria-hidden="true"
                    className={`w-5 h-5 mt-0.5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                      isSelected ? 'border-[#6BFF91] bg-[#6BFF91]' : 'border-black/30 bg-white'
                    }`}
                  >
                    {isSelected && <span className="w-2 h-2 rounded-full bg-black" />}
                  </span>
                </label>

                <div className="px-4 pb-4 pt-1 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleSelectVoice(v.id);
                      handlePlayVoiceSample(v.id);
                    }}
                    className={`min-h-[36px] px-3.5 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-white/10 hover:bg-white/20 text-white border border-white/15'
                        : 'bg-white hover:bg-black hover:text-white text-black border border-black/[0.08]'
                    }`}
                  >
                    {isPlayingThis ? <Pause className="w-3.5 h-3.5 text-[#6BFF91]" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{isPlayingThis ? 'Остановить' : 'Послушать голос'}</span>
                  </button>

                  {isSelected && (
                    <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] font-bold text-[#6BFF91]">
                      ✓ Выбран
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </fieldset>

        {/* Первое сообщение */}
        <div>
          <FieldLabel
            htmlFor="first-message"
            label="Приветствие бота (первая фраза при звонке)"
            helpTitle="Как составить первое сообщение"
            helpText="Первая фраза, которую услышит клиент. Предупреждение о записи разговора добавляется согласно Закону РБ № 99-З."
            helpExample="Здравствуйте! Вас приветствует компания, меня зовут Анна. Разговор записывается. Чем могу вам помочь?"
          />
          <AutoGrowTextarea
            id="first-message"
            name="firstMessage"
            rows={2}
            value={formData.firstMessage}
            onChange={(e) => setFormData({ ...formData, firstMessage: e.target.value })}
            placeholder="Здравствуйте! Компания..., меня зовут Анна..."
            className="px-4 py-3 rounded-[14px] bg-[#F5F5F5] focus:bg-white border border-black/[0.1] focus:border-black text-base sm:text-[13.5px] text-black leading-relaxed focus:outline-none transition-colors"
          />
        </div>
      </section>

      {/* SECTION 03: Услуги и цены */}
      <section className="p-5 sm:p-6 rounded-[22px] bg-white border border-black/[0.08] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-black/[0.08]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-[10px] bg-[#D8E738] text-black flex items-center justify-center font-mono font-bold text-[11.5px] shrink-0">
              03
            </div>
            <div>
              <h2 className="font-display text-[16px] font-bold text-black tracking-[-0.02em]">
                Услуги и цены в BYN
              </h2>
              <p className="text-[12px] text-[#737373]">
                Добавьте основные позиции прайс-листа для точной консультации
              </p>
            </div>
          </div>

          {services.length > 0 && (
            <button
              type="button"
              onClick={handleClearServices}
              className="text-[12px] font-medium text-[#737373] hover:text-[#FE432A] underline underline-offset-4 cursor-pointer"
            >
              Очистить список
            </button>
          )}
        </div>

        {services.length === 0 ? (
          <div className="p-4 rounded-[14px] bg-[#F5F5F5] text-[12.5px] text-[#525252]">
            Список услуг пока пуст. Добавьте 3–5 ключевых услуг с ориентировочными ценами в BYN.
          </div>
        ) : (
          <div className="space-y-2">
            {services.map((item, idx) => (
              <div
                key={item.id}
                className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 sm:p-3 rounded-[14px] bg-[#F5F5F5] border border-black/[0.06]"
              >
                <div className="flex items-center gap-2.5 flex-1 min-w-0">
                  <span className="font-mono text-[11px] font-bold text-[#737373] w-6 text-center shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <input
                    type="text"
                    name={`serviceName-${idx}`}
                    aria-label={`Название услуги ${idx + 1}`}
                    value={item.name}
                    onChange={(e) => handleUpdateService(item.id, 'name', e.target.value)}
                    placeholder="Название услуги (напр. Замена масла и фильтров)"
                    className="flex-1 min-h-[40px] px-3 py-2 text-base sm:text-[13px] text-black bg-white rounded-[10px] border border-black/[0.08] focus:outline-none focus:border-black"
                  />
                </div>
                <div className="flex items-center gap-2 pl-8 sm:pl-0 shrink-0">
                  <input
                    type="text"
                    name={`servicePrice-${idx}`}
                    inputMode="decimal"
                    aria-label={`Цена услуги ${idx + 1} в BYN`}
                    value={item.price}
                    onChange={(e) => handleUpdateService(item.id, 'price', e.target.value)}
                    placeholder="0"
                    className="w-24 min-h-[40px] px-3 py-2 text-base sm:text-[13px] text-black font-mono font-bold text-right bg-white rounded-[10px] border border-black/[0.08] focus:outline-none focus:border-black"
                  />
                  <span className="font-mono text-[11px] font-bold text-[#525252]">BYN</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveService(item.id)}
                    className="voxi-hit-target w-9 h-9 rounded-full flex items-center justify-center text-[#737373] hover:text-[#FE432A] hover:bg-white cursor-pointer transition-colors"
                    title="Удалить услугу"
                    aria-label={`Удалить услугу ${item.name || idx + 1}`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={handleAddService}
          className="w-full min-h-[42px] rounded-full bg-[#F5F5F5] hover:bg-[#D8E738] border border-dashed border-black/25 hover:border-black text-black text-[12.5px] font-semibold transition-colors cursor-pointer"
        >
          + Добавить услугу в прайс-лист
        </button>
      </section>

      {/* SECTION 04: Продвинутые правила диалога (Disclosure) */}
      <details className="group rounded-[22px] bg-white border border-black/[0.08] overflow-hidden">
        <summary className="p-5 flex items-center justify-between text-[13.5px] font-semibold text-black hover:bg-[#F5F5F5] cursor-pointer list-none transition-colors">
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-[10px] bg-[#F5F5F5] border border-black/[0.06] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-black" />
            </span>
            <span>Продвинутые инструкции для бота (необязательно)</span>
          </div>
          <ChevronDown className="w-4 h-4 text-[#737373] transition-transform group-open:rotate-180" />
        </summary>

        <div className="p-5 pt-4 border-t border-black/[0.08] space-y-3 bg-[#F5F5F5]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <FieldLabel
              htmlFor="system-prompt"
              label="Продвинутая инструкция поведения бота"
              optionalText={isCustomPrompt ? 'своя редакция' : 'собирается автоматически'}
              helpTitle="Что можно дописать в инструкцию"
              helpText="Опишите особые правила компании: например, «всегда спрашивай марку автомобиля» или «уточняй удобный мессенджер». Ваша редакция сохранится и не сбросится."
              helpExample="Обязательно спроси у клиента марку машины и удобное время записи."
            />
            <div className="flex items-center gap-3">
              {isCustomPrompt && (
                <button
                  type="button"
                  onClick={() => {
                    const localPrompt = generateSystemPrompt({
                      ...formData,
                      pricingAndServices: serializedCurrentPricing
                    });
                    setIsCustomPrompt(false);
                    setFormData({ ...formData, systemPrompt: localPrompt });
                    setPromptGenStatus('Правила сброшены к стандартным.');
                    setTimeout(() => setPromptGenStatus(null), 3000);
                  }}
                  className="text-[11.5px] font-medium text-[#737373] hover:text-black underline underline-offset-4 cursor-pointer"
                >
                  Сбросить к стандартным
                </button>
              )}
              <button
                type="button"
                onClick={handleGenerateAiPrompt}
                disabled={isGeneratingPrompt}
                className="min-h-[34px] px-3.5 rounded-full bg-black hover:bg-[#171717] text-white text-[11.5px] font-semibold disabled:opacity-50 cursor-pointer transition-colors"
              >
                {isGeneratingPrompt ? 'Обновляем правила...' : 'Улучшить через ИИ'}
              </button>
            </div>
          </div>

          <textarea
            id="system-prompt"
            name="systemPrompt"
            rows={6}
            value={effectiveSystemPrompt}
            onChange={(e) => {
              setIsCustomPrompt(true);
              setFormData({ ...formData, systemPrompt: e.target.value });
            }}
            placeholder="Инструкция для ИИ..."
            className="w-full p-4 rounded-[14px] bg-white border border-black/[0.1] text-[12.5px] text-black font-mono leading-relaxed focus:outline-none focus:border-black resize-y"
          />

          {promptGenStatus && (
            <p role="status" className="text-[12px] text-[#15803D] font-medium">
              {promptGenStatus}
            </p>
          )}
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
            <span className="font-medium">Есть несохранённые изменения в настройках бота</span>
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
