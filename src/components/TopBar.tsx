import { Check, Monitor, Moon, Sun, Undo2 } from 'lucide-react';
import { CopyBundle } from '../i18n/translations';
import { Language, ThemePref } from '../types/planner';

interface TopBarProps {
  lang: Language;
  onToggleLang: () => void;
  themePref: ThemePref;
  onChangeTheme: (pref: ThemePref) => void;
  onCheckWeek: () => void;
  justChecked: boolean;
  canUndo: boolean;
  onUndo: () => void;
  copy: CopyBundle['nav'];
}

export function TopBar({
  lang,
  onToggleLang,
  themePref,
  onChangeTheme,
  onCheckWeek,
  justChecked,
  canUndo,
  onUndo,
  copy,
}: TopBarProps) {
  const nextTheme: ThemePref =
    themePref === 'system' ? 'light' : themePref === 'light' ? 'dark' : 'system';
  const themeLabel =
    themePref === 'system'
      ? copy.themeSystem
      : themePref === 'light'
        ? copy.themeLight
        : copy.themeDark;

  return (
    <header className="sticky top-0 z-40 glass-topbar no-print">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:gap-6">
        <a
          href="#verdict"
          className="font-serif text-xl font-semibold tracking-tight text-[#0B3B3C] dark:text-[#E7F2EF] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C4D] dark:focus-visible:ring-teal-300 rounded-md px-1 py-1"
        >
          FeasibleWeek
        </a>

        <nav
          aria-label="Primary sections"
          className="hidden lg:flex items-center gap-4 xl:gap-5 text-sm font-medium text-[#375858] dark:text-[#A9C9C4]"
        >
          <a
            href="#verdict"
            className="hover:text-[#0B3B3C] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C4D] rounded px-1 py-1"
          >
            {copy.verdict}
          </a>
          <a
            href="#fixes"
            className="hover:text-[#0B3B3C] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C4D] rounded px-1 py-1"
          >
            {copy.fixes}
          </a>
          <a
            href="#schedule"
            className="hover:text-[#0B3B3C] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C4D] rounded px-1 py-1"
          >
            {copy.schedule}
          </a>
          <a
            href="#tasks"
            className="hover:text-[#0B3B3C] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C4D] rounded px-1 py-1"
          >
            {copy.tasks}
          </a>
          <a
            href="#notice"
            className="hover:text-[#0B3B3C] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C4D] rounded px-1 py-1"
          >
            {copy.notice}
          </a>
          <a
            href="#methodology"
            className="hidden xl:inline-block hover:text-[#0B3B3C] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C4D] rounded px-1 py-1"
          >
            {copy.proof}
          </a>
          <a
            href="#printable-receipt"
            className="hidden xl:inline-block hover:text-[#0B3B3C] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C4D] rounded px-1 py-1"
          >
            {copy.receipt}
          </a>
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {canUndo && (
            <button
              type="button"
              onClick={onUndo}
              className="min-h-[44px] px-2.5 sm:px-3 rounded-lg text-xs sm:text-sm font-medium text-[#0B3B3C] dark:text-teal-200 hover:bg-[#0B3B3C]/8 dark:hover:bg-teal-200/10 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{copy.undoFix}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleLang}
            aria-pressed={lang === 'bn'}
            aria-label={lang === 'en' ? 'Switch language to Bangla' : 'Switch language to English'}
            className="min-h-[44px] min-w-[44px] px-2.5 sm:px-3 rounded-lg text-sm font-medium text-[#0B3B3C] dark:text-[#D5ECE7] hover:bg-[#0B3B3C]/8 dark:hover:bg-teal-200/10 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C4D] dark:focus-visible:ring-teal-300 cursor-pointer"
          >
            {lang === 'en' ? 'বাংলা' : 'EN'}
          </button>

          <div
            role="group"
            aria-label="Theme"
            className="hidden sm:flex items-center rounded-lg border border-[#0B3B3C]/14 dark:border-teal-200/18 bg-[#FAF6EE]/60 dark:bg-[#041617]/60 p-0.5"
          >
            {(['system', 'light', 'dark'] as ThemePref[]).map((pref) => {
              const active = themePref === pref;
              const Icon = pref === 'system' ? Monitor : pref === 'light' ? Sun : Moon;
              const label =
                pref === 'system' ? copy.themeSystem : pref === 'light' ? copy.themeLight : copy.themeDark;
              return (
                <button
                  key={pref}
                  type="button"
                  onClick={() => onChangeTheme(pref)}
                  aria-pressed={active}
                  title={label}
                  aria-label={label}
                  className={`min-h-[40px] min-w-[40px] px-2 flex items-center justify-center gap-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0B3B3C] text-[#FAF6EE] dark:bg-teal-300 dark:text-[#041718]'
                      : 'text-[#375858] dark:text-[#A9C9C4] hover:text-[#0B3B3C] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden xl:inline">{label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onChangeTheme(nextTheme)}
            aria-label={`Theme: ${themeLabel}`}
            className="sm:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#0B3B3C] dark:text-[#D5ECE7] hover:bg-[#0B3B3C]/8 dark:hover:bg-teal-200/10 transition-colors shrink-0 cursor-pointer"
          >
            {themePref === 'dark' ? (
              <Moon className="w-[18px] h-[18px]" aria-hidden="true" />
            ) : themePref === 'light' ? (
              <Sun className="w-[18px] h-[18px]" aria-hidden="true" />
            ) : (
              <Monitor className="w-[18px] h-[18px]" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onCheckWeek}
            className="min-h-[44px] px-3.5 sm:px-4 py-2 rounded-lg text-sm font-semibold bg-[#0B3B3C] text-[#FAF6EE] hover:bg-[#0F4C4D] dark:bg-teal-300 dark:text-[#041718] dark:hover:bg-teal-200 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0B3B3C] dark:focus-visible:ring-teal-300 cursor-pointer"
          >
            {justChecked ? (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>{copy.checkedFlash}</span>
              </>
            ) : (
              <span>{copy.checkWeek}</span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
