/** What has to be answered before the valley may go live. Each question is a flagship project, and each has a place. */
export const checks = [
  { id: "zooid", name: "Will anybody care?" },
  { id: "misbelief", name: "What do we believe that isn’t true?" },
  { id: "feint", name: "Does anybody still read before they say yes?" },
  { id: "vulnt", name: "What is already broken?" },
] as const;
export type CheckId = (typeof checks)[number]["id"];

/** The last one can only be asked when the others have an answer. */
export const last = { id: "factory", name: "What may go live without me?" } as const;
export const questions = [...checks, last] as const;

/** Every page in the valley, in the order in which the index lists them. */
export const pages = [
  { id: "factory", name: "Software Factory", about: "Autonomous software engineering", group: "Flagship projects" },
  { id: "feint", name: "Feint", about: "Human oversight of coding agents", group: "Flagship projects" },
  { id: "misbelief", name: "Misbelief", about: "Interactive cybersecurity learning", group: "Flagship projects" },
  { id: "vulnt", name: "Vulnt", about: "Security across every repository", group: "Flagship projects" },
  { id: "zooid", name: "zooid", about: "A creature that lives in a repository", group: "Flagship projects" },
  { id: "livery", name: "Livery", about: "Design system for React", group: "More projects" },
  { id: "geoscan", name: "GeoScan", about: "AI crime forecasting, with a mobile app", group: "More projects" },
  { id: "dot", name: "Dot", about: "A personal daily briefing", group: "More projects" },
  { id: "wakeful", name: "Wakeful", about: "Reliability and incident training", group: "More projects" },
  { id: "antipode", name: "Antipode", about: "Cloudflare, by building on it", group: "More projects" },
  { id: "arcade", name: "Games", about: "Game design and engineering", group: "More projects" },
  { id: "meadow", name: "rundiff", about: "Dependency updates you can review", group: "More projects" },
  { id: "tools", name: "Open-source tools", about: "For developers and their agents", group: "More projects" },
  { id: "cabin", name: "About Enrique", about: "Experience and skills", group: "Enrique" },
  { id: "chain", name: "Track record", about: "Nine areas of work, on nine blocks", group: "Enrique" },
  { id: "yard", name: "Outside of work", about: "Marathons, chess, basketball", group: "Enrique" },
  { id: "room", name: "Back Room", about: "Where projects begin", group: "Enrique" },
  { id: "making", name: "How this was built", about: "The engineering of this valley", group: "Enrique" },
  { id: "contact", name: "Contact", about: "X, GitHub, YouTube", group: "Enrique" },
] as const satisfies readonly { id: string; name: string; about: string; group: string }[];
export type CardId = (typeof pages)[number]["id"];

export const isCard = (id: string): id is CardId => pages.some((page) => page.id === id);
