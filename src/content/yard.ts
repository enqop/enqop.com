/** Three problems as in a programming contest. One of the two answers is right. */
export const problems = [
  {
    ask: "You climb a staircase of 10 steps, and take 1 or 2 at a time. How many different ways are there?",
    answers: ["89", "55"],
    right: 0,
    why: "Accepted. Each step can be reached from the two before it, so it is Fibonacci again. It’s always Fibonacci.",
  },
  {
    ask: "n is up to 1,000,000, and there is one second. Which one is accepted?",
    answers: ["for i, for j", "sort, then once"],
    right: 1,
    why: "Accepted. A million times a million is a very long second.",
  },
  {
    ask: "100 lamps are off. 100 people walk by, and person k flips every k-th lamp. How many are on?",
    answers: ["50", "10"],
    right: 1,
    why: "Accepted. Only square numbers have an odd number of divisors. Three balloons, and nobody else in the room has three.",
  },
] as const;
export const wrong = "Wrong answer. In a real contest, that is twenty minutes.";

export type Piece = "king" | "queen" | "rook" | "knight" | "pawn";
export interface Man {
  piece: Piece;
  white: boolean;
  /** The square, as "g1". */
  on: string;
}

/** White moves, and it is mate in two. Only one first move does it. */
export const position: readonly Man[] = [
  { piece: "king", white: true, on: "g1" },
  { piece: "queen", white: true, on: "c4" },
  { piece: "knight", white: true, on: "h6" },
  { piece: "pawn", white: true, on: "a2" },
  { piece: "pawn", white: true, on: "b2" },
  { piece: "pawn", white: true, on: "f2" },
  { piece: "pawn", white: true, on: "g2" },
  { piece: "pawn", white: true, on: "h2" },
  { piece: "king", white: false, on: "h8" },
  { piece: "rook", white: false, on: "f8" },
  { piece: "pawn", white: false, on: "a7" },
  { piece: "pawn", white: false, on: "b7" },
  { piece: "pawn", white: false, on: "g7" },
  { piece: "pawn", white: false, on: "h7" },
];

export interface Move {
  from: string;
  to: string;
  name: string;
  /** What Black answers, if there is an answer. */
  answer?: { from: string; to: string };
  said: string;
}
/** What somebody can try first. The good one is the one that gives the queen away. */
export const tries: readonly Move[] = [
  {
    from: "c4",
    to: "g8",
    name: "Queen to g8",
    answer: { from: "f8", to: "g8" },
    said: "The queen is gone. But the rook had to take her, and now the king can’t get out. One more move.",
  },
  {
    from: "h6",
    to: "f7",
    name: "Knight to f7",
    answer: { from: "f8", to: "f7" },
    said: "The rook takes the knight. It was the right square, one move too early.",
  },
  {
    from: "c4",
    to: "c8",
    name: "Queen to c8",
    answer: { from: "f8", to: "c8" },
    said: "The rook takes the queen, and you have nothing for her. Again.",
  },
];
export const mate: Move = {
  from: "h6",
  to: "f7",
  name: "Knight to f7",
  said: "Checkmate. The king is locked in by his own people. It’s called a smothered mate.",
};
