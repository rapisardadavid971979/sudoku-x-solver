import React from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Pause, Play, RotateCcw } from 'lucide-react';
import { SolveStep } from '../lib/sudokuX';

export type PlaySpeed = 'slow' | 'normal' | 'fast';

interface StepInspectorProps {
  steps: SolveStep[];
  currentStepIndex: number; // -1 means before step 0
  activeHint: SolveStep | null;
  isPlaying: boolean;
  speed: PlaySpeed;
  onStepPrev: () => void;
  onStepNext: () => void;
  onTogglePlay: () => void;
  onResetSteps: () => void;
  onJumpToStep: (index: number) => void;
  onSpeedChange: (speed: PlaySpeed) => void;
}

export const StepInspector: React.FC<StepInspectorProps> = ({
  steps,
  currentStepIndex,
  activeHint,
  isPlaying,
  speed,
  onStepPrev,
  onStepNext,
  onTogglePlay,
  onResetSteps,
  onJumpToStep,
  onSpeedChange,
}) => {
  const [logExpanded, setLogExpanded] = React.useState(false);
  const currentStep = currentStepIndex >= 0 ? steps[currentStepIndex] : activeHint;
  const hasTrace = steps.length > 0;
  const atEnd = hasTrace && currentStepIndex >= steps.length - 1;

  if (!hasTrace && !activeHint) {
    return null;
  }

  return (
    <div className="pt-5 border-t border-[#E2E6EC] animate-fade-slide">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-[#181C24]">
          {hasTrace ? 'Step-by-step walkthrough' : 'Latest hint'}
        </h2>
        {hasTrace && (
          <span className="text-xs font-mono tabular-nums text-[#5C6678]">
            {currentStepIndex + 1} / {steps.length}
          </span>
        )}
      </div>

      {/* Current deduction readout */}
      <div className="mt-3 min-h-[64px]">
        {currentStep ? (
          <div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#525C6D]">
              <span className="font-semibold text-[#1D4ED8]">
                {currentStep.strategy}
              </span>
              {currentStep.unitLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{currentStep.unitLabel}</span>
                </>
              )}
              {currentStep.placedValue !== null && currentStep.targetCell !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-[#181C24]">
                    ={currentStep.placedValue}
                  </span>
                </>
              )}
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-[#2C3442]">
              {currentStep.description}
            </p>
          </div>
        ) : (
          <p className="text-sm leading-relaxed text-[#5C6678]">
            Ready to walk through {steps.length} logical steps. Press Next or Play to advance.
          </p>
        )}
      </div>

      {/* Playback controls */}
      {hasTrace && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onResetSteps}
              disabled={currentStepIndex < 0 && !isPlaying}
              aria-label="Restart steps"
              className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-[#D6DCE5] bg-white text-[#3F4858] hover:bg-[#FAFBFD] hover:text-[#181C24] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onStepPrev}
              disabled={currentStepIndex < 0}
              aria-label="Previous step"
              className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-[#D6DCE5] bg-white text-[#3F4858] hover:bg-[#FAFBFD] hover:text-[#181C24] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              disabled={atEnd && !isPlaying}
              className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-md bg-[#181C24] text-white text-xs font-medium hover:bg-[#2B3140] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>{atEnd ? 'Done' : 'Play'}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onStepNext}
              disabled={atEnd}
              aria-label="Next step"
              className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-[#D6DCE5] bg-white text-[#3F4858] hover:bg-[#FAFBFD] hover:text-[#181C24] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div
            className="inline-flex items-center p-0.5 rounded-md bg-[#EAEEF4]"
            role="group"
            aria-label="Playback speed"
          >
            {(['slow', 'normal', 'fast'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onSpeedChange(s)}
                className={`px-2.5 py-1 rounded text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  speed === s
                    ? 'bg-white text-[#181C24] shadow-[0_1px_1px_rgba(0,0,0,0.06)]'
                    : 'text-[#5C6678] hover:text-[#181C24]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Expandable step history */}
      {hasTrace && (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setLogExpanded((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525C6D] hover:text-[#181C24] transition-colors cursor-pointer"
          >
            <span>{logExpanded ? 'Hide step list' : 'Show step list'}</span>
            {logExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          {logExpanded && (
            <div className="mt-2.5 max-h-52 overflow-y-auto border-t border-[#E2E6EC] divide-y divide-[#EEF1F5]">
              {steps.map((step, idx) => {
                const isActive = idx === currentStepIndex;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => onJumpToStep(idx)}
                    className={`w-full flex items-baseline gap-3 py-2 px-1.5 text-left text-xs transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#EEF2FF] text-[#181C24]'
                        : idx < currentStepIndex
                        ? 'text-[#3F4858] hover:bg-[#F3F5F8]'
                        : 'text-[#6B7485] hover:bg-[#F3F5F8]'
                    }`}
                  >
                    <span className="font-mono tabular-nums text-[11px] w-6 shrink-0 text-[#6B7485]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="flex-1 leading-snug">
                      <span className="font-medium text-[#1D4ED8]">{step.strategy}</span>
                      {' — '}
                      {step.description}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
