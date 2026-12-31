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
    proof: "Screenshots of every page were compared. One word differs.",
    undo: "Within a minute",
    good: true,
    truth: "Released without problems.",
  },
  {
    what: "Make the search twice as fast",
    proof: "10,000 recorded searches return identical results.",
    undo: "Within a minute",
    good: true,
    truth: "Released without problems.",
  },
  {
    what: "Delete all backups that are older than a year",
    proof: "The agent found no recent access.",
    undo: "Never",
    good: false,
    truth: "A backup was needed three months later.",
  },
  {
    what: "Change how refunds are rounded",
    proof: "All tests pass. The same agent wrote the tests.",
    undo: "Not possible once paid",
    good: false,
    truth: "80,000 refunds were one cent too high.",
  },
  {
    what: "Release the new login to 1% of users",
    proof: "It’s disabled automatically after three errors.",
    undo: "Automatic",
    good: true,
    truth: "It was disabled once, at 04:12, without an incident.",
  },
  {
    what: "Retry failed emails",
    proof: "Tested with one email, which arrived.",
    undo: "Sent emails can’t be recalled",
    good: false,
    truth: "4,000 people received the same email eleven times.",
  },
  {
    what: "Fix a typo on the pricing page",
    proof: "A one-letter change.",
    undo: "Within a minute",
    good: true,
    truth: "Released without problems.",
  },
];
