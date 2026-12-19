export type Grid = number[]; // Length 81, 0 = empty, 1..9 = digit
export type CandidateMasks = number[]; // Length 81, bitmask where bit (d-1) = digit d allowed

export type UnitKind = 'row' | 'col' | 'box' | 'diagMain' | 'diagAnti';

export interface Unit {
  kind: UnitKind;
  index: number;
  label: string;
  shortLabel: string;
  cells: number[];
}

export interface ConflictInfo {
  cells: Set<number>;
  messages: string[];
  pairs: Array<{ a: number; b: number; unitLabel: string; digit: number }>;
}

export type StrategyName =
  | 'Naked Single'
  | 'Hidden Single'
  | 'Pointing Claim'
  | 'Naked Pair'
  | 'Guided Guess';

export interface SolveStep {
  id: number;
  strategy: StrategyName;
  unitLabel?: string;
  description: string;
  targetCell: number | null;
  placedValue: number | null;
  highlightCells: number[];
  eliminations: Array<{ cell: number; digits: number[] }>;
  gridAfter: Grid;
  candidatesAfter: CandidateMasks;
}

export interface SolveResult {
  status: 'solved' | 'multiple' | 'unsolvable' | 'invalid';
  solutions: Grid[];
  solutionCountLabel: string;
  solveTimeMs: number;
  conflict?: ConflictInfo;
}

export type DifficultyLevel = 'easy' | 'medium' | 'hard' | 'expert';

export const ALL_DIGITS_MASK = 0x1ff; // bits 0..8

export function idx(row: number, col: number): number {
  return row * 9 + col;
}

export function rowOf(cell: number): number {
  return Math.floor(cell / 9);
}

export function colOf(cell: number): number {
  return cell % 9;
}

export function boxOf(cell: number): number {
  return Math.floor(rowOf(cell) / 3) * 3 + Math.floor(colOf(cell) / 3);
}

export function isOnMainDiag(cell: number): boolean {
  return rowOf(cell) === colOf(cell);
}

export function isOnAntiDiag(cell: number): boolean {
  return rowOf(cell) + colOf(cell) === 8;
}

export function isOnAnyDiag(cell: number): boolean {
  return isOnMainDiag(cell) || isOnAntiDiag(cell);
}

export function cellLabel(cell: number): string {
  return `R${rowOf(cell) + 1}C${colOf(cell) + 1}`;
}

export const ALL_UNITS: Unit[] = (() => {
  const units: Unit[] = [];

  for (let r = 0; r < 9; r++) {
    units.push({
      kind: 'row',
      index: r,
      label: `Row ${r + 1}`,
      shortLabel: `Row ${r + 1}`,
      cells: Array.from({ length: 9 }, (_, c) => idx(r, c)),
    });
  }

  for (let c = 0; c < 9; c++) {
    units.push({
      kind: 'col',
      index: c,
      label: `Column ${c + 1}`,
      shortLabel: `Col ${c + 1}`,
      cells: Array.from({ length: 9 }, (_, r) => idx(r, c)),
    });
  }

  for (let b = 0; b < 9; b++) {
    const startR = Math.floor(b / 3) * 3;
    const startC = (b % 3) * 3;
    const cells: number[] = [];
    for (let dr = 0; dr < 3; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        cells.push(idx(startR + dr, startC + dc));
      }
    }
    units.push({
      kind: 'box',
      index: b,
      label: `Box ${b + 1}`,
      shortLabel: `Box ${b + 1}`,
      cells,
    });
  }

  units.push({
    kind: 'diagMain',
    index: 0,
    label: 'Main Diagonal (\\)',
    shortLabel: 'Diagonal \\',
    cells: Array.from({ length: 9 }, (_, i) => idx(i, i)),
  });

  units.push({
    kind: 'diagAnti',
    index: 1,
    label: 'Anti-Diagonal (/)',
    shortLabel: 'Diagonal /',
    cells: Array.from({ length: 9 }, (_, i) => idx(i, 8 - i)),
  });

  return units;
})();

export const CELL_UNITS: Unit[][] = Array.from({ length: 81 }, (_, cell) =>
  ALL_UNITS.filter((u) => u.cells.includes(cell))
);

export const PEERS: number[][] = Array.from({ length: 81 }, (_, cell) => {
  const peerSet = new Set<number>();
  for (const unit of CELL_UNITS[cell]) {
    for (const c of unit.cells) {
      if (c !== cell) peerSet.add(c);
    }
  }
  return Array.from(peerSet);
});

export function popcount(mask: number): number {
  let m = mask;
  let count = 0;
  while (m) {
    m &= m - 1;
    count++;
  }
  return count;
}

export function maskToDigits(mask: number): number[] {
  const out: number[] = [];
  for (let d = 1; d <= 9; d++) {
    if (mask & (1 << (d - 1))) out.push(d);
  }
  return out;
}

export function emptyGrid(): Grid {
  return new Array<number>(81).fill(0);
}

export function createCandidateMasks(grid: Grid): CandidateMasks {
  const masks = new Array<number>(81).fill(ALL_DIGITS_MASK);
  for (let c = 0; c < 81; c++) {
    const val = grid[c];
    if (val >= 1 && val <= 9) {
      masks[c] = 0;
      const bit = 1 << (val - 1);
      for (const peer of PEERS[c]) {
        masks[peer] &= ~bit;
      }
    }
  }
  return masks;
}

export function findConflicts(grid: Grid): ConflictInfo {
  const cells = new Set<number>();
  const messageSet = new Set<string>();
  const pairs: ConflictInfo['pairs'] = [];

  for (const unit of ALL_UNITS) {
    const seen = new Map<number, number[]>();
    for (const c of unit.cells) {
      const val = grid[c];
      if (val >= 1 && val <= 9) {
        const list = seen.get(val);
        if (list) {
          list.push(c);
        } else {
          seen.set(val, [c]);
        }
      }
    }
    for (const [digit, positions] of seen.entries()) {
      if (positions.length > 1) {
        for (const p of positions) cells.add(p);
        messageSet.add(`Duplicate ${digit} in ${unit.label}`);
        for (let i = 0; i < positions.length - 1; i++) {
          pairs.push({
            a: positions[i],
            b: positions[i + 1],
            unitLabel: unit.label,
            digit,
          });
        }
      }
    }
  }

  return {
    cells,
    messages: Array.from(messageSet),
    pairs,
  };
}

function getConstraintMasks(grid: Grid) {
  const rows = new Int32Array(9);
  const cols = new Int32Array(9);
  const boxes = new Int32Array(9);
  let diagMain = 0;
  let diagAnti = 0;

  for (let c = 0; c < 81; c++) {
    const v = grid[c];
    if (v >= 1 && v <= 9) {
      const bit = 1 << (v - 1);
      const r = rowOf(c);
      const col = colOf(c);
      const b = boxOf(c);
      rows[r] |= bit;
      cols[col] |= bit;
      boxes[b] |= bit;
      if (r === col) diagMain |= bit;
      if (r + col === 8) diagAnti |= bit;
    }
  }

  return { rows, cols, boxes, diagMain, diagAnti };
}

function shuffledDigits(rng: () => number): number[] {
  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  for (let i = digits.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = digits[i];
    digits[i] = digits[j];
    digits[j] = tmp;
  }
  return digits;
}

export function findSolutions(
  inputGrid: Grid,
  limit = 2,
  randomize = false,
  nodeLimit = 250000
): Grid[] {
  const conflicts = findConflicts(inputGrid);
  if (conflicts.cells.size > 0) return [];

  const grid = inputGrid.slice();
  const { rows, cols, boxes } = getConstraintMasks(grid);
  let { diagMain, diagAnti } = getConstraintMasks(grid);
  const solutions: Grid[] = [];
  let nodes = 0;
  const rng = Math.random;

  function backtrack(): boolean {
    if (solutions.length >= limit) return true;
    if (++nodes > nodeLimit) return false;

    // MRV: pick empty cell with fewest valid candidates
    let bestCell = -1;
    let bestMask = 0;
    let bestCount = 10;

    for (let c = 0; c < 81; c++) {
      if (grid[c] !== 0) continue;
      const r = rowOf(c);
      const col = colOf(c);
      const b = boxOf(c);
      let used = rows[r] | cols[col] | boxes[b];
      if (r === col) used |= diagMain;
      if (r + col === 8) used |= diagAnti;
      const avail = ALL_DIGITS_MASK & ~used;
      if (avail === 0) return false;

      const count = popcount(avail);
      if (count < bestCount) {
        bestCount = count;
        bestMask = avail;
        bestCell = c;
        if (count === 1) break;
      }
    }

    if (bestCell === -1) {
      solutions.push(grid.slice());
      return solutions.length >= limit;
    }

    const r = rowOf(bestCell);
    const col = colOf(bestCell);
    const b = boxOf(bestCell);
    const onMain = r === col;
    const onAnti = r + col === 8;

    const candidates = randomize
      ? shuffledDigits(rng).filter((d) => bestMask & (1 << (d - 1)))
      : maskToDigits(bestMask);

    for (const d of candidates) {
      const bit = 1 << (d - 1);
      grid[bestCell] = d;
      rows[r] |= bit;
      cols[col] |= bit;
      boxes[b] |= bit;
      if (onMain) diagMain |= bit;
      if (onAnti) diagAnti |= bit;

      if (backtrack()) return true;

      grid[bestCell] = 0;
      rows[r] &= ~bit;
      cols[col] &= ~bit;
      boxes[b] &= ~bit;
      if (onMain) diagMain &= ~bit;
      if (onAnti) diagAnti &= ~bit;
    }

    return false;
  }

  backtrack();
  return solutions;
}

export function solvePuzzle(grid: Grid, maxSolutions = 10): SolveResult {
  const start = performance.now();
  const conflict = findConflicts(grid);
  if (conflict.cells.size > 0) {
    return {
      status: 'invalid',
      solutions: [],
      solutionCountLabel: 'Invalid board',
      solveTimeMs: performance.now() - start,
      conflict,
    };
  }

  const solutions = findSolutions(grid, maxSolutions, false);
  const solveTimeMs = performance.now() - start;

  if (solutions.length === 0) {
    return {
      status: 'unsolvable',
      solutions: [],
      solutionCountLabel: 'No solution exists',
      solveTimeMs,
    };
  }

  if (solutions.length === 1) {
    return {
      status: 'solved',
      solutions,
      solutionCountLabel: 'Unique solution',
      solveTimeMs,
    };
  }

  const suffix = solutions.length >= maxSolutions ? `${maxSolutions}+ solutions` : `${solutions.length} solutions`;
  return {
    status: 'multiple',
    solutions,
    solutionCountLabel: suffix,
    solveTimeMs,
  };
}

function applyPlacement(grid: Grid, masks: CandidateMasks, cell: number, digit: number) {
  grid[cell] = digit;
  masks[cell] = 0;
  const bit = 1 << (digit - 1);
  for (const peer of PEERS[cell]) {
    masks[peer] &= ~bit;
  }
}

function findOneLogicalStep(
  grid: Grid,
  masks: CandidateMasks,
  referenceSolution: Grid | null,
  stepId: number
): SolveStep | null {
  // 1. Naked Single
  for (let c = 0; c < 81; c++) {
    if (grid[c] === 0 && popcount(masks[c]) === 1) {
      const digit = maskToDigits(masks[c])[0];
      const nextGrid = grid.slice();
      const nextMasks = masks.slice();
      applyPlacement(nextGrid, nextMasks, c, digit);
      return {
        id: stepId,
        strategy: 'Naked Single',
        description: `${cellLabel(c)} has only one possible candidate: ${digit}.`,
        targetCell: c,
        placedValue: digit,
        highlightCells: [c],
        eliminations: [],
        gridAfter: nextGrid,
        candidatesAfter: nextMasks,
      };
    }
  }

  // 2. Hidden Single (check diagonals first to spotlight Sudoku X deductions, then box, row, col)
  const orderedUnits = [
    ...ALL_UNITS.filter((u) => u.kind === 'diagMain' || u.kind === 'diagAnti'),
    ...ALL_UNITS.filter((u) => u.kind === 'box'),
    ...ALL_UNITS.filter((u) => u.kind === 'row' || u.kind === 'col'),
  ];

  for (const unit of orderedUnits) {
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << (d - 1);
      // Skip if digit already placed in unit
      if (unit.cells.some((c) => grid[c] === d)) continue;
      const spots = unit.cells.filter((c) => grid[c] === 0 && (masks[c] & bit) !== 0);
      if (spots.length === 1) {
        const target = spots[0];
        const nextGrid = grid.slice();
        const nextMasks = masks.slice();
        applyPlacement(nextGrid, nextMasks, target, d);
        return {
          id: stepId,
          strategy: 'Hidden Single',
          unitLabel: unit.label,
          description: `In ${unit.label}, ${d} can only go in ${cellLabel(target)}.`,
          targetCell: target,
          placedValue: d,
          highlightCells: unit.cells.filter((c) => c !== target),
          eliminations: [],
          gridAfter: nextGrid,
          candidatesAfter: nextMasks,
        };
      }
    }
  }

  // 3. Pointing Claim (when all candidates of digit d inside one unit lie in another unit)
  const claimSources = ALL_UNITS.filter((u) => u.kind === 'box' || u.kind === 'diagMain' || u.kind === 'diagAnti');
  for (const sourceUnit of claimSources) {
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << (d - 1);
      if (sourceUnit.cells.some((c) => grid[c] === d)) continue;
      const spots = sourceUnit.cells.filter((c) => grid[c] === 0 && (masks[c] & bit) !== 0);
      if (spots.length < 2 || spots.length > 3) continue;

      for (const targetUnit of ALL_UNITS) {
        if (targetUnit === sourceUnit) continue;
        if (!spots.every((s) => targetUnit.cells.includes(s))) continue;

        const eliminations: Array<{ cell: number; digits: number[] }> = [];
        const nextMasks = masks.slice();
        for (const c of targetUnit.cells) {
          if (grid[c] === 0 && !spots.includes(c) && (nextMasks[c] & bit) !== 0) {
            nextMasks[c] &= ~bit;
            eliminations.push({ cell: c, digits: [d] });
          }
        }

        if (eliminations.length > 0) {
          return {
            id: stepId,
            strategy: 'Pointing Claim',
            unitLabel: `${sourceUnit.shortLabel} → ${targetUnit.shortLabel}`,
            description: `In ${sourceUnit.label}, ${d} is restricted to ${spots.map(cellLabel).join(', ')}, eliminating ${d} elsewhere in ${targetUnit.label}.`,
            targetCell: null,
            placedValue: null,
            highlightCells: spots,
            eliminations,
            gridAfter: grid.slice(),
            candidatesAfter: nextMasks,
          };
        }
      }
    }
  }

  // 4. Naked Pair
  for (const unit of ALL_UNITS) {
    const pairCells = unit.cells.filter((c) => grid[c] === 0 && popcount(masks[c]) === 2);
    for (let i = 0; i < pairCells.length; i++) {
      for (let j = i + 1; j < pairCells.length; j++) {
        const c1 = pairCells[i];
        const c2 = pairCells[j];
        if (masks[c1] !== masks[c2]) continue;

        const pairMask = masks[c1];
        const pairDigits = maskToDigits(pairMask);
        const eliminations: Array<{ cell: number; digits: number[] }> = [];
        const nextMasks = masks.slice();

        for (const other of unit.cells) {
          if (other === c1 || other === c2 || grid[other] !== 0) continue;
          const overlap = nextMasks[other] & pairMask;
          if (overlap !== 0) {
            nextMasks[other] &= ~pairMask;
            eliminations.push({ cell: other, digits: maskToDigits(overlap) });
          }
        }

        if (eliminations.length > 0) {
          return {
            id: stepId,
            strategy: 'Naked Pair',
            unitLabel: unit.label,
            description: `${cellLabel(c1)} and ${cellLabel(c2)} form a naked pair {${pairDigits.join(', ')}} in ${unit.label}, eliminating those digits from ${eliminations.map((e) => cellLabel(e.cell)).join(', ')}.`,
            targetCell: null,
            placedValue: null,
            highlightCells: [c1, c2],
            eliminations,
            gridAfter: grid.slice(),
            candidatesAfter: nextMasks,
          };
        }
      }
    }
  }

  // 5. Guided Guess (fallback using verified solution when deeper chains/backtracking are needed)
  if (referenceSolution) {
    let bestCell = -1;
    let bestCount = 10;
    for (let c = 0; c < 81; c++) {
      if (grid[c] !== 0) continue;
      const count = popcount(masks[c]);
      if (count > 0 && count < bestCount) {
        bestCount = count;
        bestCell = c;
      }
    }

    if (bestCell !== -1) {
      const digit = referenceSolution[bestCell];
      const nextGrid = grid.slice();
      const nextMasks = masks.slice();
      applyPlacement(nextGrid, nextMasks, bestCell, digit);
      const cands = maskToDigits(masks[bestCell]).join(', ');
      return {
        id: stepId,
        strategy: 'Guided Guess',
        description: `No simple single or pair remains. Testing candidates {${cands}} in ${cellLabel(bestCell)} leads to ${digit}.`,
        targetCell: bestCell,
        placedValue: digit,
        highlightCells: [bestCell],
        eliminations: [],
        gridAfter: nextGrid,
        candidatesAfter: nextMasks,
      };
    }
  }

  return null;
}

export function computeStepTrace(inputGrid: Grid, referenceSolution: Grid | null = null): SolveStep[] {
  const sol = referenceSolution ?? findSolutions(inputGrid, 1)[0] ?? null;
  if (!sol) return [];

  const grid = inputGrid.slice();
  let masks = createCandidateMasks(grid);
  const steps: SolveStep[] = [];
  let safety = 0;

  while (grid.some((v) => v === 0) && safety < 400) {
    safety++;
    const step = findOneLogicalStep(grid, masks, sol, steps.length + 1);
    if (!step) break;
    steps.push(step);
    grid.splice(0, 81, ...step.gridAfter);
    masks = step.candidatesAfter;
  }

  return steps;
}

export function findNextHint(inputGrid: Grid): SolveStep | null {
  const conflicts = findConflicts(inputGrid);
  if (conflicts.cells.size > 0) return null;
  if (!inputGrid.some((v) => v === 0)) return null;

  const sol = findSolutions(inputGrid, 1)[0] ?? null;
  if (!sol) return null;

  let grid = inputGrid.slice();
  let masks = createCandidateMasks(grid);
  return findOneLogicalStep(grid, masks, sol, 1);
}

export function parsePuzzleString(raw: string): Grid | null {
  // Normalize: allow digits 1-9, and 0 / . / _ / x / X for empty cells.
  // Strip whitespace, pipes, pluses, dashes (common ASCII grid decorations).
  const cleaned = raw.replace(/[^0-9._xX]/g, '');
  if (cleaned.length !== 81) return null;

  const grid = new Array<number>(81);
  for (let i = 0; i < 81; i++) {
    const ch = cleaned[i];
    if (ch >= '1' && ch <= '9') {
      grid[i] = Number(ch);
    } else {
      grid[i] = 0;
    }
  }
  return grid;
}

export function formatGridString(grid: Grid): string {
  return grid.map((v) => (v >= 1 && v <= 9 ? String(v) : '.')).join('');
}

export function formatAsciiGrid(grid: Grid): string {
  const lines: string[] = [];
  for (let r = 0; r < 9; r++) {
    if (r % 3 === 0) lines.push('+-------+-------+-------+');
    const rowStr: string[] = [];
    for (let c = 0; c < 9; c++) {
      if (c % 3 === 0) rowStr.push('|');
      const v = grid[idx(r, c)];
      rowStr.push(v === 0 ? '.' : String(v));
    }
    rowStr.push('|');
    lines.push(rowStr.join(' '));
  }
  lines.push('+-------+-------+-------+');
  return lines.join('\n');
}

export function countClues(grid: Grid): number {
  return grid.reduce((acc, v) => acc + (v >= 1 && v <= 9 ? 1 : 0), 0);
}

export function countDigits(grid: Grid): number[] {
  const counts = new Array<number>(10).fill(0);
  for (const v of grid) {
    if (v >= 1 && v <= 9) counts[v]++;
  }
  return counts;
}

function generateCompleteBoard(): Grid | null {
  const base = emptyGrid();
  const solutions = findSolutions(base, 1, true, 120000);
  return solutions[0] ?? null;
}

export function generateSudokuX(difficulty: DifficultyLevel): { puzzle: Grid; solution: Grid } {
  const targetClues: Record<DifficultyLevel, number> = {
    easy: 34,
    medium: 29,
    hard: 25,
    expert: 22,
  };

  const target = targetClues[difficulty];
  const full = generateCompleteBoard();
  if (!full) {
    throw new Error('Could not generate a valid Sudoku X board.');
  }

  const puzzle = full.slice();
  let clues = 81;

  // Build symmetric cell pairs (180-degree rotational symmetry)
  const indices: number[] = [];
  for (let i = 0; i <= 40; i++) {
    indices.push(i);
  }
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = indices[i];
    indices[i] = indices[j];
    indices[j] = tmp;
  }

  for (const a of indices) {
    if (clues <= target) break;
    const b = 80 - a;
    if (puzzle[a] === 0 && puzzle[b] === 0) continue;

    const prevA = puzzle[a];
    const prevB = puzzle[b];
    const removeCount = a === b ? 1 : 2;
    if (clues - removeCount < target - 1) continue;

    puzzle[a] = 0;
    puzzle[b] = 0;

    // Verify uniqueness with a fast cap
    const sols = findSolutions(puzzle, 2, false, 60000);
    if (sols.length === 1) {
      clues -= removeCount;
    } else {
      puzzle[a] = prevA;
      puzzle[b] = prevB;
    }
  }

  return { puzzle, solution: full };
}
