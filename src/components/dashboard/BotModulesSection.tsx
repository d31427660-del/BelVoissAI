import React, { useState } from 'react';
import {
  CloseCircleIcon as X,
  Widget5Icon,
  UsersGroupTwoRoundedIcon as UsersIcon,
  DocumentTextIcon,
  ChatRoundDotsIcon as MessageSquare,
  WalletMoneyIcon,
  SendSquareIcon as Send,
  CheckCircleIcon,
} from '@solar-icons/react/bold-duotone';
import {
  AgentModulesConfig,
  AgentObjectItem,
  AgentServiceItem,
  AgentTeamMember,
  CallGoalType,
} from '../../types';
import {
  CALL_GOAL_LABELS,
  QUICK_QUALIFICATION_CHIPS,
} from '../../lib/agentModules';
import { sendTestTelegramCard } from '../../lib/voiceEngineService';
import { AutoGrowTextarea, FieldLabel } from './FieldHelp';

interface BotModulesSectionProps {
  modules: AgentModulesConfig;
  knowledgeBase: string;
  companyName: string;
  onChangeModules: (next: AgentModulesConfig) => void;
  onChangeKnowledgeBase: (nextKb: string) => void;
}

const ROW_INPUT_CLASS =
  'w-full min-h-[40px] px-3 py-2 text-base sm:text-[13px] text-black bg-white rounded-[10px] border border-black/[0.08] focus:outline-none focus:border-black placeholder:text-[#8C8C8C] transition-colors';

export const BotModulesSection: React.FC<BotModulesSectionProps> = ({
  modules,
  knowledgeBase,
  companyName,
  onChangeModules,
  onChangeKnowledgeBase,
}) => {
  const [testingMemberId, setTestingMemberId] = useState<string | null>(null);
  const [memberTestResult, setMemberTestResult] = useState<
    Record<string, { ok: boolean; message: string }>
  >({});

  const toggleModule = (
    key: 'services' | 'objects' | 'team' | 'qualification' | 'knowledge'
  ) => {
    onChangeModules({
      ...modules,
      [key]: {
        ...modules[key],
        enabled: !modules[key].enabled,
      },
    });
  };

  // --- Services handlers ---
  const handleAddService = () => {
    const newItem: AgentServiceItem = {
      id: `svc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: '',
      price: '',
    };
    onChangeModules({
      ...modules,
      services: {
        ...modules.services,
        items: [...modules.services.items, newItem],
      },
    });
  };

  const handleUpdateService = (
    id: string,
    field: 'name' | 'price',
    value: string
  ) => {
    onChangeModules({
      ...modules,
      services: {
        ...modules.services,
        items: modules.services.items.map((s) =>
          s.id === id ? { ...s, [field]: value } : s
        ),
      },
    });
  };

  const handleRemoveService = (id: string) => {
    onChangeModules({
      ...modules,
      services: {
        ...modules.services,
        items: modules.services.items.filter((s) => s.id !== id),
      },
    });
  };

  const handleClearServices = () => {
    onChangeModules({
      ...modules,
      services: {
        ...modules.services,
        items: [],
      },
    });
  };

  // --- Objects handlers ---
  const handleToggleDutyMode = (dutyMode: boolean) => {
    onChangeModules({
      ...modules,
      objects: {
        ...modules.objects,
        dutyMode,
      },
    });
  };

  const handleAddObject = () => {
    const newItem: AgentObjectItem = {
      id: `obj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: '',
      details: '',
      assigneeId: undefined,
    };
    onChangeModules({
      ...modules,
      objects: {
        ...modules.objects,
        items: [...modules.objects.items, newItem],
      },
    });
  };

  const handleUpdateObject = (
    id: string,
    field: 'title' | 'details' | 'assigneeId',
    value: string
  ) => {
    onChangeModules({
      ...modules,
      objects: {
        ...modules.objects,
        items: modules.objects.items.map((o) =>
          o.id === id
            ? { ...o, [field]: field === 'assigneeId' && !value ? undefined : value }
            : o
        ),
      },
    });
  };

  const handleRemoveObject = (id: string) => {
    onChangeModules({
      ...modules,
      objects: {
        ...modules.objects,
        items: modules.objects.items.filter((o) => o.id !== id),
      },
    });
  };

  // --- Team handlers ---
  const handleAddTeamMember = () => {
    const newMember: AgentTeamMember = {
      id: `tm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: '',
      role: '',
      phoneOrExt: '',
      telegramChatId: '',
    };
    onChangeModules({
      ...modules,
      team: {
        ...modules.team,
        members: [...modules.team.members, newMember],
      },
    });
  };

  const handleUpdateTeamMember = (
    id: string,
    field: 'name' | 'role' | 'phoneOrExt' | 'telegramChatId',
    value: string
  ) => {
    onChangeModules({
      ...modules,
      team: {
        ...modules.team,
        members: modules.team.members.map((m) =>
          m.id === id ? { ...m, [field]: value } : m
        ),
      },
    });
  };

  const handleRemoveTeamMember = (id: string) => {
    onChangeModules({
      ...modules,
      team: {
        ...modules.team,
        members: modules.team.members.filter((m) => m.id !== id),
      },
      objects: {
        ...modules.objects,
        items: modules.objects.items.map((o) =>
          o.assigneeId === id ? { ...o, assigneeId: undefined } : o
        ),
      },
    });
  };

  const handleTestMemberTelegram = async (member: AgentTeamMember) => {
    const chatId = (member.telegramChatId || '').trim();
    if (!chatId) return;
    setTestingMemberId(member.id);
    const res = await sendTestTelegramCard({
      chatId,
      companyName: `${companyName || 'Компания'} (${member.name || 'Сотрудник'})`,
    });
    setTestingMemberId(null);
    setMemberTestResult((prev) => ({ ...prev, [member.id]: res }));
  };

  // --- Qualification handlers ---
  const handleCallGoalChange = (callGoal: CallGoalType) => {
    onChangeModules({
      ...modules,
      qualification: {
        ...modules.qualification,
        callGoal,
      },
    });
  };

  const handleAddQuestion = (initialText = '') => {
    onChangeModules({
      ...modules,
      qualification: {
        ...modules.qualification,
        questions: [...modules.qualification.questions, initialText],
      },
    });
  };

  const handleUpdateQuestion = (idx: number, value: string) => {
    const next = [...modules.qualification.questions];
    next[idx] = value;
    onChangeModules({
      ...modules,
      qualification: {
        ...modules.qualification,
        questions: next,
      },
    });
  };

  const handleRemoveQuestion = (idx: number) => {
    onChangeModules({
      ...modules,
      qualification: {
        ...modules.qualification,
        questions: modules.qualification.questions.filter((_, i) => i !== idx),
      },
    });
  };

  const moduleCards: Array<{
    key: 'services' | 'objects' | 'team' | 'qualification' | 'knowledge';
    title: string;
    desc: string;
    badge?: string;
    icon: React.ReactNode;
  }> = [
    {
      key: 'services',
      title: 'Прайс-лист',
      desc: 'Услуги и гибкие цены',
      badge:
        modules.services.enabled && modules.services.items.length > 0
          ? String(modules.services.items.length)
          : undefined,
      icon: <WalletMoneyIcon className="w-4 h-4" />,
    },
    {
      key: 'objects',
      title: 'Объекты / Дежурный',
      desc: 'Недвижимость, авто, аренда',
      badge: modules.objects.enabled
        ? modules.objects.dutyMode
          ? 'Дежурный'
          : String(modules.objects.items.length)
        : undefined,
      icon: <Widget5Icon className="w-4 h-4" />,
    },
    {
      key: 'team',
      title: 'Команда агентов',
      desc: 'Закрепление и личный TG',
      badge:
        modules.team.enabled && modules.team.members.length > 0
          ? String(modules.team.members.length)
          : undefined,
      icon: <UsersIcon className="w-4 h-4" />,
    },
    {
      key: 'qualification',
      title: 'Вопросы клиенту',
      desc: 'Анкета и цель звонка',
      badge:
        modules.qualification.enabled && modules.qualification.questions.length > 0
          ? String(modules.qualification.questions.length)
          : undefined,
      icon: <MessageSquare className="w-4 h-4" />,
    },
    {
      key: 'knowledge',
      title: 'База знаний',
      desc: 'Условия, FAQ и нюансы',
      badge: modules.knowledge.enabled && knowledgeBase.trim() ? 'Заполнено' : undefined,
      icon: <DocumentTextIcon className="w-4 h-4" />,
    },
  ];

  const activeCount = moduleCards.filter((c) => modules[c.key].enabled).length;

  return (
    <section className="p-5 sm:p-6 rounded-[22px] bg-white border border-black/[0.08] space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-black/[0.08]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-[10px] bg-[#D8E738] text-black flex items-center justify-center font-mono font-bold text-[11.5px] shrink-0">
            03
          </div>
          <div>
            <h2 className="font-display text-[16px] font-bold text-black tracking-[-0.02em]">
              Модули и сценарий работы бота
            </h2>
            <p className="text-[12px] text-[#737373]">
              Включите только нужные кубики под бизнес клиента — лишние блоки не попадут в промпт
            </p>
          </div>
        </div>
        <span className="font-mono text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#F5F5F5] border border-black/[0.08] text-black">
          Активно: {activeCount} из 5
        </span>
      </div>

      {/* Module Switcher Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {moduleCards.map((card) => {
          const isOn = modules[card.key].enabled;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => toggleModule(card.key)}
              aria-pressed={isOn}
              className={`p-3 rounded-[14px] border text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                isOn
                  ? 'bg-[#0A0A0A] text-white border-black'
                  : 'bg-[#F5F5F5] text-black border-black/[0.08] hover:bg-[#EBEBEB]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span
                  className={`w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0 ${
                    isOn ? 'bg-white/10 text-[#6BFF91]' : 'bg-white text-black border border-black/[0.06]'
                  }`}
                >
                  {card.icon}
                </span>
                {card.badge ? (
                  <span
                    className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      isOn ? 'bg-[#6BFF91] text-black' : 'bg-white text-black'
                    }`}
                  >
                    {card.badge}
                  </span>
                ) : (
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      isOn ? 'bg-[#6BFF91]' : 'bg-black/15'
                    }`}
                  />
                )}
              </div>
              <div>
                <div className="font-display text-[13px] font-bold leading-tight">
                  {card.title}
                </div>
                <div
                  className={`text-[11px] mt-0.5 leading-snug ${
                    isOn ? 'text-white/65' : 'text-[#737373]'
                  }`}
                >
                  {card.desc}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {activeCount === 0 && (
        <div className="p-4 rounded-[14px] bg-[#FFF5F3] border border-[#FE432A]/30 text-[#991B1B] text-[12.5px]">
          Все модули выключены. Включите хотя бы один блок выше (например, «Объекты / Дежурный» или «Вопросы клиенту»), чтобы бот понимал сценарий разговора.
        </div>
      )}

      {/* ACTIVE MODULE 1: Прайс-лист */}
      {modules.services.enabled && (
        <div className="p-4 sm:p-5 rounded-[18px] bg-[#F5F5F5] border border-black/[0.08] space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-[14.5px] font-bold text-black">
                Прайс-лист и услуги
              </h3>
              <p className="text-[12px] text-[#525252]">
                Можно указывать точные цены в BYN или свободный формат: «от 60 BYN», «120 BYN/сутки», «бесплатно»
              </p>
            </div>
            {modules.services.items.length > 0 && (
              <button
                type="button"
                onClick={handleClearServices}
                className="text-[12px] font-medium text-[#737373] hover:text-[#FE432A] underline underline-offset-4 cursor-pointer"
              >
                Очистить список
              </button>
            )}
          </div>

          {modules.services.items.length === 0 ? (
            <div className="p-3.5 rounded-[12px] bg-white border border-black/[0.06] text-[12.5px] text-[#525252]">
              Список пока пуст. Добавьте основные позиции или выключите модуль, если у компании нет фиксированного прайса.
            </div>
          ) : (
            <div className="space-y-2">
              {modules.services.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 rounded-[12px] bg-white border border-black/[0.06]"
                >
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className="font-mono text-[11px] font-bold text-[#737373] w-6 text-center shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <input
                      type="text"
                      name={`serviceName-${idx}`}
                      aria-label={`Название услуги ${idx + 1}`}
                      value={item.name}
                      onChange={(e) => handleUpdateService(item.id, 'name', e.target.value)}
                      placeholder="Название услуги или позиции (напр. Замена масла)"
                      className={ROW_INPUT_CLASS}
                    />
                  </div>
                  <div className="flex items-center gap-2 pl-8 sm:pl-0 shrink-0">
                    <input
                      type="text"
                      name={`servicePrice-${idx}`}
                      aria-label={`Цена или условие ${idx + 1}`}
                      value={item.price}
                      onChange={(e) => handleUpdateService(item.id, 'price', e.target.value)}
                      placeholder="от 60 BYN"
                      className="w-36 sm:w-40 min-h-[40px] px-3 py-2 text-base sm:text-[13px] text-black font-mono bg-[#F5F5F5] focus:bg-white rounded-[10px] border border-black/[0.08] focus:outline-none focus:border-black"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveService(item.id)}
                      className="voxi-hit-target w-9 h-9 rounded-full flex items-center justify-center text-[#737373] hover:text-[#FE432A] hover:bg-[#F5F5F5] cursor-pointer transition-colors"
                      title="Удалить позицию"
                      aria-label={`Удалить позицию ${item.name || idx + 1}`}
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
            className="w-full min-h-[40px] rounded-full bg-white hover:bg-[#D8E738] border border-dashed border-black/25 hover:border-black text-black text-[12.5px] font-semibold transition-colors cursor-pointer"
          >
            + Добавить позицию в прайс-лист
          </button>
        </div>
      )}

      {/* ACTIVE MODULE 2: Объекты и ИИ-дежурный */}
      {modules.objects.enabled && (
        <div className="p-4 sm:p-5 rounded-[18px] bg-[#F5F5F5] border border-black/[0.08] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-[14.5px] font-bold text-black">
                Объекты и режим ИИ-дежурного
              </h3>
              <p className="text-[12px] text-[#525252]">
                Для агентств недвижимости, застройщиков, автохаусов, проката техники и аренды
              </p>
            </div>

            <div className="inline-flex p-1 rounded-full bg-white border border-black/[0.08] self-start sm:self-auto shrink-0">
              <button
                type="button"
                onClick={() => handleToggleDutyMode(true)}
                className={`min-h-[34px] px-3.5 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                  modules.objects.dutyMode ? 'bg-black text-white' : 'text-[#525252] hover:text-black'
                }`}
              >
                ИИ-дежурный (без списка)
              </button>
              <button
                type="button"
                onClick={() => handleToggleDutyMode(false)}
                className={`min-h-[34px] px-3.5 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                  !modules.objects.dutyMode ? 'bg-black text-white' : 'text-[#525252] hover:text-black'
                }`}
              >
                Каталог объектов
              </button>
            </div>
          </div>

          {modules.objects.dutyMode ? (
            <div className="p-4 rounded-[14px] bg-white border border-black/[0.08] space-y-2">
              <div className="flex items-center gap-2 text-[13px] font-bold text-black">
                <CheckCircleIcon className="w-4 h-4 text-[#15803D] shrink-0" />
                <span>Включён режим ИИ-дежурного на перехват звонков</span>
              </div>
              <p className="text-[12.5px] text-[#525252] leading-relaxed">
                Список объектов заполнять не нужно. Когда ответственный специалист не берёт трубку, бот вежливо перехватывает звонок, спрашивает какой объект или адрес интересует клиента, и сообщает, что специалист скоро перезвонит.
              </p>
              {!modules.team.enabled && (
                <button
                  type="button"
                  onClick={() => toggleModule('team')}
                  className="text-[12px] font-semibold text-black underline underline-offset-4 hover:text-[#15803D] cursor-pointer"
                >
                  + Включить модуль «Команда агентов», чтобы заявки улетали лично нужному риелтору в Telegram
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {modules.objects.items.length === 0 ? (
                <div className="p-3.5 rounded-[12px] bg-white border border-black/[0.06] text-[12.5px] text-[#525252]">
                  Добавьте актуальные объекты (квартиры, дома, авто, технику). При включённом модуле «Команда агентов» за каждым объектом можно закрепить ответственного сотрудника.
                </div>
              ) : (
                modules.objects.items.map((obj, idx) => (
                  <div
                    key={obj.id}
                    className="p-3 rounded-[12px] bg-white border border-black/[0.06] space-y-2"
                  >
                    <div className="flex flex-col lg:flex-row gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <span className="font-mono text-[11px] font-bold text-[#737373] w-6 text-center shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <input
                          type="text"
                          value={obj.title}
                          onChange={(e) => handleUpdateObject(obj.id, 'title', e.target.value)}
                          placeholder="Объект / Адрес (напр. 2-к кв., ул. Притыцкого, 83)"
                          className={ROW_INPUT_CLASS}
                        />
                      </div>
                      <input
                        type="text"
                        value={obj.details}
                        onChange={(e) => handleUpdateObject(obj.id, 'details', e.target.value)}
                        placeholder="Параметры и цена (напр. 58 м², 7 эт., 245 000 BYN)"
                        className={`${ROW_INPUT_CLASS} lg:flex-1`}
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          aria-label={`Ответственный за объект ${idx + 1}`}
                          value={obj.assigneeId || ''}
                          onChange={(e) => handleUpdateObject(obj.id, 'assigneeId', e.target.value)}
                          className="min-h-[40px] px-3 py-2 text-[12.5px] text-black bg-[#F5F5F5] rounded-[10px] border border-black/[0.08] focus:outline-none focus:border-black lg:w-44"
                        >
                          <option value="">Ответственный: общий</option>
                          {modules.team.members
                            .filter((m) => m.name.trim())
                            .map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleRemoveObject(obj.id)}
                          className="voxi-hit-target w-9 h-9 rounded-full flex items-center justify-center text-[#737373] hover:text-[#FE432A] hover:bg-[#F5F5F5] cursor-pointer transition-colors"
                          title="Удалить объект"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}

              <button
                type="button"
                onClick={handleAddObject}
                className="w-full min-h-[40px] rounded-full bg-white hover:bg-[#D8E738] border border-dashed border-black/25 hover:border-black text-black text-[12.5px] font-semibold transition-colors cursor-pointer"
              >
                + Добавить объект в каталог
              </button>
            </div>
          )}
        </div>
      )}

      {/* ACTIVE MODULE 3: Команда агентов / ответственные */}
      {modules.team.enabled && (
        <div className="p-4 sm:p-5 rounded-[18px] bg-[#F5F5F5] border border-black/[0.08] space-y-3.5">
          <div>
            <h3 className="font-display text-[14.5px] font-bold text-black">
              Команда и адресная доставка заявок в Telegram
            </h3>
            <p className="text-[12px] text-[#525252]">
              Заявка всегда уйдёт в общий Telegram компании, а если совпал номер переадресации (SIP Diversion), объект или имя сотрудника — мгновенно продублируется ему лично в Telegram.
            </p>
          </div>

          {modules.team.members.length === 0 ? (
            <div className="p-3.5 rounded-[12px] bg-white border border-black/[0.06] text-[12.5px] text-[#525252]">
              Добавьте агентов или менеджеров, указав их внутренний/мобильный номер и личный Telegram Chat ID.
            </div>
          ) : (
            <div className="space-y-2.5">
              {modules.team.members.map((member, idx) => {
                const testRes = memberTestResult[member.id];
                return (
                  <div
                    key={member.id}
                    className="p-3 rounded-[12px] bg-white border border-black/[0.06] space-y-2"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2 items-center">
                      <div className="lg:col-span-3 flex items-center gap-2">
                        <span className="font-mono text-[11px] font-bold text-[#737373] w-5 text-center shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <input
                          type="text"
                          value={member.name}
                          onChange={(e) => handleUpdateTeamMember(member.id, 'name', e.target.value)}
                          placeholder="Имя (напр. Дмитрий)"
                          className={ROW_INPUT_CLASS}
                        />
                      </div>
                      <input
                        type="text"
                        value={member.role || ''}
                        onChange={(e) => handleUpdateTeamMember(member.id, 'role', e.target.value)}
                        placeholder="Роль (напр. Риелтор)"
                        className={`${ROW_INPUT_CLASS} lg:col-span-2`}
                      />
                      <input
                        type="text"
                        value={member.phoneOrExt || ''}
                        onChange={(e) => handleUpdateTeamMember(member.id, 'phoneOrExt', e.target.value)}
                        placeholder="Тел. / доб. АТС (104 или +375...)"
                        className={`${ROW_INPUT_CLASS} font-mono lg:col-span-3`}
                      />
                      <div className="lg:col-span-4 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={member.telegramChatId || ''}
                          onChange={(e) => handleUpdateTeamMember(member.id, 'telegramChatId', e.target.value)}
                          placeholder="Telegram Chat ID"
                          className={`${ROW_INPUT_CLASS} font-mono flex-1`}
                        />
                        <button
                          type="button"
                          disabled={!member.telegramChatId?.trim() || testingMemberId === member.id}
                          onClick={() => handleTestMemberTelegram(member)}
                          title="Отправить тест в Telegram сотрудника"
                          className="min-h-[40px] px-3 rounded-[10px] bg-[#0A0A0A] hover:bg-[#171717] text-white text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0 disabled:opacity-35 cursor-pointer transition-colors"
                        >
                          <Send className="w-3.5 h-3.5 text-[#6BFF91]" />
                          <span>{testingMemberId === member.id ? '...' : 'Тест'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveTeamMember(member.id)}
                          className="voxi-hit-target w-9 h-9 rounded-full flex items-center justify-center text-[#737373] hover:text-[#FE432A] hover:bg-[#F5F5F5] cursor-pointer transition-colors shrink-0"
                          title="Удалить сотрудника"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {testRes && (
                      <div
                        role="status"
                        className={`text-[11.5px] font-medium px-3 py-1.5 rounded-[8px] ${
                          testRes.ok
                            ? 'bg-[#0A0A0A] text-[#6BFF91]'
                            : 'bg-[#FFF5F3] text-[#991B1B]'
                        }`}
                      >
                        {testRes.message}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={handleAddTeamMember}
            className="w-full min-h-[40px] rounded-full bg-white hover:bg-[#D8E738] border border-dashed border-black/25 hover:border-black text-black text-[12.5px] font-semibold transition-colors cursor-pointer"
          >
            + Добавить сотрудника в команду
          </button>
        </div>
      )}

      {/* ACTIVE MODULE 4: Вопросы клиенту (Квалификация) */}
      {modules.qualification.enabled && (
        <div className="p-4 sm:p-5 rounded-[18px] bg-[#F5F5F5] border border-black/[0.08] space-y-4">
          <div>
            <h3 className="font-display text-[14.5px] font-bold text-black">
              Вопросы клиенту и цель звонка
            </h3>
            <p className="text-[12px] text-[#525252]">
              Задайте цель диалога и конкретные вопросы, которые бот должен мягко уточнить (по одному за реплику)
            </p>
          </div>

          {/* Call Goal selector */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(Object.keys(CALL_GOAL_LABELS) as CallGoalType[]).map((goalKey) => {
              const isSelected = modules.qualification.callGoal === goalKey;
              const meta = CALL_GOAL_LABELS[goalKey];
              return (
                <button
                  key={goalKey}
                  type="button"
                  onClick={() => handleCallGoalChange(goalKey)}
                  className={`p-3 rounded-[12px] border text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0A0A0A] text-white border-black'
                      : 'bg-white text-black border-black/[0.08] hover:border-black/30'
                  }`}
                >
                  <div className="font-display text-[12.5px] font-bold">{meta.label}</div>
                  <div
                    className={`text-[11px] mt-0.5 leading-snug ${
                      isSelected ? 'text-white/65' : 'text-[#737373]'
                    }`}
                  >
                    {meta.desc}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Questions list */}
          <div className="space-y-2">
            {modules.qualification.questions.map((q, idx) => (
              <div
                key={`q-${idx}`}
                className="flex items-center gap-2 p-2 rounded-[12px] bg-white border border-black/[0.06]"
              >
                <span className="font-mono text-[11px] font-bold text-[#737373] w-6 text-center shrink-0">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <input
                  type="text"
                  value={q}
                  onChange={(e) => handleUpdateQuestion(idx, e.target.value)}
                  placeholder="Вопрос, который бот задаст клиенту..."
                  className={ROW_INPUT_CLASS}
                />
                <button
                  type="button"
                  onClick={() => handleRemoveQuestion(idx)}
                  className="voxi-hit-target w-9 h-9 rounded-full flex items-center justify-center text-[#737373] hover:text-[#FE432A] hover:bg-[#F5F5F5] cursor-pointer transition-colors shrink-0"
                  title="Удалить вопрос"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={() => handleAddQuestion('')}
              className="w-full min-h-[40px] rounded-full bg-white hover:bg-[#D8E738] border border-dashed border-black/25 hover:border-black text-black text-[12.5px] font-semibold transition-colors cursor-pointer"
            >
              + Добавить свой вопрос
            </button>
          </div>

          {/* Quick clickable chips (manual insert only) */}
          <div className="space-y-1.5 pt-1">
            <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#737373]">
              Быстро добавить популярный вопрос:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_QUALIFICATION_CHIPS.map((chip) => {
                const alreadyAdded = modules.qualification.questions.some(
                  (q) => q.trim().toLowerCase() === chip.toLowerCase()
                );
                return (
                  <button
                    key={chip}
                    type="button"
                    disabled={alreadyAdded}
                    onClick={() => handleAddQuestion(chip)}
                    className={`min-h-[30px] text-[11.5px] px-3 py-1 rounded-full border transition-colors ${
                      alreadyAdded
                        ? 'bg-[#0A0A0A] text-[#6BFF91] border-black cursor-default'
                        : 'bg-white hover:bg-black hover:text-white border-black/[0.08] text-[#404040] cursor-pointer'
                    }`}
                  >
                    {alreadyAdded ? `✓ ${chip}` : `+ ${chip}`}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE MODULE 5: База знаний и условия */}
      {modules.knowledge.enabled && (
        <div className="p-4 sm:p-5 rounded-[18px] bg-[#F5F5F5] border border-black/[0.08] space-y-2.5">
          <FieldLabel
            htmlFor="agent-knowledge-base"
            label="База знаний, условия работы и частые вопросы"
            helpTitle="Что писать в базу знаний"
            helpText="Укажите важные правила компании: рассрочка, способы оплаты, условия выезда замерщика, ориентиры проезда, парковка, комиссия агентства и т.д."
            helpExample="Выезд замерщика по Минску бесплатный. Работаем по договору, есть рассрочка на 6 месяцев по карте Халва."
          />
          <AutoGrowTextarea
            id="agent-knowledge-base"
            name="knowledgeBase"
            rows={3}
            value={knowledgeBase}
            onChange={(e) => onChangeKnowledgeBase(e.target.value)}
            placeholder="Например: Просмотры по предварительной договорённости. Работаем с кредитами банков и семейным капиталом. Офис возле ст.м. Немига."
            className="px-4 py-3 rounded-[14px] bg-white border border-black/[0.1] focus:border-black text-base sm:text-[13.5px] text-black leading-relaxed focus:outline-none transition-colors"
          />
        </div>
      )}
    </section>
  );
};
