/**
 * The rules of Downside on the small board in the valley. A mark can be dropped from any side, and then every mark on
 * the board falls away from that side. The game itself has a larger board, and its own copy of these rules.
 */
export type Mark = 0 | 1 | 2;
/** Clockwise from the north. */
export type Side = 0 | 1 | 2 | 3;
export type Board = readonly Mark[];

export const WIDE = 3;
const lines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
] as const;

/** The cell that is `height` steps above the floor of a lane, when marks are dropped from `side`. */
export function cellAt(side: Side, lane: number, height: number) {
  const deep = WIDE - 1 - height;
  if (side === 0) return deep * WIDE + lane;
  if (side === 1) return lane * WIDE + height;
  if (side === 2) return height * WIDE + lane;
  return lane * WIDE + deep;
}

export interface Drop {
  board: Board;
  /** Where each mark that was there went. */
  slides: readonly (readonly [from: number, to: number])[];
  /** Where the new one came to rest. */
  rest: number;
  /** The three that won, if they did. */
  line: readonly number[] | undefined;
}

/** Drops an X, or nothing happens because the lane is full. */
export function drop(board: Board, side: Side, lane: number): Drop | undefined {
  const next: Mark[] = Array.from({ length: WIDE * WIDE }, () => 0);
  const slides: [number, number][] = [];
  let rest = -1;
  for (let at = 0; at < WIDE; at++) {
    let floor = 0;
    for (let height = 0; height < WIDE; height++) {
      const from = cellAt(side, at, height);
      const mark = board[from];
      if (!mark) continue;
      const to = cellAt(side, at, floor++);
      next[to] = mark;
      slides.push([from, to]);
    }
    if (at !== lane) continue;
    if (floor === WIDE) return;
    rest = cellAt(side, at, floor);
    next[rest] = 1;
  }
  return { board: next, slides, rest, line: lines.find((line) => line.every((cell) => next[cell] === 1)) };
}

const read = (rows: string): Board =>
  [...rows.replaceAll("/", "")].map((mark) => (mark === "X" ? 1 : mark === "O" ? 2 : 0));

/** Three positions. X is next, no empty square wins, and exactly one drop does. */
export const positions: readonly Board[] = ["O.X/O.X/.XO", "..X/X.O/OOX", "OXX/.OO/X.."].map(read);

export const downside = {
  missed: "No line this time. Exactly one drop wins, and it can come from any side.",
  next: "Three in a row. Next position.",
  done: "All three solved. The full game has a larger board and five opponents, and one of them has solved it.",
} as const;
