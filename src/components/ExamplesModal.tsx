import React, { useEffect } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { PRESET_PUZZLES, PresetPuzzle } from '../lib/presets';
import { DifficultyLevel } from '../lib/sudokuX';

interface ExamplesModalProps {
  isOpen: boolean;
  isGenerating: boolean;
  onClose: () => void;
  onSelectPreset: (preset: PresetPuzzle) => void;
  onGenerate: (difficulty: DifficultyLevel) => void;
}

export const ExamplesModal: React.FC<ExamplesModalProps> = ({
  isOpen,
  isGenerating,
  onClose,
  onSelectPreset,
  onGenerate,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181C24]/35 p-4 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="examples-title"
    >
      <div
        className="w-full max-w-xl rounded-lg bg-white border border-[#D6DCE5] p-6 shadow-xl animate-fade-slide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id="examples-title" className="text-lg font-semibold text-[#181C24]">
            Example puzzles
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-md text-[#5C6678] hover:text-[#181C24] hover:bg-[#F1F4F8] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-1.5 text-sm text-[#525C6D]">
          Every preset is verified to have a single unique Sudoku X solution.
        </p>

        <div className="mt-4 divide-y divide-[#E2E6EC] border-t border-b border-[#E2E6EC]">
          {PRESET_PUZZLES.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                onSelectPreset(preset);
                onClose();
              }}
              className="w-full py-3.5 px-2 flex items-start justify-between gap-4 text-left hover:bg-[#F6F8FB] transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-[#525C6D]">
                  <span className="font-semibold text-[#1D4ED8]">
                    {preset.difficultyLabel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{preset.clues} clues</span>
                </div>
                <div className="mt-0.5 text-sm font-semibold text-[#181C24]">
                  {preset.name}
                </div>
                <p className="mt-0.5 text-xs text-[#5C6678] leading-relaxed">
                  {preset.summary}
                </p>
              </div>
              <span className="text-xs font-medium text-[#1E40AF] self-center whitespace-nowrap shrink-0">
                Load
              </span>
            </button>
          ))}
        </div>

        <div className="mt-5">
          <div className="text-xs font-medium text-[#525C6D] mb-2.5">
            Or generate a fresh unique Sudoku X puzzle
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(['easy', 'medium', 'hard', 'expert'] as const).map((level) => (
              <button
                key={level}
                type="button"
                disabled={isGenerating}
                onClick={() => {
                  onGenerate(level);
                  onClose();
                }}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-[#D6DCE5] bg-white text-xs font-medium text-[#181C24] capitalize hover:bg-[#F6F8FB] hover:border-[#94A3B8] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 text-[#5C6678] ${isGenerating ? 'animate-spin' : ''}`} />
                <span>{level}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
