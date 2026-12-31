/** What a scan can say about a repository. "unknown" is an answer, too. */
export type Finding = "fine" | "ready" | "blocked" | "person" | "unknown";

export interface Repo {
  name: string;
  finding: Finding;
  /** What is wrong with it, in a few words. */
  what?: string;
}

/** A street of repositories, as everybody has one. None of them is real. */
export const repos: readonly Repo[] = [
  { name: "shop-api", finding: "ready", what: "A package that attackers already use" },
  { name: "portfolio-2019", finding: "fine" },
  { name: "weekend-idea", finding: "ready", what: "An old image library" },
  { name: "chat-bot", finding: "person", what: "A key in the history, from two years ago" },
  { name: "dotfiles", finding: "fine" },
  { name: "invoice-maker", finding: "fine" },
  { name: "mobile-app", finding: "blocked", what: "A fix that breaks the tests" },
  { name: "design-tokens", finding: "fine" },
  { name: "infra", finding: "ready", what: "A workflow that anybody can start" },
  { name: "hackathon", finding: "fine" },
  { name: "playground", finding: "unknown", what: "It wouldn’t open" },
  { name: "blog", finding: "fine" },
  { name: "the-one-you-forgot", finding: "ready", what: "Nobody has looked here since 2021" },
  { name: "sdk", finding: "fine" },
];
export const count = (finding: Finding) => repos.filter((repo) => repo.finding === finding).length;

/** An update that a bot has opened, and what came out of merging it in a copy. All of them are made up. */
export interface Update {
  repo: string;
  change: string;
  state: "ready" | "blocked" | "unknown";
  why: string;
}
export const updates: readonly Update[] = [
  { repo: "shop-api", change: "auth-lite 3.1 → 3.4", state: "ready", why: "Closes a hole that attackers already use" },
  { repo: "weekend-idea", change: "image-kit 1.8 → 2.0", state: "ready", why: "Closes 2, and the tests pass" },
  { repo: "infra", change: "deploy.yml", state: "ready", why: "A stranger can’t start it any more" },
  { repo: "the-one-you-forgot", change: "6 packages", state: "ready", why: "Closes 9, and nothing else changes" },
  { repo: "mobile-app", change: "map-view 4 → 5", state: "blocked", why: "3 tests fail after the merge" },
  { repo: "playground", change: "Not checked", state: "unknown", why: "The repository wouldn’t open" },
];

/** Known holes on each of the last ten days: critical, high, medium, low. */
export const days: readonly (readonly [critical: number, high: number, medium: number, low: number])[] = [
  [1, 4, 7, 5],
  [1, 4, 7, 5],
  [1, 5, 7, 6],
  [2, 5, 8, 6],
  [2, 5, 8, 6],
  [2, 6, 8, 7],
  [2, 6, 9, 7],
  [3, 6, 9, 7],
  [3, 7, 9, 7],
  [3, 7, 10, 8],
];
/** What is left on the last day, once everything that was ready is merged. */
export const after = [0, 2, 3, 3] as const;
export const levels = ["Critical", "High", "Medium", "Low"] as const;

export const code = [
  { where: "shop-api/src/search.ts:41", what: "Builds a database query out of what somebody typed" },
  { where: "invoice-maker/pdf.js:12", what: "Opens any file whose name is in the address" },
] as const;
export const key = { where: "chat-bot, in a commit from two years ago", what: "pay_live_••••••••••••7f2c" } as const;
