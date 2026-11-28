import React, { useState, useRef, useEffect, useMemo, useId } from 'react';
import {
  MagnifierIcon,
  AltArrowDownIcon,
  CheckCircleIcon,
} from '@solar-icons/react/bold-duotone';
import {
  BELARUS_BUSINESS_SPHERES,
  BelarusSphereOption,
  CUSTOM_SPHERE_ID,
} from '../lib/belarusSpheres';

interface BusinessSpherePickerProps {
  value: string;
  onChange: (sphereLabel: string, selectedOption?: BelarusSphereOption) => void;
  variant?: 'light' | 'dark';
  invalid?: boolean;
  describedBy?: string;
}

export const BusinessSpherePicker: React.FC<BusinessSpherePickerProps> = ({
  value,
  onChange,
  variant = 'light',
  invalid = false,
  describedBy,
}) => {
  const baseId = useId();
  const listboxId = `${baseId}-sphere-listbox`;
  const customInputId = `${baseId}-sphere-custom`;

  const matchedPreset = useMemo(
    () => BELARUS_BUSINESS_SPHERES.find((s) => s.label === value),
    [value]
  );

  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isCustomMode, setIsCustomMode] = useState<boolean>(
    () => Boolean(value && !BELARUS_BUSINESS_SPHERES.some((s) => s.label === value))
  );

  const rootRef = useRef<HTMLDivElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const customInputRef = useRef<HTMLInputElement>(null);
  const triggerBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const t = window.setTimeout(() => {
      listboxRef.current?.scrollIntoView({ block: 'nearest' });
      searchInputRef.current?.focus({ preventScroll: true });
    }, 20);
    return () => window.clearTimeout(t);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDownOutside = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setSearchQuery('');
      }
    };
    document.addEventListener('pointerdown', handlePointerDownOutside);
    return () => document.removeEventListener('pointerdown', handlePointerDownOutside);
  }, [isOpen]);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = !q
      ? BELARUS_BUSINESS_SPHERES
      : BELARUS_BUSINESS_SPHERES.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            item.category.toLowerCase().includes(q) ||
            item.keywords.toLowerCase().includes(q)
        );

    const grouped = new Map<string, BelarusSphereOption[]>();
    for (const item of filtered) {
      const list = grouped.get(item.category) || [];
      list.push(item);
      grouped.set(item.category, list);
    }
    return Array.from(grouped.entries());
  }, [searchQuery]);

  const handleSelectOption = (opt: BelarusSphereOption) => {
    setIsCustomMode(false);
    onChange(opt.label, opt);
    setIsOpen(false);
    setSearchQuery('');
    triggerBtnRef.current?.focus({ preventScroll: true });
  };

  const handleSelectCustom = () => {
    setIsCustomMode(true);
    if (matchedPreset) {
      onChange('');
    }
    setIsOpen(false);
    setSearchQuery('');
    window.setTimeout(() => {
      customInputRef.current?.focus({ preventScroll: true });
    }, 30);
  };

  // Захватываем Esc при открытом выпадающем списке, чтобы не закрывать родительский <dialog>
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && isOpen) {
      e.preventDefault();
      e.stopPropagation();
      setIsOpen(false);
      setSearchQuery('');
      triggerBtnRef.current?.focus({ preventScroll: true });
    }
  };

  const isDark = variant === 'dark';

  const triggerText = isCustomMode
    ? 'Другое (своя сфера деятельности)'
    : matchedPreset
    ? matchedPreset.label
    : value || 'Выберите сферу бизнеса или найдите поиском…';

  return (
    <div ref={rootRef} onKeyDown={handleKeyDown} className="space-y-2 relative">
      <button
        ref={triggerBtnRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-[12px] border text-left text-[14px] flex items-center justify-between gap-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
          isDark
            ? invalid
              ? 'bg-black/60 border-rose-500 text-white focus-visible:outline-rose-400'
              : 'bg-black/60 border-white/15 hover:border-white/30 text-white focus-visible:outline-white'
            : invalid
            ? 'bg-[#FFF5F3] border-[#FE432A] text-black focus-visible:outline-[#FE432A]'
            : 'bg-[#F5F5F5] hover:bg-[#EFEFEF] border-black/[0.1] text-black focus-visible:outline-black'
        }`}
      >
        <span
          className={`truncate ${
            !value && !isCustomMode
              ? isDark
                ? 'text-zinc-500'
                : 'text-[#737373]'
              : 'font-medium'
          }`}
        >
          {triggerText}
        </span>
        <AltArrowDownIcon
          size={17}
          aria-hidden="true"
          className={`shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          } ${isDark ? 'text-zinc-400' : 'text-[#525252]'}`}
        />
      </button>

      {isOpen && (
        <div
          ref={listboxRef}
          id={listboxId}
          role="listbox"
          aria-label="Сферы бизнеса в Беларуси"
          className={`mt-1.5 rounded-[16px] border shadow-lg overflow-hidden ${
            isDark
              ? 'bg-zinc-950 border-white/15 text-white'
              : 'bg-white border-black/[0.12] text-black'
          }`}
        >
          {/* Строка живого поиска внутри списка */}
          <search
            className={`p-2.5 border-b ${
              isDark ? 'border-white/10 bg-black/50' : 'border-black/[0.08] bg-[#FAFAFA]'
            }`}
          >
            <div className="relative">
              <MagnifierIcon
                size={16}
                aria-hidden="true"
                className={`absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${
                  isDark ? 'text-zinc-400' : 'text-[#737373]'
                }`}
              />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (filteredGroups.length > 0 && filteredGroups[0][1].length > 0) {
                      handleSelectOption(filteredGroups[0][1][0]);
                    } else {
                      handleSelectCustom();
                    }
                  }
                }}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="search"
                aria-label="Поиск сферы бизнеса по названию"
                placeholder="Поиск: СТО, стоматология, маникюр, окна, цветы…"
                className={`w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-[10px] text-[13.5px] border focus:outline-none ${
                  isDark
                    ? 'bg-zinc-900 border-white/15 text-white placeholder-zinc-500 focus:border-white/40'
                    : 'bg-white border-black/[0.12] text-black placeholder-[#737373] focus:border-black'
                }`}
              />
            </div>
          </search>

          {/* Прокручиваемый компактный список категорий */}
          <div className="max-h-[180px] overflow-y-auto p-1.5 space-y-2 voxi-scroll">
            {filteredGroups.length === 0 ? (
              <div
                className={`px-3 py-3 text-[12.5px] text-center ${
                  isDark ? 'text-zinc-400' : 'text-[#525252]'
                }`}
              >
                По запросу «{searchQuery}» готовой категории нет — выберите ниже «Другое» и впишите свою сферу.
              </div>
            ) : (
              filteredGroups.map(([category, items]) => (
                <div key={category} className="space-y-0.5">
                  <div
                    className={`px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] font-semibold ${
                      isDark ? 'text-zinc-500' : 'text-[#737373]'
                    }`}
                  >
                    {category}
                  </div>
                  {items.map((item) => {
                    const isSelected = !isCustomMode && value === item.label;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => handleSelectOption(item)}
                        className={`w-full px-3 py-2 rounded-[10px] text-left text-[13px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isSelected
                            ? isDark
                              ? 'bg-white text-black font-semibold'
                              : 'bg-[#0A0A0A] text-white font-semibold'
                            : isDark
                            ? 'text-zinc-200 hover:bg-white/10'
                            : 'text-[#171717] hover:bg-[#F5F5F5]'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        {isSelected && (
                          <CheckCircleIcon
                            size={15}
                            aria-hidden="true"
                            className={isDark ? 'text-black shrink-0' : 'text-[#6BFF91] shrink-0'}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          {/* Всегда доступный пункт «Другое — указать свою сферу» */}
          <div
            className={`p-1.5 border-t ${
              isDark ? 'border-white/10 bg-black/60' : 'border-black/[0.08] bg-[#FAFAFA]'
            }`}
          >
            <button
              type="button"
              role="option"
              id={CUSTOM_SPHERE_ID}
              aria-selected={isCustomMode}
              onClick={handleSelectCustom}
              className={`w-full px-3 py-2.5 rounded-[10px] text-left text-[13px] font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                isCustomMode
                  ? isDark
                    ? 'bg-emerald-400 text-black'
                    : 'bg-[#D8E738] text-black'
                  : isDark
                  ? 'text-emerald-300 hover:bg-white/10'
                  : 'text-black hover:bg-[#EBEBEB]'
              }`}
            >
              <span>+ Другое — вписать свою сферу вручную</span>
              {isCustomMode && <CheckCircleIcon size={15} aria-hidden="true" className="shrink-0" />}
            </button>
          </div>
        </div>
      )}

      {/* Поле ручного ввода, если выбрано «Другое» */}
      {isCustomMode && (
        <div>
          <label
            htmlFor={customInputId}
            className={`block text-[12px] font-medium mb-1 ${
              isDark ? 'text-zinc-300' : 'text-[#404040]'
            }`}
          >
            Укажите вашу сферу деятельности:
          </label>
          <input
            ref={customInputRef}
            id={customInputId}
            name="customBusinessSphere"
            type="text"
            required
            maxLength={140}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Например: Прокат электровелосипедов, Ветеринарная аптека, Свадебный салон"
            className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-[12px] border text-[14px] focus:outline-none transition-colors ${
              isDark
                ? invalid
                  ? 'bg-black/60 border-rose-500 text-white'
                  : 'bg-black/60 border-white/20 focus:border-white text-white placeholder-zinc-500'
                : invalid
                ? 'bg-[#FFF5F3] border-[#FE432A] text-black'
                : 'bg-white border-black/20 focus:border-black text-black placeholder-[#737373]'
            }`}
          />
        </div>
      )}
    </div>
  );
};
