import React from 'react';
import {
  boxOf,
  CandidateMasks,
  colOf,
  ConflictInfo,
  Grid,
  isOnAntiDiag,
  isOnMainDiag,
  rowOf,
  SolveStep,
} from '../lib/sudokuX';

interface BoardProps {
  grid: Grid;
  givenMask: boolean[];
  candidateMasks: CandidateMasks;
  manualNotes: number[]; // bitmask per cell when user edits candidates manually
  useManualNotes: boolean;
  showCandidates: boolean;
  showDiagonals: boolean;
  selectedCell: number | null;
  conflicts: ConflictInfo;
  activeStep: SolveStep | null;
  animatedCells: Set<number>;
  onSelectCell: (cell: number) => void;
}

export const Board: React.FC<BoardProps> = ({
  grid,
  givenMask,
  candidateMasks,
  manualNotes,
  useManualNotes,
  showCandidates,
  showDiagonals,
  selectedCell,
  conflicts,
  activeStep,
  animatedCells,
  onSelectCell,
}) => {
  const selectedVal = selectedCell !== null ? grid[selectedCell] : 0;
  const selRow = selectedCell !== null ? rowOf(selectedCell) : -1;
  const selCol = selectedCell !== null ? colOf(selectedCell) : -1;
  const selBox = selectedCell !== null ? boxOf(selectedCell) : -1;
  const selOnMain = selectedCell !== null ? isOnMainDiag(selectedCell) : false;
  const selOnAnti = selectedCell !== null ? isOnAntiDiag(selectedCell) : false;

  const stepHighlightSet = React.useMemo(
    () => new Set(activeStep?.highlightCells ?? []),
    [activeStep]
  );

  const elimMap = React.useMemo(() => {
    const map = new Map<number, Set<number>>();
    if (activeStep?.eliminations) {
      for (const e of activeStep.eliminations) {
        map.set(e.cell, new Set(e.digits));
      }
    }
    return map;
  }, [activeStep]);

  const coords = [1, 2, 3, 4, 5, 6, 7, 8, 9];

  return (
    <div className="w-full max-w-[548px] select-none">
      {/* Top column indices */}
      <div className="grid grid-cols-9 pl-6 pb-1.5 text-[11px] font-mono tabular-nums text-[#6B7485]">
        {coords.map((n) => (
          <div key={`col-${n}`} className="text-center">
            {n}
          </div>
        ))}
      </div>

      <div className="flex items-stretch">
        {/* Left row indices */}
        <div className="grid grid-rows-9 w-6 pr-1.5 text-[11px] font-mono tabular-nums text-[#6B7485] shrink-0">
          {coords.map((n) => (
            <div key={`row-${n}`} className="flex items-center justify-end">
              {n}
            </div>
          ))}
        </div>

        {/* Main 9x9 Grid */}
        <div
          role="grid"
          aria-label="Sudoku X 9 by 9 grid"
          className="relative w-full aspect-square bg-white border-2 border-[#181C24] overflow-hidden shadow-[0_1px_2px_rgba(24,28,36,0.04)]"
        >
          {/* Cells */}
          <div className="relative z-10 grid grid-cols-9 grid-rows-9 w-full h-full">
            {Array.from({ length: 81 }, (_, cell) => {
              const r = rowOf(cell);
              const c = colOf(cell);
              const b = boxOf(cell);
              const val = grid[cell];
              const isGiven = givenMask[cell];
              const onMain = isOnMainDiag(cell);
              const onAnti = isOnAntiDiag(cell);
              const isDiag = onMain || onAnti;
              const isCenter = onMain && onAnti;

              const isSelected = selectedCell === cell;
              const isConflict = conflicts.cells.has(cell);
              const isStepTarget = activeStep?.targetCell === cell;
              const isStepHighlight = stepHighlightSet.has(cell);
              const isPeer =
                selectedCell !== null &&
                !isSelected &&
                (r === selRow ||
                  c === selCol ||
                  b === selBox ||
                  (selOnMain && onMain) ||
                  (selOnAnti && onAnti));
              const isSameDigit =
                selectedVal !== 0 && val === selectedVal && !isSelected;

              // Determine background color carefully (no mud, high legibility)
              let bgClass = 'bg-transparent';
              if (isConflict) {
                bgClass = 'bg-[#FEF2F2]';
              } else if (isSelected) {
                bgClass = 'bg-[#DCE8FD]';
              } else if (isStepTarget) {
                bgClass = 'bg-[#DBEAFE]';
              } else if (isSameDigit) {
                bgClass = 'bg-[#E2EBFC]';
              } else if (isStepHighlight) {
                bgClass = 'bg-[#EFF6FF]';
              } else if (isPeer) {
                bgClass = isDiag && showDiagonals ? 'bg-[#E7EEF9]' : 'bg-[#F0F4FA]';
              } else if (showDiagonals && isCenter) {
                bgClass = 'bg-[#E3E9F4]';
              } else if (showDiagonals && isDiag) {
                bgClass = 'bg-[#EEF2F8]';
              } else {
                bgClass = 'bg-white';
              }

              // Borders: crisp 3x3 box dividers, delicate inner cell lines
              const borderClasses = [
                c === 8
                  ? ''
                  : c === 2 || c === 5
                  ? 'border-r-2 border-r-[#181C24]'
                  : 'border-r border-r-[#D6DCE5]',
                r === 8
                  ? ''
                  : r === 2 || r === 5
                  ? 'border-b-2 border-b-[#181C24]'
                  : 'border-b border-b-[#D6DCE5]',
              ].join(' ');

              const textColor = isConflict
                ? 'text-[#B91C1C]'
                : isGiven
                ? 'text-[#181C24]'
                : isStepTarget
                ? 'text-[#1E3A8A]'
                : 'text-[#1D4ED8]';

              const elimDigits = elimMap.get(cell);
              const displayMask = useManualNotes
                ? manualNotes[cell] | (elimDigits ? Array.from(elimDigits).reduce((m, d) => m | (1 << (d - 1)), 0) : 0)
                : candidateMasks[cell] | (elimDigits ? Array.from(elimDigits).reduce((m, d) => m | (1 << (d - 1)), 0) : 0);

              const shouldAnimate = animatedCells.has(cell) && val !== 0;

              const diagDesc = isCenter
                ? ', both diagonals'
                : onMain
                ? ', main diagonal'
                : onAnti
                ? ', anti-diagonal'
                : '';

              return (
                <button
                  key={cell}
                  type="button"
                  role="gridcell"
                  aria-selected={isSelected}
                  aria-label={`Row ${r + 1}, Column ${c + 1}${diagDesc}, ${
                    val === 0 ? 'empty' : `${val}${isGiven ? ' given' : ' solved'}`
                  }${isConflict ? ', conflict' : ''}`}
                  onClick={() => onSelectCell(cell)}
                  className={`relative flex items-center justify-center w-full h-full focus:outline-none focus-visible:z-30 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1E40AF] transition-colors duration-100 ${bgClass} ${borderClasses} ${
                    isSelected
                      ? 'z-20 ring-2 ring-inset ring-[#1E40AF]'
                      : isStepTarget
                      ? 'z-20 ring-2 ring-inset ring-[#2563EB]'
                      : isConflict
                      ? 'z-10'
                      : ''
                  }`}
                >
                  {/* Diagonal X line segment rendered behind digit & notes */}
                  {showDiagonals && (onMain || onAnti) && (
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 100 100"
                      className="pointer-events-none absolute inset-0 z-0 w-full h-full"
                      preserveAspectRatio="none"
                    >
                      {onMain && (
                        <line
                          x1="0"
                          y1="0"
                          x2="100"
                          y2="100"
                          stroke="#1E40AF"
                          strokeOpacity="0.16"
                          strokeWidth="1.75"
                          strokeDasharray="6 6"
                        />
                      )}
                      {onAnti && (
                        <line
                          x1="100"
                          y1="0"
                          x2="0"
                          y2="100"
                          stroke="#1E40AF"
                          strokeOpacity="0.16"
                          strokeWidth="1.75"
                          strokeDasharray="6 6"
                        />
                      )}
                    </svg>
                  )}

                  {/* Non-hue-only conflict marker */}
                  {isConflict && (
                    <span
                      aria-hidden="true"
                      className="absolute top-[2px] right-[3px] z-10 text-[10px] font-bold leading-none text-[#B91C1C]"
                    >
                      !
                    </span>
                  )}

                  {val !== 0 ? (
                    <span
                      className={`relative z-10 tabular-nums leading-none ${textColor} ${
                        isGiven ? 'font-bold' : 'font-semibold'
                      } text-[clamp(1.25rem,3.6vw,1.9rem)] ${
                        shouldAnimate ? 'animate-cell-pop' : ''
                      }`}
                    >
                      {val}
                    </span>
                  ) : showCandidates || (elimDigits && elimDigits.size > 0) ? (
                    <span className="relative z-10 grid grid-cols-3 grid-rows-3 w-full h-full p-[3px] items-center justify-items-center pointer-events-none">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => {
                        const bit = 1 << (d - 1);
                        const hasCand = (displayMask & bit) !== 0;
                        const isEliminated = elimDigits?.has(d) ?? false;
                        const isHighlighted = selectedVal === d && hasCand;
                        if (!hasCand) {
                          return <span key={d} />;
                        }
                        return (
                          <span
                            key={d}
                            className={`text-[clamp(0.5rem,1.2vw,0.68rem)] leading-none tabular-nums ${
                              isEliminated
                                ? 'text-[#B91C1C] font-bold line-through decoration-[#B91C1C] decoration-2'
                                : isHighlighted
                                ? 'text-[#1D4ED8] font-bold'
                                : 'text-[#5C6678] font-medium'
                            }`}
                          >
                            {d}
                          </span>
                        );
                      })}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
