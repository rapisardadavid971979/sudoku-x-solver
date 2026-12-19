/*
 * Sudoku X Solver - Native x86_64 Linux CLI
 *
 * Solves, verifies, explains step-by-step, and generates 9x9 Diagonal Sudoku
 * (Sudoku X) puzzles where both main diagonals also contain digits 1..9.
 *
 * Build:
 *   gcc -O2 -std=c11 -Wall -Wextra -Wpedantic -s -o sudoku-x-solver-linux-x86_64 native/sudoku_x.c
 *   (or add -static for a fully static binary)
 */

#define _POSIX_C_SOURCE 200809L

#include <ctype.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

#define ALL_DIGITS_MASK 0x1FFu
#define MAX_SOLUTIONS_CAP 100

typedef struct {
    int kind;   /* 0=row, 1=col, 2=box, 3=diagMain, 4=diagAnti */
    int index;
    char label[32];
    char short_label[24];
    int cells[9];
} Unit;

typedef struct {
    int grid[81];
} Board;

static Unit g_units[29];
static int g_peers[81][32];
static int g_peer_count[81];
static int g_rng_seeded = 0;

static inline int cell_idx(int r, int c) { return r * 9 + c; }
static inline int row_of(int cell) { return cell / 9; }
static inline int col_of(int cell) { return cell % 9; }
static inline int box_of(int cell) { return (row_of(cell) / 3) * 3 + (col_of(cell) / 3); }

static inline int popcount9(unsigned int mask) {
    return __builtin_popcount(mask & ALL_DIGITS_MASK);
}

static void init_units_and_peers(void) {
    int u = 0;

    for (int r = 0; r < 9; r++) {
        g_units[u].kind = 0;
        g_units[u].index = r;
        snprintf(g_units[u].label, sizeof(g_units[u].label), "Row %d", r + 1);
        snprintf(g_units[u].short_label, sizeof(g_units[u].short_label), "Row %d", r + 1);
        for (int c = 0; c < 9; c++) g_units[u].cells[c] = cell_idx(r, c);
        u++;
    }

    for (int c = 0; c < 9; c++) {
        g_units[u].kind = 1;
        g_units[u].index = c;
        snprintf(g_units[u].label, sizeof(g_units[u].label), "Column %d", c + 1);
        snprintf(g_units[u].short_label, sizeof(g_units[u].short_label), "Col %d", c + 1);
        for (int r = 0; r < 9; r++) g_units[u].cells[r] = cell_idx(r, c);
        u++;
    }

    for (int b = 0; b < 9; b++) {
        int sr = (b / 3) * 3;
        int sc = (b % 3) * 3;
        g_units[u].kind = 2;
        g_units[u].index = b;
        snprintf(g_units[u].label, sizeof(g_units[u].label), "Box %d", b + 1);
        snprintf(g_units[u].short_label, sizeof(g_units[u].short_label), "Box %d", b + 1);
        int k = 0;
        for (int dr = 0; dr < 3; dr++) {
            for (int dc = 0; dc < 3; dc++) {
                g_units[u].cells[k++] = cell_idx(sr + dr, sc + dc);
            }
        }
        u++;
    }

    g_units[u].kind = 3;
    g_units[u].index = 0;
    snprintf(g_units[u].label, sizeof(g_units[u].label), "Main Diagonal (\\)");
    snprintf(g_units[u].short_label, sizeof(g_units[u].short_label), "Diagonal \\");
    for (int i = 0; i < 9; i++) g_units[u].cells[i] = cell_idx(i, i);
    u++;

    g_units[u].kind = 4;
    g_units[u].index = 1;
    snprintf(g_units[u].label, sizeof(g_units[u].label), "Anti-Diagonal (/)");
    snprintf(g_units[u].short_label, sizeof(g_units[u].short_label), "Diagonal /");
    for (int i = 0; i < 9; i++) g_units[u].cells[i] = cell_idx(i, 8 - i);

    for (int cell = 0; cell < 81; cell++) {
        int seen[81] = {0};
        int count = 0;
        for (int ui = 0; ui < 29; ui++) {
            int in_unit = 0;
            for (int k = 0; k < 9; k++) {
                if (g_units[ui].cells[k] == cell) {
                    in_unit = 1;
                    break;
                }
            }
            if (!in_unit) continue;
            for (int k = 0; k < 9; k++) {
                int other = g_units[ui].cells[k];
                if (other != cell && !seen[other]) {
                    seen[other] = 1;
                    g_peers[cell][count++] = other;
                }
            }
        }
        g_peer_count[cell] = count;
    }
}

static void seed_rng_once(void) {
    if (!g_rng_seeded) {
        struct timespec ts;
        clock_gettime(CLOCK_REALTIME, &ts);
        unsigned int seed = (unsigned int)(ts.tv_nsec ^ (ts.tv_sec * 2654435761u) ^ (unsigned int)getpid());
        srand(seed);
        g_rng_seeded = 1;
    }
}

static int parse_puzzle_string(const char *raw, int out[81]) {
    int n = 0;
    for (const char *p = raw; *p != '\0'; p++) {
        unsigned char ch = (unsigned char)*p;
        if (ch >= '1' && ch <= '9') {
            if (n < 81) out[n] = ch - '0';
            n++;
        } else if (ch == '0' || ch == '.' || ch == '_' || ch == 'x' || ch == 'X') {
            if (n < 81) out[n] = 0;
            n++;
        }
    }
    return n == 81;
}

static int count_clues(const int grid[81]) {
    int count = 0;
    for (int i = 0; i < 81; i++) {
        if (grid[i] >= 1 && grid[i] <= 9) count++;
    }
    return count;
}

static void print_line_grid(const int grid[81], FILE *out) {
    for (int i = 0; i < 81; i++) {
        fputc(grid[i] >= 1 && grid[i] <= 9 ? ('0' + grid[i]) : '.', out);
    }
    fputc('\n', out);
}

static void print_ascii_grid(const int grid[81], FILE *out) {
    for (int r = 0; r < 9; r++) {
        if (r % 3 == 0) fputs("+-------+-------+-------+\n", out);
        for (int c = 0; c < 9; c++) {
            if (c % 3 == 0) fputs("| ", out);
            int v = grid[cell_idx(r, c)];
            fprintf(out, "%c ", v >= 1 && v <= 9 ? ('0' + v) : '.');
        }
        fputs("|\n", out);
    }
    fputs("+-------+-------+-------+\n", out);
}

static int find_conflicts(const int grid[81], int report, FILE *err_out) {
    int conflict_count = 0;
    for (int ui = 0; ui < 29; ui++) {
        unsigned int seen_mask = 0;
        unsigned int dup_mask = 0;
        for (int k = 0; k < 9; k++) {
            int v = grid[g_units[ui].cells[k]];
            if (v >= 1 && v <= 9) {
                unsigned int bit = 1u << (v - 1);
                if (seen_mask & bit) dup_mask |= bit;
                seen_mask |= bit;
            }
        }
        if (dup_mask) {
            for (int d = 1; d <= 9; d++) {
                if (dup_mask & (1u << (d - 1))) {
                    conflict_count++;
                    if (report) {
                        fprintf(err_out, "Conflict: duplicate %d in %s\n", d, g_units[ui].label);
                    }
                }
            }
        }
    }
    return conflict_count;
}

typedef struct {
    int grid[81];
    unsigned int rows[9];
    unsigned int cols[9];
    unsigned int boxes[9];
    unsigned int diag_main;
    unsigned int diag_anti;
    Board *solutions;
    int sol_count;
    int sol_limit;
    int randomize;
    long long nodes;
    long long node_limit;
} SolverCtx;

static void init_solver_ctx(SolverCtx *ctx, const int initial[81], Board *out_buf, int limit, int randomize, long long node_limit) {
    memcpy(ctx->grid, initial, sizeof(ctx->grid));
    memset(ctx->rows, 0, sizeof(ctx->rows));
    memset(ctx->cols, 0, sizeof(ctx->cols));
    memset(ctx->boxes, 0, sizeof(ctx->boxes));
    ctx->diag_main = 0;
    ctx->diag_anti = 0;
    ctx->solutions = out_buf;
    ctx->sol_count = 0;
    ctx->sol_limit = limit;
    ctx->randomize = randomize;
    ctx->nodes = 0;
    ctx->node_limit = node_limit;

    for (int c = 0; c < 81; c++) {
        int v = ctx->grid[c];
        if (v >= 1 && v <= 9) {
            unsigned int bit = 1u << (v - 1);
            int r = row_of(c);
            int col = col_of(c);
            int b = box_of(c);
            ctx->rows[r] |= bit;
            ctx->cols[col] |= bit;
            ctx->boxes[b] |= bit;
            if (r == col) ctx->diag_main |= bit;
            if (r + col == 8) ctx->diag_anti |= bit;
        }
    }
}

static int backtrack_solve(SolverCtx *ctx) {
    if (ctx->sol_count >= ctx->sol_limit) return 1;
    if (++ctx->nodes > ctx->node_limit) return 0;

    int best_cell = -1;
    unsigned int best_mask = 0;
    int best_count = 10;

    for (int c = 0; c < 81; c++) {
        if (ctx->grid[c] != 0) continue;
        int r = row_of(c);
        int col = col_of(c);
        int b = box_of(c);
        unsigned int used = ctx->rows[r] | ctx->cols[col] | ctx->boxes[b];
        if (r == col) used |= ctx->diag_main;
        if (r + col == 8) used |= ctx->diag_anti;
        unsigned int avail = ALL_DIGITS_MASK & ~used;
        if (avail == 0) return 0;
        int cnt = popcount9(avail);
        if (cnt < best_count) {
            best_count = cnt;
            best_mask = avail;
            best_cell = c;
            if (cnt == 1) break;
        }
    }

    if (best_cell == -1) {
        if (ctx->solutions) {
            memcpy(ctx->solutions[ctx->sol_count].grid, ctx->grid, sizeof(ctx->grid));
        }
        ctx->sol_count++;
        return ctx->sol_count >= ctx->sol_limit;
    }

    int digits[9];
    int dcount = 0;
    for (int d = 1; d <= 9; d++) {
        if (best_mask & (1u << (d - 1))) digits[dcount++] = d;
    }
    if (ctx->randomize) {
        for (int i = dcount - 1; i > 0; i--) {
            int j = rand() % (i + 1);
            int tmp = digits[i];
            digits[i] = digits[j];
            digits[j] = tmp;
        }
    }

    int r = row_of(best_cell);
    int col = col_of(best_cell);
    int b = box_of(best_cell);
    int on_main = (r == col);
    int on_anti = (r + col == 8);

    for (int i = 0; i < dcount; i++) {
        int d = digits[i];
        unsigned int bit = 1u << (d - 1);
        ctx->grid[best_cell] = d;
        ctx->rows[r] |= bit;
        ctx->cols[col] |= bit;
        ctx->boxes[b] |= bit;
        if (on_main) ctx->diag_main |= bit;
        if (on_anti) ctx->diag_anti |= bit;

        if (backtrack_solve(ctx)) return 1;

        ctx->grid[best_cell] = 0;
        ctx->rows[r] &= ~bit;
        ctx->cols[col] &= ~bit;
        ctx->boxes[b] &= ~bit;
        if (on_main) ctx->diag_main &= ~bit;
        if (on_anti) ctx->diag_anti &= ~bit;
    }

    return 0;
}

static int find_solutions(const int initial[81], Board *out_buf, int limit, int randomize, long long node_limit) {
    if (find_conflicts(initial, 0, stderr) > 0) return 0;
    SolverCtx ctx;
    init_solver_ctx(&ctx, initial, out_buf, limit, randomize, node_limit);
    backtrack_solve(&ctx);
    return ctx.sol_count;
}

/* ---- Logical Step-by-Step Solver ---- */

static void compute_candidates(const int grid[81], unsigned int masks[81]) {
    for (int c = 0; c < 81; c++) masks[c] = ALL_DIGITS_MASK;
    for (int c = 0; c < 81; c++) {
        int v = grid[c];
        if (v >= 1 && v <= 9) {
            masks[c] = 0;
            unsigned int bit = 1u << (v - 1);
            for (int p = 0; p < g_peer_count[c]; p++) {
                masks[g_peers[c][p]] &= ~bit;
            }
        }
    }
}

static void place_with_masks(int grid[81], unsigned int masks[81], int cell, int digit) {
    grid[cell] = digit;
    masks[cell] = 0;
    unsigned int bit = 1u << (digit - 1);
    for (int p = 0; p < g_peer_count[cell]; p++) {
        masks[g_peers[cell][p]] &= ~bit;
    }
}

static void format_candidates(unsigned int mask, char *buf, size_t buf_sz) {
    size_t pos = 0;
    buf[0] = '\0';
    for (int d = 1; d <= 9; d++) {
        if (mask & (1u << (d - 1))) {
            int n = snprintf(buf + pos, buf_sz - pos, "%s%d", pos > 0 ? ", " : "", d);
            if (n > 0 && (size_t)n < buf_sz - pos) pos += (size_t)n;
        }
    }
}

static int unit_contains(const Unit *u, int cell) {
    for (int k = 0; k < 9; k++) {
        if (u->cells[k] == cell) return 1;
    }
    return 0;
}

static void print_step_walkthrough(const int initial[81], const int ref_solution[81], FILE *out) {
    int grid[81];
    unsigned int masks[81];
    memcpy(grid, initial, sizeof(grid));
    compute_candidates(grid, masks);

    /* Order Hidden Singles: diagonals first, then boxes, then rows & cols */
    int unit_order[29];
    int uo = 0;
    unit_order[uo++] = 27; /* Main Diagonal */
    unit_order[uo++] = 28; /* Anti-Diagonal */
    for (int i = 18; i < 27; i++) unit_order[uo++] = i; /* Boxes */
    for (int i = 0; i < 18; i++) unit_order[uo++] = i;  /* Rows & Cols */

    int step = 0;
    int safety = 0;
    while (safety++ < 400) {
        int remaining = 0;
        for (int c = 0; c < 81; c++) {
            if (grid[c] == 0) remaining++;
        }
        if (remaining == 0) break;

        int progressed = 0;

        /* 1. Naked Single */
        for (int c = 0; c < 81; c++) {
            if (grid[c] == 0 && popcount9(masks[c]) == 1) {
                int d = __builtin_ctz(masks[c]) + 1;
                place_with_masks(grid, masks, c, d);
                step++;
                fprintf(out, "%2d. Naked Single: R%dC%d = %d\n", step, row_of(c) + 1, col_of(c) + 1, d);
                progressed = 1;
                break;
            }
        }
        if (progressed) continue;

        /* 2. Hidden Single */
        for (int idx = 0; idx < 29 && !progressed; idx++) {
            const Unit *u = &g_units[unit_order[idx]];
            for (int d = 1; d <= 9; d++) {
                unsigned int bit = 1u << (d - 1);
                int already = 0;
                for (int k = 0; k < 9; k++) {
                    if (grid[u->cells[k]] == d) {
                        already = 1;
                        break;
                    }
                }
                if (already) continue;
                int spot = -1;
                int count = 0;
                for (int k = 0; k < 9; k++) {
                    int c = u->cells[k];
                    if (grid[c] == 0 && (masks[c] & bit)) {
                        spot = c;
                        count++;
                    }
                }
                if (count == 1) {
                    place_with_masks(grid, masks, spot, d);
                    step++;
                    fprintf(out, "%2d. Hidden Single (%s): R%dC%d = %d\n",
                            step, u->label, row_of(spot) + 1, col_of(spot) + 1, d);
                    progressed = 1;
                    break;
                }
            }
        }
        if (progressed) continue;

        /* 3. Pointing Claim (box/diag -> another unit) */
        int claim_sources[11];
        int cs = 0;
        for (int i = 18; i < 29; i++) claim_sources[cs++] = i;

        for (int si = 0; si < cs && !progressed; si++) {
            const Unit *src = &g_units[claim_sources[si]];
            for (int d = 1; d <= 9 && !progressed; d++) {
                unsigned int bit = 1u << (d - 1);
                int already = 0;
                for (int k = 0; k < 9; k++) {
                    if (grid[src->cells[k]] == d) { already = 1; break; }
                }
                if (already) continue;
                int spots[9];
                int scount = 0;
                for (int k = 0; k < 9; k++) {
                    int c = src->cells[k];
                    if (grid[c] == 0 && (masks[c] & bit)) spots[scount++] = c;
                }
                if (scount < 2 || scount > 3) continue;

                for (int ti = 0; ti < 29; ti++) {
                    if (ti == claim_sources[si]) continue;
                    const Unit *dst = &g_units[ti];
                    int all_in = 1;
                    for (int k = 0; k < scount; k++) {
                        if (!unit_contains(dst, spots[k])) { all_in = 0; break; }
                    }
                    if (!all_in) continue;

                    int elim_count = 0;
                    for (int k = 0; k < 9; k++) {
                        int c = dst->cells[k];
                        if (grid[c] != 0 || !(masks[c] & bit)) continue;
                        int is_spot = 0;
                        for (int m = 0; m < scount; m++) {
                            if (spots[m] == c) { is_spot = 1; break; }
                        }
                        if (!is_spot) {
                            masks[c] &= ~bit;
                            elim_count++;
                        }
                    }
                    if (elim_count > 0) {
                        step++;
                        fprintf(out, "%2d. Pointing Claim (%s -> %s): eliminated %d from %d cell(s)\n",
                                step, src->short_label, dst->short_label, d, elim_count);
                        progressed = 1;
                        break;
                    }
                }
            }
        }
        if (progressed) continue;

        /* 4. Naked Pair */
        for (int ui = 0; ui < 29 && !progressed; ui++) {
            const Unit *u = &g_units[ui];
            int pairs[9];
            int pcount = 0;
            for (int k = 0; k < 9; k++) {
                int c = u->cells[k];
                if (grid[c] == 0 && popcount9(masks[c]) == 2) pairs[pcount++] = c;
            }
            for (int i = 0; i < pcount && !progressed; i++) {
                for (int j = i + 1; j < pcount && !progressed; j++) {
                    int c1 = pairs[i];
                    int c2 = pairs[j];
                    if (masks[c1] != masks[c2]) continue;
                    unsigned int pm = masks[c1];
                    int elim_count = 0;
                    for (int k = 0; k < 9; k++) {
                        int other = u->cells[k];
                        if (other == c1 || other == c2 || grid[other] != 0) continue;
                        if (masks[other] & pm) {
                            masks[other] &= ~pm;
                            elim_count++;
                        }
                    }
                    if (elim_count > 0) {
                        char cbuf[32];
                        format_candidates(pm, cbuf, sizeof(cbuf));
                        step++;
                        fprintf(out, "%2d. Naked Pair (%s): R%dC%d & R%dC%d {%s}, pruned %d cell(s)\n",
                                step, u->label, row_of(c1) + 1, col_of(c1) + 1,
                                row_of(c2) + 1, col_of(c2) + 1, cbuf, elim_count);
                        progressed = 1;
                    }
                }
            }
        }
        if (progressed) continue;

        /* 5. Guided Guess fallback */
        int best_cell = -1;
        int best_cnt = 10;
        for (int c = 0; c < 81; c++) {
            if (grid[c] != 0) continue;
            int cnt = popcount9(masks[c]);
            if (cnt > 0 && cnt < best_cnt) {
                best_cnt = cnt;
                best_cell = c;
            }
        }
        if (best_cell == -1) break;
        char cbuf[32];
        format_candidates(masks[best_cell], cbuf, sizeof(cbuf));
        int d = ref_solution[best_cell];
        place_with_masks(grid, masks, best_cell, d);
        step++;
        fprintf(out, "%2d. Guided Guess: R%dC%d = %d (from {%s})\n",
                step, row_of(best_cell) + 1, col_of(best_cell) + 1, d, cbuf);
    }
}

/* ---- Verified Presets ---- */

static const char *get_preset_string(const char *name) {
    if (strcmp(name, "easy") == 0) {
        return ".5.23....32..74...7...95.24.39.12..6.........5..94.28.27.46...5...58..42....21.7.";
    } else if (strcmp(name, "medium") == 0) {
        return "47.9.58...5.......9.1.6.27.893..........9..........927.85.1.7.2.......8...27.9.56";
    } else if (strcmp(name, "hard") == 0) {
        return "..6..........8.6...5....93.517....2.6..2.7..4.4....798.61....7...5.9..........1..";
    } else if (strcmp(name, "expert") == 0) {
        return "..3.9..7.........9.1........8..4..1.3.58.67.2.2..3..8........2.6.........9..7.5..";
    }
    return NULL;
}

/* ---- Unique Symmetric Puzzle Generator ---- */

static int generate_puzzle(const char *difficulty, int out_puzzle[81], int out_solution[81]) {
    int target = 29;
    if (strcmp(difficulty, "easy") == 0) target = 34;
    else if (strcmp(difficulty, "medium") == 0) target = 29;
    else if (strcmp(difficulty, "hard") == 0) target = 25;
    else if (strcmp(difficulty, "expert") == 0) target = 22;
    else return 0;

    seed_rng_once();

    int empty[81] = {0};
    Board full;
    if (find_solutions(empty, &full, 1, 1, 150000) < 1) return 0;

    memcpy(out_solution, full.grid, sizeof(full.grid));
    memcpy(out_puzzle, full.grid, sizeof(full.grid));

    int order[41];
    for (int i = 0; i <= 40; i++) order[i] = i;
    for (int i = 40; i > 0; i--) {
        int j = rand() % (i + 1);
        int tmp = order[i];
        order[i] = order[j];
        order[j] = tmp;
    }

    int clues = 81;
    Board check[2];
    for (int i = 0; i <= 40 && clues > target; i++) {
        int a = order[i];
        int b = 80 - a;
        if (out_puzzle[a] == 0 && out_puzzle[b] == 0) continue;
        int remove_cnt = (a == b) ? 1 : 2;
        if (clues - remove_cnt < target - 1) continue;

        int pa = out_puzzle[a];
        int pb = out_puzzle[b];
        out_puzzle[a] = 0;
        out_puzzle[b] = 0;

        int found = find_solutions(out_puzzle, check, 2, 0, 60000);
        if (found == 1) {
            clues -= remove_cnt;
        } else {
            out_puzzle[a] = pa;
            out_puzzle[b] = pb;
        }
    }

    return 1;
}

/* ---- IO Helpers ---- */

static char *read_stream_all(FILE *fp) {
    size_t cap = 1024;
    size_t len = 0;
    char *buf = malloc(cap);
    if (!buf) return NULL;
    int ch;
    while ((ch = fgetc(fp)) != EOF) {
        if (len + 2 > cap) {
            cap *= 2;
            char *next = realloc(buf, cap);
            if (!next) {
                free(buf);
                return NULL;
            }
            buf = next;
        }
        buf[len++] = (char)ch;
    }
    buf[len] = '\0';
    return buf;
}

static void print_usage(const char *prog, FILE *out) {
    fprintf(out,
            "Sudoku X Solver (x86_64 Linux CLI)\n"
            "\n"
            "Usage:\n"
            "  %s [options] [puzzle_string]\n"
            "\n"
            "Input (pick one):\n"
            "  <puzzle_string>            81-character puzzle (1-9, '.' or '0' for blanks)\n"
            "  -f, --file <path>          Read puzzle (81-char or ASCII grid) from file\n"
            "  -p, --preset <level>       Load preset: easy, medium, hard, expert\n"
            "  -g, --generate <level>     Generate a fresh unique Sudoku X puzzle\n"
            "  (stdin)                    Pipe any 81-char or ASCII grid into stdin\n"
            "\n"
            "Options:\n"
            "  -s, --steps                Show logical step-by-step walkthrough\n"
            "  -a, --all [N]              Find and print up to N solutions (default: 10)\n"
            "  -l, --line                 Print compact 81-char output only\n"
            "  -i, --interactive          Launch interactive prompt\n"
            "  -h, --help                 Show this help message\n"
            "\n"
            "Examples:\n"
            "  %s --preset medium\n"
            "  %s --preset easy --steps\n"
            "  %s --generate hard --line\n"
            "  echo '.5.23....32..74...7...95.24.39.12..6.........5..94.28.27.46...5...58..42....21.7.' | %s\n",
            prog, prog, prog, prog, prog);
}

static int run_solve(const int puzzle[81], int show_steps, int max_solutions, int line_only) {
    if (find_conflicts(puzzle, 0, stderr) > 0) {
        find_conflicts(puzzle, 1, stderr);
        return 1;
    }

    int limit = max_solutions > 1 ? max_solutions : 2;
    if (limit > MAX_SOLUTIONS_CAP) limit = MAX_SOLUTIONS_CAP;

    Board *sols = malloc((size_t)limit * sizeof(Board));
    if (!sols) {
        fputs("Error: out of memory.\n", stderr);
        return 1;
    }

    struct timespec t0, t1;
    clock_gettime(CLOCK_MONOTONIC, &t0);
    int found = find_solutions(puzzle, sols, limit, 0, 500000);
    clock_gettime(CLOCK_MONOTONIC, &t1);
    double elapsed_ms = (double)(t1.tv_sec - t0.tv_sec) * 1000.0 + (double)(t1.tv_nsec - t0.tv_nsec) / 1e6;

    if (found == 0) {
        fputs("No solution exists for this Sudoku X puzzle.\n", stderr);
        free(sols);
        return 2;
    }

    if (line_only) {
        int to_print = max_solutions > 1 ? found : 1;
        for (int i = 0; i < to_print; i++) {
            print_line_grid(sols[i].grid, stdout);
        }
        free(sols);
        return 0;
    }

    if (max_solutions > 1) {
        printf("Found %d%s solution(s) in %.2f ms:\n\n", found, found >= limit ? "+" : "", elapsed_ms);
        for (int i = 0; i < found; i++) {
            printf("Solution %d:\n", i + 1);
            print_ascii_grid(sols[i].grid, stdout);
            printf("Line: ");
            print_line_grid(sols[i].grid, stdout);
            if (i + 1 < found) putchar('\n');
        }
    } else {
        printf("Input (%d clues):\n", count_clues(puzzle));
        print_ascii_grid(puzzle, stdout);
        putchar('\n');
        if (show_steps) {
            puts("Step-by-step walkthrough:");
            print_step_walkthrough(puzzle, sols[0].grid, stdout);
            putchar('\n');
        }
        printf("Solution (%s, %.2f ms):\n",
               found == 1 ? "unique solution" : "multiple solutions (2+)",
               elapsed_ms);
        print_ascii_grid(sols[0].grid, stdout);
        printf("Line: ");
        print_line_grid(sols[0].grid, stdout);
    }

    free(sols);
    return 0;
}

static int run_interactive(void) {
    char line[512];
    puts("Sudoku X Solver (interactive mode)");
    puts("Paste an 81-char puzzle, or type: preset <easy|medium|hard|expert>, gen <level>, steps <puzzle>, quit");
    for (;;) {
        fputs("\nsudoku-x> ", stdout);
        fflush(stdout);
        if (!fgets(line, sizeof(line), stdin)) break;

        size_t len = strlen(line);
        while (len > 0 && (line[len - 1] == '\n' || line[len - 1] == '\r' || isspace((unsigned char)line[len - 1]))) {
            line[--len] = '\0';
        }
        char *cmd = line;
        while (*cmd && isspace((unsigned char)*cmd)) cmd++;
        if (*cmd == '\0') continue;

        if (strcmp(cmd, "quit") == 0 || strcmp(cmd, "exit") == 0 || strcmp(cmd, "q") == 0) {
            break;
        }
        if (strcmp(cmd, "help") == 0) {
            puts("Commands: preset <easy|medium|hard|expert>, gen <level>, steps <puzzle>, <81-char puzzle>, quit");
            continue;
        }
        if (strncmp(cmd, "preset ", 7) == 0) {
            const char *ps = get_preset_string(cmd + 7);
            if (!ps) {
                puts("Unknown preset. Use: easy, medium, hard, or expert.");
                continue;
            }
            int g[81];
            parse_puzzle_string(ps, g);
            run_solve(g, 0, 1, 0);
            continue;
        }
        if (strncmp(cmd, "gen ", 4) == 0 || strncmp(cmd, "generate ", 9) == 0) {
            const char *lvl = (cmd[1] == 'e' && cmd[2] == 'n' && cmd[3] == ' ') ? cmd + 4 : cmd + 9;
            int p[81], s[81];
            if (!generate_puzzle(lvl, p, s)) {
                puts("Unknown difficulty. Use: easy, medium, hard, or expert.");
                continue;
            }
            printf("Generated %s (%d clues):\n", lvl, count_clues(p));
            print_ascii_grid(p, stdout);
            printf("Line: ");
            print_line_grid(p, stdout);
            continue;
        }
        int steps = 0;
        if (strncmp(cmd, "steps ", 6) == 0) {
            steps = 1;
            cmd += 6;
        }
        int g[81];
        if (!parse_puzzle_string(cmd, g)) {
            puts("Invalid input. Enter 81 cells (1-9 and '.' or '0' for blanks), or type 'help'.");
            continue;
        }
        run_solve(g, steps, 1, 0);
    }
    return 0;
}

int main(int argc, char **argv) {
    init_units_and_peers();

    const char *puzzle_arg = NULL;
    const char *file_path = NULL;
    const char *preset_name = NULL;
    const char *gen_level = NULL;
    int show_steps = 0;
    int max_solutions = 1;
    int line_only = 0;
    int interactive = 0;

    for (int i = 1; i < argc; i++) {
        const char *arg = argv[i];
        if (strcmp(arg, "-h") == 0 || strcmp(arg, "--help") == 0) {
            print_usage(argv[0], stdout);
            return 0;
        } else if (strcmp(arg, "-s") == 0 || strcmp(arg, "--steps") == 0) {
            show_steps = 1;
        } else if (strcmp(arg, "-l") == 0 || strcmp(arg, "--line") == 0) {
            line_only = 1;
        } else if (strcmp(arg, "-i") == 0 || strcmp(arg, "--interactive") == 0) {
            interactive = 1;
        } else if (strcmp(arg, "-a") == 0 || strcmp(arg, "--all") == 0) {
            max_solutions = 10;
            if (i + 1 < argc && isdigit((unsigned char)argv[i + 1][0]) && strlen(argv[i + 1]) <= 3) {
                max_solutions = atoi(argv[++i]);
                if (max_solutions < 1) max_solutions = 1;
                if (max_solutions > MAX_SOLUTIONS_CAP) max_solutions = MAX_SOLUTIONS_CAP;
            }
        } else if ((strcmp(arg, "-f") == 0 || strcmp(arg, "--file") == 0) && i + 1 < argc) {
            file_path = argv[++i];
        } else if ((strcmp(arg, "-p") == 0 || strcmp(arg, "--preset") == 0) && i + 1 < argc) {
            preset_name = argv[++i];
        } else if ((strcmp(arg, "-g") == 0 || strcmp(arg, "--generate") == 0) && i + 1 < argc) {
            gen_level = argv[++i];
        } else if (arg[0] == '-' && arg[1] != '\0') {
            fprintf(stderr, "Unknown option: %s\n", arg);
            print_usage(argv[0], stderr);
            return 3;
        } else {
            puzzle_arg = arg;
        }
    }

    if (interactive) {
        return run_interactive();
    }

    if (gen_level) {
        int p[81], s[81];
        if (!generate_puzzle(gen_level, p, s)) {
            fprintf(stderr, "Invalid difficulty '%s'. Use easy, medium, hard, or expert.\n", gen_level);
            return 3;
        }
        if (line_only) {
            print_line_grid(p, stdout);
            return 0;
        }
        printf("Generated %s Sudoku X (%d clues):\n", gen_level, count_clues(p));
        print_ascii_grid(p, stdout);
        printf("Line: ");
        print_line_grid(p, stdout);
        if (show_steps) {
            putchar('\n');
            puts("Step-by-step walkthrough:");
            print_step_walkthrough(p, s, stdout);
            putchar('\n');
            puts("Solution:");
            print_ascii_grid(s, stdout);
        }
        return 0;
    }

    int puzzle[81];
    if (preset_name) {
        const char *ps = get_preset_string(preset_name);
        if (!ps) {
            fprintf(stderr, "Unknown preset '%s'. Use easy, medium, hard, or expert.\n", preset_name);
            return 3;
        }
        parse_puzzle_string(ps, puzzle);
        return run_solve(puzzle, show_steps, max_solutions, line_only);
    }

    if (file_path) {
        FILE *fp = fopen(file_path, "r");
        if (!fp) {
            fprintf(stderr, "Could not open file: %s\n", file_path);
            return 3;
        }
        char *contents = read_stream_all(fp);
        fclose(fp);
        if (!contents || !parse_puzzle_string(contents, puzzle)) {
            fprintf(stderr, "File '%s' does not contain a valid 81-cell Sudoku X grid.\n", file_path);
            free(contents);
            return 3;
        }
        free(contents);
        return run_solve(puzzle, show_steps, max_solutions, line_only);
    }

    if (puzzle_arg) {
        if (!parse_puzzle_string(puzzle_arg, puzzle)) {
            fputs("Error: puzzle must contain exactly 81 cells (1-9, '.' or '0' for blanks).\n", stderr);
            return 3;
        }
        return run_solve(puzzle, show_steps, max_solutions, line_only);
    }

    if (!isatty(STDIN_FILENO)) {
        char *contents = read_stream_all(stdin);
        if (!contents || !parse_puzzle_string(contents, puzzle)) {
            fputs("Error: stdin does not contain a valid 81-cell Sudoku X grid.\n", stderr);
            free(contents);
            return 3;
        }
        free(contents);
        return run_solve(puzzle, show_steps, max_solutions, line_only);
    }

    return run_interactive();
}
