export interface Kept {
  name: string;
  text: string;
}

/** What hangs in the red room. Each of them is a kind of work, and none of them names a customer. */
export const kept: readonly Kept[] = [
  { name: "Learning platforms", text: "Lessons, teacher booking, calendars and scheduling." },
  { name: "Blockchain", text: "Smart contracts, web3 apps, wallets, NFTs and a faucet." },
  { name: "Mobile apps", text: "Android and iOS, native and cross-platform." },
  { name: "Commerce", text: "Shopify storefronts, technical SEO and analytics." },
  { name: "Product ideas", text: "Concepts in research and prototyping." },
];

export const room = {
  hello: [
    "This is the Back Room.",
    "It represents Enrique’s private catalogue of apps, games, courses and product concepts.",
  ],
  sit: "Several projects in the valley started in this catalogue.",
} as const;
