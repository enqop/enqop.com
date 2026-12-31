/** What is hidden in the valley. Each of them is a true thing about Enrique, or about how the valley is kept. */
export const finds = [
  {
    id: "bench",
    name: "The bench",
    hint: "Agents are building something on the hill. Come back when they are done, and use it.",
    told: "Three agents wrote the spec, built it and checked it. One of them sent a part back.",
  },
  {
    id: "lamp",
    name: "The lamp",
    hint: "Put a lamp out, and wait.",
    told: "It is noticed, repaired, and checked by somebody other than the one who repaired it.",
  },
  {
    id: "hoop",
    name: "A basket",
    hint: "In the yard. Let go of the ball at the top of a jump.",
    told: "I play basketball.",
  },
  {
    id: "boards",
    name: "Three boards",
    hint: "In the yard. Hit each of them once.",
    told: "I practised Taekwondo.",
  },
  {
    id: "chess",
    name: "Mate in two",
    hint: "In the yard. White has a strong move that looks like a mistake.",
    told: "I’ve played in chess tournaments.",
  },
  {
    id: "balloons",
    name: "Three balloons",
    hint: "In the yard. At a programming contest, you get one for every problem you solve.",
    told: "I competed in programming contests in college.",
  },
  {
    id: "lap",
    name: "One lap",
    hint: "Run through the arch on the shore, and all the way around the lake.",
    told: "I run marathons.",
  },
  {
    id: "bear",
    name: "The honey",
    hint: "At the games. The bear always lies, which is all you need to know.",
    told: "I enjoy puzzle games, and designing them.",
  },
  {
    id: "dominoes",
    name: "The last domino",
    hint: "At the games. Start with the smallest one.",
    told: "Each domino can push one that is half as big again.",
  },
  {
    id: "dot",
    name: "The question",
    hint: "Make today’s page in the north, read it, and answer the question at the end.",
    told: "I built Dot to keep up with technology in a few minutes a day.",
  },
  {
    id: "room",
    name: "The red room",
    hint: "Red lanterns hang in the forest in the east.",
    told: "This is where I keep ideas and early versions until they are ready.",
  },
  {
    id: "stone",
    name: "The changed block",
    hint: "Below the cabin. One of the nine blocks was changed, and its hash gives it away.",
    told: "It said that I had never written a smart contract. I have, in Solidity.",
  },
] as const;
export type FindId = (typeof finds)[number]["id"];
