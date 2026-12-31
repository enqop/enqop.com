export interface Told {
  title: string;
  text: string;
  /** Why it matters to somebody who builds software. */
  why: string;
  source: string;
  /** How sure the page is, from 0 to 1, and in its own words. */
  sure: number;
  because: string;
}

/** A sample of a morning page. All three are true and can be looked up, and the real page is private. */
export const stories: readonly Told[] = [
  {
    title: "Certificates will expire every 47 days",
    text: "A TLS certificate could be valid for 398 days. The limit is 200 since March 2026, 100 from March 2027, and 47 from March 2029.",
    why: "Manual renewal stops being practical.",
    source: "CA/Browser Forum, ballot SC-081v3",
    sure: 0.98,
    because: "It was voted on, and the dates are fixed.",
  },
  {
    title: "The first post-quantum standards are final",
    text: "NIST published three of them in August 2024: FIPS 203 for exchanging keys, and FIPS 204 and 205 for signatures.",
    why: "Traffic recorded today could be decrypted later, so long-lived secrets come first.",
    source: "NIST, FIPS 203, 204 and 205",
    sure: 0.95,
    because: "The standards are final. The date a quantum computer breaks the old ones is unknown.",
  },
  {
    title: "The moth in the Mark II logbook",
    text: "In 1947, engineers at Harvard found a moth in a relay of the Mark II, and taped it into the logbook.",
    why: "A piece of computing history, for one light story a day.",
    source: "The logbook, now at the Smithsonian",
    sure: 0.8,
    because: "The moth is documented. The term “bug” is older.",
  },
];

/** How a night of reading ends on one page. The numbers belong to the sample. */
export const funnel = [
  { count: 936, text: "headlines read overnight" },
  { count: 60, text: "shortlisted" },
  { count: 3, text: "on the page" },
] as const;

export const question = {
  ask: "From the page you just read: how many days will a certificate be valid from March 2029?",
  answers: ["90 days", "47 days"],
  right: 1,
  yes: "Correct. The real page asks again a few days later, for spaced repetition.",
  no: "Not quite. The answer is in the first story.",
} as const;
