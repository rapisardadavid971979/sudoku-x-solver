import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Lightbulb,
  Redo2,
  RotateCcw,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Board } from './components/Board';
import { DownloadModal } from './components/DownloadModal';
import { ExamplesModal } from './components/ExamplesModal';
import { ImportExportModal } from './components/ImportExportModal';
import { NumberPad } from './components/NumberPad';
import { RulesModal } from './components/RulesModal';
import { PlaySpeed, StepInspector } from './components/StepInspector';
import { PRESET_PUZZLES, PresetPuzzle } from './lib/presets';
import {
  playConflictTone,
  playEraseTick,
  playInputTick,
  playSolveChime,
  playStepTick,
} from './lib/sound';
import {
  computeStepTrace,
  countClues,
  countDigits,
  createCandidateMasks,
  DifficultyLevel,
  emptyGrid,
  findConflicts,
  findNextHint,
  generateSudokuX,
  Grid,
  parsePuzzleString,
  solvePuzzle,
  SolveStep,
} from './lib/sudokuX';

const DEFAULT_PRESET = PRESET_PUZZLES[1]; // Diagonal Axis (Medium, 29 clues, pure logic)

const SPEED_MS: Record<PlaySpeed, number> = {
  slow: 950,
  normal: 420,
  fast: 140,
};

function makeGivenMask(grid: Grid): boolean[] {
  return grid.map((v) => v >= 1 && v <= 9);
}

export default function App() {
  const initialGrid = useMemo(
    () => parsePuzzleString(DEFAULT_PRESET.gridString) ?? emptyGrid(),
    []
  );

  // Board state: `baseGrid` holds the editable clues, `displayGrid` holds clues + solved/stepped digits
  const [grid, setGrid] = useState<Grid>(initialGrid);
  const [givenMask, setGivenMask] = useState<boolean[]>(() => makeGivenMask(initialGrid));
  const [manualNotes, setManualNotes] = useState<number[]>(() => new Array<number>(81).fill(0));
  const [useManualNotes, setUseManualNotes] = useState(false);

  // Selection & UI preferences
  const [selectedCell, setSelectedCell] = useState<number | null>(40); // Center R5C5
  const [inputMode, setInputMode] = useState<'clues' | 'notes'>('clues');
  const [showCandidates, setShowCandidates] = useState(true);
  const [showDiagonals, setShowDiagonals] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Undo / redo history for manual edits
  const [history, setHistory] = useState<Array<{ grid: Grid; givenMask: boolean[] }>>([]);
  const [redoStack, setRedoStack] = useState<Array<{ grid: Grid; givenMask: boolean[] }>>([]);

  // Solver & walkthrough state
  const [solveStatus, setSolveStatus] = useState<string | null>(null);
  const [solveMeta, setSolveMeta] = useState<string | null>(null);
  const [solutions, setSolutions] = useState<Grid[]>([]);
  const [solutionIndex, setSolutionIndex] = useState(0);
  const [isErrorStatus, setIsErrorStatus] = useState(false);

  const [steps, setSteps] = useState<SolveStep[]>([]);
  const [currentStepIndex, setCurrentStepIndex] = useState(-1);
  const [stepOriginGrid, setStepOriginGrid] = useState<Grid | null>(null);
  const [activeHint, setActiveHint] = useState<SolveStep | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<PlaySpeed>('normal');
  const [animatedCells, setAnimatedCells] = useState<Set<number>>(new Set());

  // Modals & generation
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [activePuzzleName, setActivePuzzleName] = useState<string>(DEFAULT_PRESET.name);

  const playTimerRef = useRef<number | null>(null);
  const animTimerRef = useRef<number | null>(null);

  const conflicts = useMemo(() => findConflicts(grid), [grid]);
  const digitCounts = useMemo(() => countDigits(grid), [grid]);
  const filledCount = useMemo(() => countClues(grid), [grid]);
  const clueCount = useMemo(
    () => givenMask.reduce((acc, g, i) => acc + (g && grid[i] !== 0 ? 1 : 0), 0),
    [givenMask, grid]
  );

  // Use step candidate masks when stepping so eliminations render cleanly
  const activeStep =
    currentStepIndex >= 0 && currentStepIndex < steps.length
      ? steps[currentStepIndex]
      : activeHint;

  const autoCandidateMasks = useMemo(() => {
    if (currentStepIndex >= 0 && steps[currentStepIndex]) {
      return steps[currentStepIndex].candidatesAfter;
    }
    return createCandidateMasks(grid);
  }, [grid, currentStepIndex, steps]);

  const pulseCells = useCallback((cells: number[]) => {
    setAnimatedCells(new Set(cells));
    if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    animTimerRef.current = window.setTimeout(() => {
      setAnimatedCells(new Set());
    }, 260);
  }, []);

  const clearSolverOutput = useCallback(() => {
    if (playTimerRef.current) {
      window.clearInterval(playTimerRef.current);
      playTimerRef.current = null;
    }
    setIsPlaying(false);
    setSteps([]);
    setCurrentStepIndex(-1);
    setStepOriginGrid(null);
    setActiveHint(null);
    setSolutions([]);
    setSolutionIndex(0);
    setSolveStatus(null);
    setSolveMeta(null);
    setIsErrorStatus(false);
  }, []);

  const pushHistory = useCallback(() => {
    setHistory((prev) => [...prev.slice(-60), { grid: grid.slice(), givenMask: givenMask.slice() }]);
    setRedoStack([]);
  }, [grid, givenMask]);

  const loadNewBoard = useCallback(
    (nextGrid: Grid, label: string) => {
      clearSolverOutput();
      setHistory([]);
      setRedoStack([]);
      setGrid(nextGrid.slice());
      setGivenMask(makeGivenMask(nextGrid));
      setManualNotes(new Array<number>(81).fill(0));
      setUseManualNotes(false);
      setActivePuzzleName(label);
      setSelectedCell(40);
      setSolveStatus(null);
      setSolveMeta(null);
    },
    [clearSolverOutput]
  );

  const handleInputDigit = useCallback(
    (digit: number) => {
      if (selectedCell === null) return;

      if (inputMode === 'notes') {
        if (grid[selectedCell] !== 0) return;
        setUseManualNotes(true);
        setShowCandidates(true);
        setManualNotes((prev) => {
          const next = prev.slice();
          next[selectedCell] ^= 1 << (digit - 1);
          return next;
        });
        if (soundEnabled) playInputTick();
        return;
      }

      // If user edits while in walkthrough/solved mode, unlock back to editing smoothly
      const wasStepping = steps.length > 0 || solutions.length > 0;
      if (wasStepping) {
        clearSolverOutput();
      }

      pushHistory();
      const nextGrid = grid.slice();
      const nextVal = nextGrid[selectedCell] === digit ? 0 : digit;
      nextGrid[selectedCell] = nextVal;

      const nextGiven = givenMask.slice();
      nextGiven[selectedCell] = nextVal !== 0;

      // Also clear manual note on that cell when filled
      if (nextVal !== 0) {
        setManualNotes((prev) => {
          const copy = prev.slice();
          copy[selectedCell] = 0;
          return copy;
        });
      }

      setGrid(nextGrid);
      setGivenMask(nextGiven);
      setActiveHint(null);
      pulseCells([selectedCell]);

      if (soundEnabled) {
        const nextConflicts = findConflicts(nextGrid);
        if (nextConflicts.cells.has(selectedCell)) {
          playConflictTone();
        } else if (nextVal === 0) {
          playEraseTick();
        } else {
          playInputTick();
        }
      }
    },
    [
      selectedCell,
      inputMode,
      grid,
      givenMask,
      steps.length,
      solutions.length,
      clearSolverOutput,
      pushHistory,
      pulseCells,
      soundEnabled,
    ]
  );

  const handleErase = useCallback(() => {
    if (selectedCell === null) return;
    if (inputMode === 'notes') {
      setManualNotes((prev) => {
        const next = prev.slice();
        next[selectedCell] = 0;
        return next;
      });
      if (soundEnabled) playEraseTick();
      return;
    }

    if (grid[selectedCell] === 0) return;
    if (steps.length > 0 || solutions.length > 0) clearSolverOutput();
    pushHistory();
    const nextGrid = grid.slice();
    nextGrid[selectedCell] = 0;
    const nextGiven = givenMask.slice();
    nextGiven[selectedCell] = false;
    setGrid(nextGrid);
    setGivenMask(nextGiven);
    if (soundEnabled) playEraseTick();
  }, [
    selectedCell,
    inputMode,
    grid,
    givenMask,
    steps.length,
    solutions.length,
    clearSolverOutput,
    pushHistory,
    soundEnabled,
  ]);

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    clearSolverOutput();
    const prev = history[history.length - 1];
    setRedoStack((r) => [...r, { grid: grid.slice(), givenMask: givenMask.slice() }]);
    setHistory((h) => h.slice(0, -1));
    setGrid(prev.grid);
    setGivenMask(prev.givenMask);
    if (soundEnabled) playEraseTick();
  }, [history, grid, givenMask, clearSolverOutput, soundEnabled]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    clearSolverOutput();
    const next = redoStack[redoStack.length - 1];
    setHistory((h) => [...h, { grid: grid.slice(), givenMask: givenMask.slice() }]);
    setRedoStack((r) => r.slice(0, -1));
    setGrid(next.grid);
    setGivenMask(next.givenMask);
    if (soundEnabled) playInputTick();
  }, [redoStack, grid, givenMask, clearSolverOutput, soundEnabled]);

  const handleSolveInstant = useCallback(() => {
    const baseGrid = stepOriginGrid ?? grid;
    const baseGiven = givenMask.map((g, i) => g && baseGrid[i] !== 0);

    // Stop any running walkthrough
    setIsPlaying(false);
    setSteps([]);
    setCurrentStepIndex(-1);
    setStepOriginGrid(null);
    setActiveHint(null);

    if (!baseGrid.some((v) => v === 0)) {
      const check = findConflicts(baseGrid);
      if (check.cells.size === 0) {
        setSolveStatus('Puzzle complete');
        setSolveMeta('All rows, columns, boxes, and diagonals are valid');
        setIsErrorStatus(false);
      } else {
        setSolveStatus('Conflicts found');
        setSolveMeta(check.messages[0]);
        setIsErrorStatus(true);
        if (soundEnabled) playConflictTone();
      }
      return;
    }

    const result = solvePuzzle(baseGrid, 10);

    if (result.status === 'invalid') {
      setSolveStatus('Invalid board');
      setSolveMeta(result.conflict?.messages[0] ?? 'Resolve duplicate digits first.');
      setIsErrorStatus(true);
      if (soundEnabled) playConflictTone();
      return;
    }

    if (result.status === 'unsolvable') {
      setSolveStatus('No solution exists');
      setSolveMeta('No valid completion satisfies both standard and diagonal rules.');
      setIsErrorStatus(true);
      if (soundEnabled) playConflictTone();
      return;
    }

    const first = result.solutions[0];
    const changed: number[] = [];
    for (let i = 0; i < 81; i++) {
      if (baseGrid[i] !== first[i]) changed.push(i);
    }

    setGivenMask(baseGiven);
    setGrid(first);
    setSolutions(result.solutions);
    setSolutionIndex(0);
    setSolveStatus(result.solutionCountLabel);
    setSolveMeta(`Solved in ${result.solveTimeMs < 1 ? '<1' : result.solveTimeMs.toFixed(1)} ms`);
    setIsErrorStatus(false);
    setUseManualNotes(false);
    pulseCells(changed);
    if (soundEnabled) playSolveChime();
  }, [grid, givenMask, stepOriginGrid, pulseCells, soundEnabled]);

  const ensureStepTrace = useCallback((): { trace: SolveStep[]; origin: Grid } | null => {
    if (steps.length > 0 && stepOriginGrid) {
      return { trace: steps, origin: stepOriginGrid };
    }

    const conflict = findConflicts(grid);
    if (conflict.cells.size > 0) {
      setSolveStatus('Invalid board');
      setSolveMeta(conflict.messages[0]);
      setIsErrorStatus(true);
      if (soundEnabled) playConflictTone();
      return null;
    }

    if (!grid.some((v) => v === 0)) {
      setSolveStatus('Puzzle complete');
      setSolveMeta('No empty cells left to solve.');
      setIsErrorStatus(false);
      return null;
    }

    const res = solvePuzzle(grid, 2);
    if (res.status === 'unsolvable') {
      setSolveStatus('No solution exists');
      setSolveMeta('Fix or clear clues to try again.');
      setIsErrorStatus(true);
      if (soundEnabled) playConflictTone();
      return null;
    }

    const trace = computeStepTrace(grid, res.solutions[0]);
    if (trace.length === 0) return null;

    setStepOriginGrid(grid.slice());
    setSteps(trace);
    setSolutions(res.solutions);
    setSolutionIndex(0);
    setActiveHint(null);
    setUseManualNotes(false);
    setSolveStatus(res.solutionCountLabel);
    setSolveMeta(`${trace.length} logical steps prepared`);
    setIsErrorStatus(false);
    return { trace, origin: grid.slice() };
  }, [steps, stepOriginGrid, grid, soundEnabled]);

  const handleStepNext = useCallback(() => {
    const ready = ensureStepTrace();
    if (!ready) return;

    const nextIdx = currentStepIndex + 1;
    if (nextIdx >= ready.trace.length) {
      setIsPlaying(false);
      return;
    }

    const step = ready.trace[nextIdx];
    setCurrentStepIndex(nextIdx);
    setGrid(step.gridAfter);
    if (step.targetCell !== null) {
      setSelectedCell(step.targetCell);
      pulseCells([step.targetCell]);
    }
    if (nextIdx === ready.trace.length - 1) {
      setIsPlaying(false);
      setSolveStatus('Solved step-by-step');
      if (soundEnabled) playSolveChime();
    } else if (soundEnabled) {
      playStepTick();
    }
  }, [ensureStepTrace, currentStepIndex, pulseCells, soundEnabled]);

  const handleStepPrev = useCallback(() => {
    if (!stepOriginGrid || currentStepIndex < 0) return;
    setIsPlaying(false);
    const prevIdx = currentStepIndex - 1;
    setCurrentStepIndex(prevIdx);
    if (prevIdx < 0) {
      setGrid(stepOriginGrid.slice());
    } else {
      const step = steps[prevIdx];
      setGrid(step.gridAfter);
      if (step.targetCell !== null) setSelectedCell(step.targetCell);
    }
  }, [stepOriginGrid, currentStepIndex, steps]);

  const handleResetSteps = useCallback(() => {
    if (!stepOriginGrid) return;
    setIsPlaying(false);
    setCurrentStepIndex(-1);
    setGrid(stepOriginGrid.slice());
  }, [stepOriginGrid]);

  const handleJumpToStep = useCallback(
    (index: number) => {
      if (index < 0 || index >= steps.length) return;
      setIsPlaying(false);
      const step = steps[index];
      setCurrentStepIndex(index);
      setGrid(step.gridAfter);
      if (step.targetCell !== null) {
        setSelectedCell(step.targetCell);
        pulseCells([step.targetCell]);
      }
    },
    [steps, pulseCells]
  );

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    const ready = ensureStepTrace();
    if (!ready) return;
    if (currentStepIndex >= ready.trace.length - 1) {
      setCurrentStepIndex(-1);
      setGrid(ready.origin.slice());
    }
    setIsPlaying(true);
  }, [isPlaying, ensureStepTrace, currentStepIndex]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying) {
      if (playTimerRef.current) {
        window.clearInterval(playTimerRef.current);
        playTimerRef.current = null;
      }
      return;
    }

    playTimerRef.current = window.setInterval(() => {
      setCurrentStepIndex((prev) => {
        const nextIdx = prev + 1;
        if (nextIdx >= steps.length) {
          setIsPlaying(false);
          return prev;
        }
        const step = steps[nextIdx];
        setGrid(step.gridAfter);
        if (step.targetCell !== null) {
          setSelectedCell(step.targetCell);
          setAnimatedCells(new Set([step.targetCell]));
        }
        if (nextIdx === steps.length - 1) {
          setIsPlaying(false);
          setSolveStatus('Solved step-by-step');
          if (soundEnabled) playSolveChime();
        } else if (soundEnabled) {
          playStepTick();
        }
        return nextIdx;
      });
    }, SPEED_MS[speed]);

    return () => {
      if (playTimerRef.current) {
        window.clearInterval(playTimerRef.current);
        playTimerRef.current = null;
      }
    };
  }, [isPlaying, speed, steps, soundEnabled]);

  const handleHint = useCallback(() => {
    if (steps.length > 0) {
      handleStepNext();
      return;
    }

    const hint = findNextHint(grid);
    if (!hint) {
      const check = findConflicts(grid);
      if (check.cells.size > 0) {
        setSolveStatus('Resolve conflicts first');
        setSolveMeta(check.messages[0]);
        setIsErrorStatus(true);
        if (soundEnabled) playConflictTone();
      } else if (!grid.some((v) => v === 0)) {
        setSolveStatus('Puzzle complete');
        setSolveMeta('No hints needed.');
        setIsErrorStatus(false);
      } else {
        setSolveStatus('No solution exists');
        setSolveMeta('This board cannot be completed under Sudoku X rules.');
        setIsErrorStatus(true);
        if (soundEnabled) playConflictTone();
      }
      return;
    }

    setActiveHint(hint);
    setSolveStatus('Hint ready');
    setSolveMeta(hint.strategy);
    setIsErrorStatus(false);
    if (hint.placedValue !== null && hint.targetCell !== null) {
      pushHistory();
      setGrid(hint.gridAfter);
      setSelectedCell(hint.targetCell);
      pulseCells([hint.targetCell]);
      if (soundEnabled) playStepTick();
    } else if (hint.highlightCells.length > 0) {
      setSelectedCell(hint.highlightCells[0]);
      setShowCandidates(true);
      if (soundEnabled) playStepTick();
    }
  }, [steps.length, handleStepNext, grid, pushHistory, pulseCells, soundEnabled]);

  const handleClearSolved = useCallback(() => {
    const base = stepOriginGrid
      ? stepOriginGrid.slice()
      : grid.map((v, i) => (givenMask[i] ? v : 0));
    clearSolverOutput();
    setGrid(base);
    setGivenMask(makeGivenMask(base));
    if (soundEnabled) playEraseTick();
  }, [stepOriginGrid, grid, givenMask, clearSolverOutput, soundEnabled]);

  const handleClearAll = useCallback(() => {
    if (!grid.some((v) => v !== 0)) return;
    pushHistory();
    clearSolverOutput();
    setGrid(emptyGrid());
    setGivenMask(new Array<boolean>(81).fill(false));
    setManualNotes(new Array<number>(81).fill(0));
    setUseManualNotes(false);
    setActivePuzzleName('Blank grid');
    if (soundEnabled) playEraseTick();
  }, [grid, pushHistory, clearSolverOutput, soundEnabled]);

  const handleGenerate = useCallback(
    (difficulty: DifficultyLevel = 'medium') => {
      setIsGenerating(true);
      window.setTimeout(() => {
        try {
          const { puzzle } = generateSudokuX(difficulty);
          const label = `Generated ${difficulty.charAt(0).toUpperCase() + difficulty.slice(1)}`;
          loadNewBoard(puzzle, label);
          setSolveStatus('Fresh puzzle ready');
          setSolveMeta(`Verified unique · ${countClues(puzzle)} clues`);
          setIsErrorStatus(false);
        } catch {
          setSolveStatus('Generation failed');
          setSolveMeta('Please try again.');
          setIsErrorStatus(true);
        } finally {
          setIsGenerating(false);
        }
      }, 20);
    },
    [loadNewBoard]
  );

  const handleCycleSolution = useCallback(
    (dir: -1 | 1) => {
      if (solutions.length < 2) return;
      const next = (solutionIndex + dir + solutions.length) % solutions.length;
      setSolutionIndex(next);
      setGrid(solutions[next]);
      setSolveStatus(`Solution ${next + 1} of ${solutions.length}${solutions.length >= 10 ? '+' : ''}`);
      if (soundEnabled) playStepTick();
    },
    [solutions, solutionIndex, soundEnabled]
  );

  const handleSelectPreset = useCallback(
    (preset: PresetPuzzle) => {
      const parsed = parsePuzzleString(preset.gridString);
      if (parsed) {
        loadNewBoard(parsed, preset.name);
        setSolveStatus(null);
        setSolveMeta(`${preset.difficultyLabel} · ${preset.clues} clues`);
        setIsErrorStatus(false);
      }
    },
    [loadNewBoard]
  );

  // Global keyboard handler
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (examplesOpen || importOpen || rulesOpen || downloadOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if (e.key.toLowerCase() === 'n') {
        setInputMode((m) => (m === 'clues' ? 'notes' : 'clues'));
        return;
      }

      if (e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        handleInputDigit(Number(e.key));
        return;
      }

      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        e.preventDefault();
        handleErase();
        return;
      }

      if (selectedCell === null) return;
      const r = Math.floor(selectedCell / 9);
      const c = selectedCell % 9;

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedCell(((r + 8) % 9) * 9 + c);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedCell(((r + 1) % 9) * 9 + c);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSelectedCell(r * 9 + ((c + 8) % 9));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSelectedCell(r * 9 + ((c + 1) % 9));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    examplesOpen,
    importOpen,
    rulesOpen,
    downloadOpen,
    selectedCell,
    handleInputDigit,
    handleErase,
    handleUndo,
    handleRedo,
  ]);

  const selectedValue = selectedCell !== null ? grid[selectedCell] : 0;
  const hasSolvedCells = grid.some((v, i) => v !== 0 && !givenMask[i]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-[#181C24]">
      {/* Top Bar Contract: 3 zones, gap-8, single-line controls */}
      <header className="w-full border-b border-[#E2E6EC] bg-white/90 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-xl font-semibold tracking-tight text-[#181C24] whitespace-nowrap shrink-0"
          >
            Sudoku X
          </a>

          <nav
            aria-label="Primary actions"
            className="hidden sm:flex items-center gap-7 text-sm font-medium text-[#525C6D]"
          >
            <button
              type="button"
              onClick={() => setExamplesOpen(true)}
              className="hover:text-[#181C24] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Examples
            </button>
            <button
              type="button"
              onClick={() => handleGenerate('medium')}
              disabled={isGenerating}
              className="hover:text-[#181C24] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              New puzzle
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="hover:text-[#181C24] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Import
            </button>
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="hover:text-[#181C24] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Rules
            </button>
            <button
              type="button"
              onClick={() => setDownloadOpen(true)}
              className="hover:text-[#181C24] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Linux CLI
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleSolveInstant}
              className="px-4 py-2 rounded-md bg-[#1E40AF] text-white text-sm font-medium hover:bg-[#1E3A8A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Solve
            </button>
          </div>
        </div>
      </header>

      {/* Main Workbench */}
      <main id="top" className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 py-7 sm:py-10">
        {/* Compact mobile quick links */}
        <div className="flex sm:hidden items-center gap-5 pb-4 mb-5 border-b border-[#E2E6EC] text-xs font-medium text-[#525C6D] overflow-x-auto">
          <button type="button" onClick={() => setExamplesOpen(true)} className="whitespace-nowrap shrink-0">
            Examples
          </button>
          <button type="button" onClick={() => handleGenerate('medium')} className="whitespace-nowrap shrink-0">
            New puzzle
          </button>
          <button type="button" onClick={() => setImportOpen(true)} className="whitespace-nowrap shrink-0">
            Import
          </button>
          <button type="button" onClick={() => setRulesOpen(true)} className="whitespace-nowrap shrink-0">
            Rules
          </button>
          <button type="button" onClick={() => setDownloadOpen(true)} className="whitespace-nowrap shrink-0">
            Linux CLI
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,552px)_minmax(0,1fr)] gap-10 xl:gap-14 items-start">
          {/* Left Column: Dominant Focal Board */}
          <section aria-label="Sudoku X board" className="flex flex-col items-center lg:items-start">
            <Board
              grid={grid}
              givenMask={givenMask}
              candidateMasks={autoCandidateMasks}
              manualNotes={manualNotes}
              useManualNotes={useManualNotes}
              showCandidates={showCandidates}
              showDiagonals={showDiagonals}
              selectedCell={selectedCell}
              conflicts={conflicts}
              activeStep={activeStep}
              animatedCells={animatedCells}
              onSelectCell={setSelectedCell}
            />

            {/* Unboxed typographic status strip below grid */}
            <div className="w-full max-w-[548px] pl-6 mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-xs text-[#5C6678]">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                <span className="font-medium text-[#181C24]">{activePuzzleName}</span>
                <span aria-hidden="true">·</span>
                <span>{clueCount} clues</span>
                <span aria-hidden="true">·</span>
                <span>{81 - filledCount} empty</span>
              </div>

              {conflicts.cells.size > 0 ? (
                <div className="inline-flex items-center gap-1.5 text-[#B91C1C] font-medium">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{conflicts.messages[0]}</span>
                </div>
              ) : (
                <span className="text-[#525C6D]">
                  {filledCount === 81 ? 'Valid Sudoku X' : 'Diagonal constraints active'}
                </span>
              )}
            </div>
          </section>

          {/* Right Column: Controls & Deduction Workbench */}
          <section aria-label="Solver controls" className="w-full max-w-md lg:max-w-none space-y-6">
            {/* Concise header & live solve status */}
            <div>
              <h1 className="font-display text-2xl sm:text-[28px] font-semibold tracking-tight text-[#181C24] leading-tight text-balance">
                Diagonal Sudoku Solver
              </h1>
              <p className="mt-1.5 text-sm text-[#525C6D] leading-relaxed">
                Enter clues directly or load a puzzle. Both corner-to-corner diagonals must contain digits 1–9.
              </p>

              {(solveStatus || solveMeta) && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    {solveStatus && (
                      <span
                        className={`font-semibold ${
                          isErrorStatus ? 'text-[#B91C1C]' : 'text-[#1D4ED8]'
                        }`}
                      >
                        {solveStatus}
                      </span>
                    )}
                    {solveStatus && solveMeta && <span aria-hidden="true" className="text-[#94A3B8]">·</span>}
                    {solveMeta && <span className="text-[#525C6D] tabular-nums">{solveMeta}</span>}
                  </div>

                  {solutions.length > 1 && steps.length === 0 && (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleCycleSolution(-1)}
                        aria-label="Previous solution"
                        className="p-1 rounded border border-[#D6DCE5] bg-white hover:bg-[#F6F8FB] cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono tabular-nums px-1 text-[#181C24]">
                        {solutionIndex + 1}/{solutions.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCycleSolution(1)}
                        aria-label="Next solution"
                        className="p-1 rounded border border-[#D6DCE5] bg-white hover:bg-[#F6F8FB] cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Segmented input mode & display toggles */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                className="inline-flex items-center p-0.5 rounded-md bg-[#EAEEF4]"
                role="tablist"
                aria-label="Input mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={inputMode === 'clues'}
                  onClick={() => setInputMode('clues')}
                  className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    inputMode === 'clues'
                      ? 'bg-white text-[#181C24] shadow-[0_1px_1px_rgba(0,0,0,0.06)]'
                      : 'text-[#5C6678] hover:text-[#181C24]'
                  }`}
                >
                  Clues
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={inputMode === 'notes'}
                  onClick={() => setInputMode('notes')}
                  className={`px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    inputMode === 'notes'
                      ? 'bg-white text-[#181C24] shadow-[0_1px_1px_rgba(0,0,0,0.06)]'
                      : 'text-[#5C6678] hover:text-[#181C24]'
                  }`}
                >
                  Notes
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={history.length === 0}
                  aria-label="Undo"
                  title="Undo"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-[#D6DCE5] bg-white text-[#3F4858] hover:bg-[#FAFBFD] hover:text-[#181C24] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={redoStack.length === 0}
                  aria-label="Redo"
                  title="Redo"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-[#D6DCE5] bg-white text-[#3F4858] hover:bg-[#FAFBFD] hover:text-[#181C24] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSoundEnabled((s) => !s)}
                  aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                  title={soundEnabled ? 'Mute sound' : 'Enable sound'}
                  className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-[#D6DCE5] bg-white text-[#3F4858] hover:bg-[#FAFBFD] hover:text-[#181C24] transition-colors cursor-pointer"
                >
                  {soundEnabled ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-[#8A94A6]" />
                  )}
                </button>
              </div>
            </div>

            {/* Tactile Number Pad */}
            <NumberPad
              digitCounts={digitCounts}
              mode={inputMode}
              selectedValue={selectedValue}
              onInputDigit={handleInputDigit}
              onErase={handleErase}
            />

            {/* Primary Solver Action Row */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleSolveInstant}
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-md bg-[#1E40AF] text-white text-sm font-medium hover:bg-[#1E3A8A] active:scale-[0.99] transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>Solve</span>
              </button>
              <button
                type="button"
                onClick={handleStepNext}
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-md border border-[#181C24] bg-white text-[#181C24] text-sm font-medium hover:bg-[#F3F5F8] active:scale-[0.99] transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Step</span>
              </button>
              <button
                type="button"
                onClick={handleHint}
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-md border border-[#D6DCE5] bg-white text-[#181C24] text-sm font-medium hover:bg-[#FAFBFD] hover:border-[#94A3B8] active:scale-[0.99] transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Lightbulb className="w-4 h-4 text-[#525C6D] shrink-0" />
                <span>Hint</span>
              </button>
            </div>

            {/* Display & Reset Options */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-4 border-t border-[#E2E6EC] text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-[#3F4858] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showCandidates}
                    onChange={(e) => setShowCandidates(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-[#CBD5E1] accent-[#1E40AF]"
                  />
                  <span>Candidates</span>
                </label>
                <label className="inline-flex items-center gap-2 text-[#3F4858] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showDiagonals}
                    onChange={(e) => setShowDiagonals(e.target.checked)}
                    className="w-3.5 h-3.5 rounded border-[#CBD5E1] accent-[#1E40AF]"
                  />
                  <span>Highlight X</span>
                </label>
                {useManualNotes && showCandidates && (
                  <button
                    type="button"
                    onClick={() => setUseManualNotes(false)}
                    className="text-[#1D4ED8] hover:underline font-medium cursor-pointer"
                  >
                    Auto candidates
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3">
                {hasSolvedCells && (
                  <button
                    type="button"
                    onClick={handleClearSolved}
                    className="inline-flex items-center gap-1 text-[#525C6D] hover:text-[#181C24] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Clear solved</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClearAll}
                  disabled={!grid.some((v) => v !== 0)}
                  className="inline-flex items-center gap-1 text-[#525C6D] hover:text-[#B91C1C] disabled:opacity-40 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Eraser className="w-3 h-3" />
                  <span>Clear board</span>
                </button>
              </div>
            </div>

            {/* Step-by-step Walkthrough Inspector */}
            <StepInspector
              steps={steps}
              currentStepIndex={currentStepIndex}
              activeHint={activeHint}
              isPlaying={isPlaying}
              speed={speed}
              onStepPrev={handleStepPrev}
              onStepNext={handleStepNext}
              onTogglePlay={handleTogglePlay}
              onResetSteps={handleResetSteps}
              onJumpToStep={handleJumpToStep}
              onSpeedChange={setSpeed}
            />
          </section>
        </div>
      </main>

      {/* Modals */}
      <ExamplesModal
        isOpen={examplesOpen}
        isGenerating={isGenerating}
        onClose={() => setExamplesOpen(false)}
        onSelectPreset={handleSelectPreset}
        onGenerate={handleGenerate}
      />
      <ImportExportModal
        isOpen={importOpen}
        currentGrid={grid}
        onClose={() => setImportOpen(false)}
        onImport={(parsed) => loadNewBoard(parsed, 'Imported puzzle')}
      />
      <RulesModal isOpen={rulesOpen} onClose={() => setRulesOpen(false)} />
      <DownloadModal isOpen={downloadOpen} onClose={() => setDownloadOpen(false)} />
    </div>
  );
}
