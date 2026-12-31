/** What is hidden in the valley. Each of them is a true thing about Enrique, or about how the valley is kept. */
export const finds = [
  {
    id: "bench",
    name: "The bench",
    hint: "Agents are building something on the hill. Use it once it’s finished.",
    told: "Three agents specified, built and reviewed it.",
  },
  {
    id: "lamp",
    name: "The lamp",
    hint: "Break a lamp, and wait.",
    told: "The fault is detected, repaired and independently reviewed.",
  },
  {
    id: "hoop",
    name: "A basket",
    hint: "In the yard. Let go of the ball at the top of a jump.",
    told: "Enrique plays basketball.",
  },
  {
    id: "boards",
    name: "Three boards",
    hint: "In the yard. Hit each of them once.",
    told: "Enrique has practised Taekwondo.",
  },
  {
    id: "chess",
    name: "Mate in two",
    hint: "In the yard. White to move, with a queen sacrifice.",
    told: "Enrique has played in chess tournaments.",
  },
  {
    id: "balloons",
    name: "Three balloons",
    hint: "In the yard. Programming contests award one for each solved problem.",
    told: "Enrique competed in programming contests in college.",
  },
  {
    id: "lap",
    name: "One lap",
    hint: "Run through the arch on the shore, and all the way around the lake.",
    told: "Enrique runs marathons.",
  },
  {
    id: "bear",
    name: "The honey",
    hint: "At the games. The bear always lies.",
    told: "Enrique designs puzzle games.",
  },
  {
    id: "dominoes",
    name: "The last domino",
    hint: "At the games. Start with the smallest one.",
    told: "Each domino can topple one 1.5 times its size.",
  },
  {
    id: "dot",
    name: "The question",
    hint: "Generate a page at Dot, read it, and answer the question.",
    told: "Dot condenses a day of technology news into a few minutes.",
  },
  {
    id: "room",
    name: "The red room",
    hint: "Red lanterns hang in the forest in the east.",
    told: "It represents Enrique’s private projects.",
  },
  {
    id: "stone",
    name: "The changed block",
    hint: "Below the cabin. One of the nine blocks doesn’t match its hash.",
    told: "The language was changed to Python. Enrique’s smart contracts are in Solidity.",
  },
] as const;
export type FindId = (typeof finds)[number]["id"];
