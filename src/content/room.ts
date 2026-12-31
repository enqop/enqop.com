export interface Kept {
  name: string;
  text: string;
}

/** What hangs in the red room. Each of them is a kind of work, and none of them names a customer. */
export const kept: readonly Kept[] = [
  { name: "Learning platforms", text: "Teachers, lessons, calendars and bookings." },
  { name: "Blockchain", text: "Smart contracts, NFTs, blockchain games, and a faucet on Solana." },
  { name: "Mobile apps", text: "Android and iOS, native and cross-platform." },
  { name: "Commerce", text: "Shopify storefronts, and the search and analytics around them." },
  { name: "Product ideas", text: "Who needs it, what it replaces, and what it would take to build." },
];

export const room = {
  hello: [
    "You found the Back Room. It isn’t on the signpost.",
    "The real one is private. It’s where Enrique keeps apps, games, courses and ideas while they take shape.",
  ],
  sit: "Several of the projects out in the valley started in a room like this.",
} as const;
