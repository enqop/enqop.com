import type { CardId } from "./checks";

export interface Area {
  id: string;
  name: string;
  text: string;
  /** Where in the valley somebody can check it. */
  proof: { card: CardId; name: string };
}

/** What Enrique has worked on, one block each. Every block points at something that shows it. */
export const areas = [
  {
    id: "ai",
    name: "AI and computer science",
    text: "A computer science degree with a specialisation in artificial intelligence.",
    proof: { card: "geoscan", name: "GeoScan" },
  },
  {
    id: "frontend",
    name: "Frontend",
    text: "Interfaces in React, Vue and Angular, and a design system.",
    proof: { card: "livery", name: "Livery" },
  },
  {
    id: "backend",
    name: "Backend and cloud",
    text: "APIs, databases, infrastructure and deployments.",
    proof: { card: "wakeful", name: "Wakeful" },
  },
  {
    id: "blockchain",
    name: "Blockchain",
    text: "Smart contracts in Solidity, web3 apps, wallets, NFTs and a faucet.",
    proof: { card: "chain", name: "these nine blocks" },
  },
  {
    id: "search",
    name: "Commerce and search",
    text: "Shopify storefronts, technical SEO, analytics and optimisation.",
    proof: { card: "cabin", name: "About Enrique" },
  },
  {
    id: "learning",
    name: "Learning platforms",
    text: "Teacher booking, scheduling, and simulators for engineers.",
    proof: { card: "antipode", name: "Antipode" },
  },
  {
    id: "mobile",
    name: "Mobile",
    text: "Android and iOS apps, native and cross-platform.",
    proof: { card: "geoscan", name: "GeoScan" },
  },
  {
    id: "talks",
    name: "Talks and training",
    text: "A talk on software engineering best practices, and end-user training.",
    proof: { card: "cabin", name: "About Enrique" },
  },
  {
    id: "agents",
    name: "Autonomous engineering",
    text: "AI agents, orchestration, verification and release controls.",
    proof: { card: "factory", name: "Software Factory" },
  },
] as const satisfies readonly Area[];
export type AreaId = (typeof areas)[number]["id"];

/** What the blocks say. Each of them also holds the hash of the one before it. */
export const record: readonly string[] = areas.map(({ text }) => text);

/** This block with one word changed. Only the language is wrong in it. */
export const forged = {
  index: 3,
  text: "Smart contracts in Python, web3 apps, wallets, NFTs and a faucet.",
} as const;
