import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, FileCode2, Terminal, X } from 'lucide-react';

interface DownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const BINARY_SHA256 = '9a54f5daea27fec98c75fa966120b9af57dda6e2d58f028399224c8103e1b185';
const QUICK_COMMANDS = `chmod +x ./sudoku-x-solver-linux-x86_64
./sudoku-x-solver-linux-x86_64 --preset medium
./sudoku-x-solver-linux-x86_64 --preset easy --steps
./sudoku-x-solver-linux-x86_64 --generate hard`;

export const DownloadModal: React.FC<DownloadModalProps> = ({ isOpen, onClose }) => {
  const [copiedKey, setCopiedKey] = useState<'cmd' | 'sha' | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const copyText = async (value: string, key: 'cmd' | 'sha') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181C24]/35 p-4 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="download-modal-title"
    >
      <div
        className="w-full max-w-xl rounded-lg bg-white border border-[#D6DCE5] p-6 shadow-xl animate-fade-slide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4">
          <h2 id="download-modal-title" className="text-lg font-semibold text-[#181C24]">
            x86_64 Linux executable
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

        <p className="mt-1.5 text-sm text-[#525C6D] leading-relaxed">
          Self-contained command-line solver compiled from C11 with zero external runtime dependencies.
        </p>

        {/* Unboxed technical metadata */}
        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5C6678] tabular-nums">
          <span>ELF 64-bit x86_64</span>
          <span aria-hidden="true">·</span>
          <span>Statically linked</span>
          <span aria-hidden="true">·</span>
          <span>687 KB</span>
          <span aria-hidden="true">·</span>
          <span>Stripped</span>
        </div>

        {/* Download actions */}
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <a
            href="/sudoku-x-solver-linux-x86_64"
            download="sudoku-x-solver-linux-x86_64"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#1E40AF] text-white text-sm font-medium hover:bg-[#1E3A8A] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            <span>Download binary</span>
          </a>
          <a
            href="/sudoku_x.c"
            download="sudoku_x.c"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-[#D6DCE5] bg-white text-[#181C24] text-sm font-medium hover:bg-[#FAFBFD] hover:border-[#94A3B8] transition-colors whitespace-nowrap shrink-0"
          >
            <FileCode2 className="w-4 h-4 text-[#525C6D]" />
            <span>Download C source</span>
          </a>
        </div>

        {/* Quick start commands */}
        <div className="mt-5 pt-4 border-t border-[#E2E6EC]">
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#181C24]">
              <Terminal className="w-3.5 h-3.5 text-[#525C6D]" />
              <span>Quick start</span>
            </div>
            <button
              type="button"
              onClick={() => copyText(QUICK_COMMANDS, 'cmd')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#525C6D] hover:text-[#181C24] transition-colors cursor-pointer"
            >
              {copiedKey === 'cmd' ? (
                <>
                  <Check className="w-3 h-3 text-[#15803D]" />
                  <span className="text-[#15803D]">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy commands</span>
                </>
              )}
            </button>
          </div>
          <pre className="rounded-md bg-[#F6F7F9] border border-[#E2E6EC] p-3 text-xs font-mono text-[#181C24] leading-relaxed overflow-x-auto">
            {QUICK_COMMANDS}
          </pre>
        </div>

        {/* Checksum */}
        <div className="mt-4 pt-3 border-t border-[#E2E6EC] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="min-w-0 flex items-center gap-2">
            <span className="font-medium text-[#525C6D] shrink-0">SHA-256</span>
            <code className="font-mono text-[11px] text-[#3F4858] truncate">
              {BINARY_SHA256}
            </code>
          </div>
          <button
            type="button"
            onClick={() => copyText(BINARY_SHA256, 'sha')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#525C6D] hover:text-[#181C24] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedKey === 'sha' ? (
              <>
                <Check className="w-3 h-3 text-[#15803D]" />
                <span className="text-[#15803D]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
