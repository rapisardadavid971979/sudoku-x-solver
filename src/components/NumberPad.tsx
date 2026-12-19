import React from 'react';
import { Delete } from 'lucide-react';

interface NumberPadProps {
  digitCounts: number[]; // index 1..9
  mode: 'clues' | 'notes';
  selectedValue: number;
  disabled?: boolean;
  onInputDigit: (digit: number) => void;
  onErase: () => void;
}

export const NumberPad: React.FC<NumberPadProps> = ({
  digitCounts,
  mode,
  selectedValue,
  disabled = false,
  onInputDigit,
  onErase,
}) => {
  return (
    <div className="grid grid-cols-5 gap-2" role="group" aria-label="Number pad">
      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => {
        const placed = digitCounts[digit] ?? 0;
        const remaining = Math.max(0, 9 - placed);
        const isComplete = placed >= 9 && mode === 'clues';
        const isActive = selectedValue === digit && mode === 'clues';

        return (
          <button
            key={digit}
            type="button"
            disabled={disabled}
            onClick={() => onInputDigit(digit)}
            aria-label={
              mode === 'notes'
                ? `Toggle candidate ${digit}`
                : `Enter ${digit}, ${remaining} remaining`
            }
            className={`group flex flex-col items-center justify-center min-h-[52px] rounded-md border transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] focus-visible:ring-offset-1 ${
              isActive
                ? 'bg-[#1E40AF] border-[#1E40AF] text-white'
                : isComplete
                ? 'bg-[#F0F2F5] border-[#E2E6EC] text-[#7D8798] hover:bg-white hover:text-[#181C24]'
                : 'bg-white border-[#D6DCE5] text-[#181C24] hover:border-[#94A3B8] hover:bg-[#FAFBFD] active:scale-[0.97]'
            } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            <span className="text-lg font-semibold leading-none tabular-nums">
              {digit}
            </span>
            <span
              className={`mt-1 text-[10px] font-mono leading-none tabular-nums ${
                isActive
                  ? 'text-[#DBEAFE]'
                  : placed > 9
                  ? 'text-[#B91C1C] font-semibold'
                  : 'text-[#6B7485]'
              }`}
            >
              {mode === 'notes' ? 'note' : placed > 9 ? `+${placed - 9}` : `${remaining}`}
            </span>
          </button>
        );
      })}

      <button
        type="button"
        disabled={disabled}
        onClick={onErase}
        aria-label="Erase cell"
        className={`flex flex-col items-center justify-center min-h-[52px] rounded-md border border-[#D6DCE5] bg-white text-[#475166] transition-all duration-150 hover:border-[#94A3B8] hover:bg-[#FAFBFD] hover:text-[#181C24] active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E40AF] focus-visible:ring-offset-1 ${
          disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
        }`}
      >
        <Delete className="w-4 h-4" />
        <span className="mt-1 text-[10px] leading-none font-medium">Erase</span>
      </button>
    </div>
  );
};
