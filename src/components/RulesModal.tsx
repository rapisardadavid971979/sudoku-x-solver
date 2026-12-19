import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface RulesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ isOpen, onClose }) => {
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
      aria-labelledby="rules-title"
    >
      <div
        className="w-full max-w-md rounded-lg bg-white border border-[#D6DCE5] p-6 shadow-xl animate-fade-slide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id="rules-title" className="text-lg font-semibold text-[#181C24]">
            Sudoku X rules &amp; shortcuts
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

        <div className="mt-4 space-y-4 text-sm text-[#3F4858] leading-relaxed">
          <p>
            Sudoku X adds two diagonal constraints to standard 9×9 Sudoku. Every digit from 1 to 9 must appear exactly once in:
          </p>
          <ul className="space-y-1.5 list-disc pl-5 text-[#2C3442]">
            <li>Each of the 9 horizontal rows</li>
            <li>Each of the 9 vertical columns</li>
            <li>Each of the 9 outlined 3×3 boxes</li>
            <li>Both main diagonals spanning corner to corner</li>
          </ul>
          <p className="text-xs text-[#5C6678]">
            The center cell (R5C5) belongs to both diagonals simultaneously, making it the most constrained square on the board.
          </p>

          <div className="pt-4 border-t border-[#E2E6EC]">
            <h3 className="text-xs font-semibold text-[#181C24] mb-2">
              Keyboard shortcuts
            </h3>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
              <dt className="font-mono text-[#181C24]">1 – 9</dt>
              <dd className="text-[#5C6678]">Enter clue or toggle candidate note</dd>
              <dt className="font-mono text-[#181C24]">Arrows</dt>
              <dd className="text-[#5C6678]">Move selected cell</dd>
              <dt className="font-mono text-[#181C24]">Backspace</dt>
              <dd className="text-[#5C6678]">Clear selected cell</dd>
              <dt className="font-mono text-[#181C24]">Ctrl/Cmd + Z</dt>
              <dd className="text-[#5C6678]">Undo last edit</dd>
              <dt className="font-mono text-[#181C24]">N</dt>
              <dd className="text-[#5C6678]">Switch between clues and notes</dd>
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
};
