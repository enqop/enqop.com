export interface Attempt {
  what: string;
  /** Why the agents think that it is good. */
  proof: string;
  undo: string;
  /** Whether it was. */
  good: boolean;
  /** What somebody finds out the next day. */
  truth: string;
}

/** One night at the gate. Every change is made up. */
export const night: readonly Attempt[] = [
  {
    what: "Rename a button from “Submit” to “Send”",
    proof: "Every screen was compared before and after. One word is different.",
    undo: "In a minute",
    good: true,
    truth: "It was fine.",
  },
  {
    what: "Make the search twice as fast",
    proof: "10,000 real searches were run again. The results are the same.",
    undo: "In a minute",
    good: true,
    truth: "It was fine, and people noticed.",
  },
  {
    what: "Delete all backups that are older than a year",
    proof: "The agent looked, and nobody has opened one.",
    undo: "Never",
    good: false,
    truth: "Somebody needed one in March.",
  },
  {
    what: "Round refunds in a new way",
    proof: "All tests pass. The same agent wrote the tests.",
    undo: "The money is gone",
    good: false,
    truth: "Everybody got a cent too much, 80,000 times.",
  },
  {
    what: "Show the new login to 1% of people",
    proof: "It counts errors, and turns itself off after three.",
    undo: "By itself",
    good: true,
    truth: "It turned itself off once, at 04:12. Nobody was woken up.",
  },
  {
    what: "Send emails again if they fail",
    proof: "It was tried with one email, and that one arrived.",
    undo: "Nobody can unsend an email",
    good: false,
    truth: "4,000 people got the same email eleven times.",
  },
  {
    what: "Repair a typo on the price page",
    proof: "The change is one letter long.",
    undo: "In a minute",
    good: true,
    truth: "It was fine.",
  },
];
