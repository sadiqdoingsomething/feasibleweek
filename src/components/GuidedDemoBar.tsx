import { CheckCircle2, Play, RotateCcw } from 'lucide-react';
import { CopyBundle } from '../i18n/translations';

interface GuidedDemoBarProps {
  activeStep: number;
  completedSteps: number[];
  canApplyBestFix: boolean;
  onStep1ResetCrunch: () => void;
  onStep2ApplyBestFix: () => void;
  onStep3GreedyDemo: () => void;
  onStep4JumpToProof: () => void;
  copy: CopyBundle['guidedDemo'];
}

export function GuidedDemoBar({
  activeStep,
  completedSteps,
  canApplyBestFix,
  onStep1ResetCrunch,
  onStep2ApplyBestFix,
  onStep3GreedyDemo,
  onStep4JumpToProof,
  copy,
}: GuidedDemoBarProps) {
  const steps = [
    {
      num: 1,
      title: copy.step1Title,
      actionLabel: copy.step1Action,
      onClick: onStep1ResetCrunch,
      disabled: false,
    },
    {
      num: 2,
      title: copy.step2Title,
      actionLabel: copy.step2Action,
      onClick: onStep2ApplyBestFix,
      disabled: !canApplyBestFix,
    },
    {
      num: 3,
      title: copy.step3Title,
      actionLabel: copy.step3Action,
      onClick: onStep3GreedyDemo,
      disabled: false,
    },
    {
      num: 4,
      title: copy.step4Title,
      actionLabel: copy.step4Action,
      onClick: onStep4JumpToProof,
      disabled: false,
    },
  ];

  return (
    <section
      aria-labelledby="guided-demo-heading"
      className="no-print rounded-2xl border border-[#0B3B3C]/14 dark:border-teal-200/16 bg-[#FFFDF9]/90 dark:bg-[#0B2527]/90 backdrop-blur-md px-4 py-3.5 sm:px-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 mb-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2
            id="guided-demo-heading"
            className="text-xs sm:text-sm font-semibold text-[#0B3B3C] dark:text-[#EEF6F4] inline-flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5 text-[#0F4C4D] dark:text-teal-300" aria-hidden="true" />
            <span>{copy.title}</span>
          </h2>
          <span className="text-xs text-[#456968] dark:text-[#9EC0BA]">{copy.subtitle}</span>
        </div>

        <button
          type="button"
          onClick={onStep1ResetCrunch}
          className="min-h-[44px] min-w-[44px] justify-center inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-[#375858] dark:text-[#A9C9C4] hover:text-[#0B3B3C] dark:hover:text-white hover:bg-[#0B3B3C]/6 dark:hover:bg-teal-200/10 transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{copy.restartLabel}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 min-[560px]:grid-cols-2 min-[1100px]:grid-cols-4 gap-2.5">
        {steps.map((step) => {
          const done = completedSteps.includes(step.num);
          const isCurrent = activeStep === step.num;
          return (
            <button
              key={step.num}
              type="button"
              onClick={step.onClick}
              disabled={step.disabled}
              className={`min-h-[44px] rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-between gap-2 ${
                isCurrent
                  ? 'border-[#0F4C4D] bg-[#0F4C4D]/10 dark:border-teal-300 dark:bg-teal-300/14'
                  : 'border-[#0B3B3C]/14 dark:border-teal-200/14 bg-[#FAF6EE]/80 dark:bg-[#061A1B]/70 hover:bg-[#0B3B3C]/6 dark:hover:bg-teal-200/10'
              }`}
            >
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-[#375858] dark:text-[#A9C9C4] truncate">
                  {step.title}
                </div>
                <div className="text-xs font-semibold text-[#0B3B3C] dark:text-white truncate">
                  {step.actionLabel}
                </div>
              </div>
              {done && (
                <CheckCircle2
                  className="w-4 h-4 shrink-0 text-[#0F4C4D] dark:text-teal-300"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
