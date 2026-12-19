import { DifficultyLevel } from './sudokuX';

export interface PresetPuzzle {
  id: string;
  name: string;
  difficulty: DifficultyLevel;
  difficultyLabel: string;
  clues: number;
  summary: string;
  gridString: string;
}

export const PRESET_PUZZLES: PresetPuzzle[] = [
  {
    id: 'easy-cross',
    name: 'Symmetric Cross',
    difficulty: 'easy',
    difficultyLabel: 'Easy',
    clues: 34,
    summary: 'Solvable purely with naked and hidden singles across boxes and both diagonals.',
    gridString: '.5.23....32..74...7...95.24.39.12..6.........5..94.28.27.46...5...58..42....21.7.',
  },
  {
    id: 'medium-axis',
    name: 'Diagonal Axis',
    difficulty: 'medium',
    difficultyLabel: 'Medium',
    clues: 29,
    summary: 'Balanced 29-clue grid with key eliminations anchored on the central diagonals.',
    gridString: '47.9.58...5.......9.1.6.27.893..........9..........927.85.1.7.2.......8...27.9.56',
  },
  {
    id: 'hard-lattice',
    name: 'Open Lattice',
    difficulty: 'hard',
    difficultyLabel: 'Hard',
    clues: 24,
    summary: 'Sparse 24-clue layout showcasing repeated diagonal claims and pointing eliminations.',
    gridString: '..6..........8.6...5....93.517....2.6..2.7..4.4....798.61....7...5.9..........1..',
  },
  {
    id: 'expert-meridian',
    name: 'Minimal Meridian',
    difficulty: 'expert',
    difficultyLabel: 'Expert',
    clues: 22,
    summary: 'Challenging 22-clue Sudoku X combining deep diagonal constraints with guided branching.',
    gridString: '..3.9..7.........9.1........8..4..1.3.58.67.2.2..3..8........2.6.........9..7.5..',
  },
];
