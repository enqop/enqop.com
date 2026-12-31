/** What has to be answered before the valley may go live. Each question is a flagship project, and each has a place. */
export const checks = [
  { id: "zooid", name: "Take the zooid flight" },
  { id: "misbelief", name: "Fix the access control flaw" },
  { id: "feint", name: "Catch the fake request" },
  { id: "vulnt", name: "Scan every repository" },
] as const;
export type CheckId = (typeof checks)[number]["id"];

/** The last one can only be asked when the others have an answer. */
export const last = { id: "factory", name: "Approve the release" } as const;
export const questions = [...checks, last] as const;

/** Every page in the valley, in the order in which the index lists them. */
export const pages = [
  { id: "factory", name: "Software Factory", about: "Autonomous software engineering", group: "Flagship projects" },
  { id: "feint", name: "Feint", about: "Permission reviews for coding agents", group: "Flagship projects" },
  { id: "misbelief", name: "Misbelief", about: "Hands-on security training", group: "Flagship projects" },
  { id: "vulnt", name: "Vulnt", about: "Vulnerability scanning across repositories", group: "Flagship projects" },
  { id: "zooid", name: "zooid", about: "Generative art from GitHub activity", group: "Flagship projects" },
  { id: "livery", name: "Livery", about: "Design system for React", group: "More projects" },
  { id: "geoscan", name: "GeoScan", about: "AI crime forecasting and mobile app", group: "More projects" },
  { id: "dot", name: "Dot", about: "Automated daily briefing", group: "More projects" },
  { id: "wakeful", name: "Wakeful", about: "Site reliability training", group: "More projects" },
  { id: "antipode", name: "Antipode", about: "Cloudflare training", group: "More projects" },
  { id: "arcade", name: "Games", about: "Browser game development", group: "More projects" },
  { id: "downside", name: "Downside", about: "Browser game with a solved opponent", group: "More projects" },
  { id: "meadow", name: "rundiff", about: "Reviewable dependency updates", group: "More projects" },
  { id: "tools", name: "Open-source tools", about: "Developer and agent tooling", group: "More projects" },
  { id: "cabin", name: "About Enrique", about: "Experience and skills", group: "Enrique" },
  { id: "chain", name: "Track record", about: "Nine areas of experience", group: "Enrique" },
  { id: "yard", name: "Outside of work", about: "Sport, chess and puzzles", group: "Enrique" },
  { id: "room", name: "Back Room", about: "Private projects and concepts", group: "Enrique" },
  { id: "making", name: "How this was built", about: "Architecture and rendering", group: "Enrique" },
  { id: "contact", name: "Contact", about: "X, GitHub, YouTube", group: "Enrique" },
] as const satisfies readonly { id: string; name: string; about: string; group: string }[];
export type CardId = (typeof pages)[number]["id"];

export const isCard = (id: string): id is CardId => pages.some((page) => page.id === id);
