import React, { useEffect, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import {
  formatAsciiGrid,
  formatGridString,
  Grid,
  parsePuzzleString,
} from '../lib/sudokuX';

interface ImportExportModalProps {
  isOpen: boolean;
  currentGrid: Grid;
  onClose: () => void;
  onImport: (grid: Grid) => void;
}

export const ImportExportModal: React.FC<ImportExportModalProps> = ({
  isOpen,
  currentGrid,
  onClose,
  onImport,
}) => {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copiedMode, setCopiedMode] = useState<'line' | 'ascii' | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setCopiedMode(null);
    setText(formatGridString(currentGrid));
  }, [isOpen, currentGrid]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleLoad = () => {
    const parsed = parsePuzzleString(text);
    if (!parsed) {
      setError('Enter exactly 81 cells using digits 1–9 and "." or "0" for empty squares.');
      return;
    }
    onImport(parsed);
    onClose();
  };

  const handleCopy = async (mode: 'line' | 'ascii') => {
    const output = mode === 'line' ? formatGridString(currentGrid) : formatAsciiGrid(currentGrid);
    try {
      await navigator.clipboard.writeText(output);
      setCopiedMode(mode);
      setTimeout(() => setCopiedMode(null), 1800);
    } catch {
      setText(output);
    }
  };

  const cleanedLen = text.replace(/[^0-9._xX]/g, '').length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181C24]/35 p-4 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-export-title"
    >
      <div
        className="w-full max-w-lg rounded-lg bg-white border border-[#D6DCE5] p-6 shadow-xl animate-fade-slide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id="import-export-title" className="text-lg font-semibold text-[#181C24]">
            Import or export grid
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

        <p className="mt-2 text-sm text-[#525C6D] leading-relaxed">
          Paste an 81-character puzzle string or formatted grid using digits 1–9 and <code className="font-mono text-xs bg-[#F1F4F8] px-1 py-0.5 rounded">.</code> or <code className="font-mono text-xs bg-[#F1F4F8] px-1 py-0.5 rounded">0</code> for blanks.
        </p>

        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-[#5C6678] mb-1.5">
            <label htmlFor="puzzle-string-input" className="font-medium">
              Puzzle text
            </label>
            <span className="font-mono tabular-nums">
              {cleanedLen} / 81 cells
            </span>
          </div>
          <textarea
            id="puzzle-string-input"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError(null);
            }}
            rows={5}
            spellCheck={false}
            placeholder=".5.23....32..74...7...95.24..."
            className="w-full rounded-md border border-[#D6DCE5] bg-[#FAFBFD] px-3 py-2.5 text-xs font-mono leading-relaxed text-[#181C24] focus:outline-none focus:ring-2 focus:ring-[#1E40AF] focus:border-[#1E40AF] resize-none"
          />
          {error && (
            <p className="mt-2 text-xs text-[#B91C1C] font-medium" role="alert">
              {error}
            </p>
          )}
        </div>

        <div className="mt-5 pt-4 border-t border-[#E2E6EC] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy('line')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#D6DCE5] bg-white text-xs font-medium text-[#3F4858] hover:bg-[#FAFBFD] hover:text-[#181C24] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedMode === 'line' ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedMode === 'line' ? 'Copied' : 'Copy 81-char'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopy('ascii')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#D6DCE5] bg-white text-xs font-medium text-[#3F4858] hover:bg-[#FAFBFD] hover:text-[#181C24] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedMode === 'ascii' ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedMode === 'ascii' ? 'Copied' : 'Copy table'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleLoad}
            className="px-4 py-2 rounded-md bg-[#1E40AF] text-white text-xs font-medium hover:bg-[#1E3A8A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Load puzzle
          </button>
        </div>
      </div>
    </div>
  );
};
