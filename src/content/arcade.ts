/** Games that Enrique has designed and built. The first two can be played in the clearing. */
export const games = [
  {
    id: "kick",
    name: "Free Kick Overload",
    line: "A free-kick roguelite. Every goal adds a change that stays, until nothing is under control.",
    color: "#ffd23f",
  },
  {
    id: "follower",
    name: "1 New Follower",
    line: "Ghosts chase you, and only your camera can see them. Fit as many as you can into one selfie.",
    color: "#8fd8ff",
  },
  {
    id: "piano",
    name: "Don’t Drop the Piano",
    line: "Push it up 1,000 stairs. If you slip, it plays every one of them.",
    color: "#ff7a45",
  },
  {
    id: "eyes",
    name: "Eyes All the Way Down",
    line: "Every eye has a world in it, and another eye.",
    color: "#6fd3ff",
  },
  {
    id: "stamp",
    name: "Rubberstamp",
    line: "AI wrote a change. Ship it, or send it back? One a day.",
    color: "#ffd24a",
  },
  {
    id: "lift",
    name: "Room for One More",
    line: "A hotel lift, 13 guests, and something that isn’t a guest.",
    color: "#ff5a6e",
  },
  { id: "cats", name: "Herding Cats", line: "You have wool, and they have other plans.", color: "#9be27a" },
  {
    id: "bonk",
    name: "Bonkthoven",
    line: "A serious choir sings the Ode to Joy. You have tennis balls.",
    color: "#d79bff",
  },
] as const;
export type GameId = (typeof games)[number]["id"];

/** What a goal can add in Free Kick Overload. They stack. */
export const mutators = [
  { id: "multi", name: "Multiball", about: "two more balls with every kick" },
  { id: "sleepy", name: "Sleepy Keeper", about: "the keeper reacts later" },
  { id: "big", name: "Big Ball", about: "the ball grows by half" },
  { id: "curl", name: "Extra Curl", about: "the ball bends further around the wall" },
  { id: "swarm", name: "Swarm", about: "every bounce makes another ball" },
] as const;
export type Mutator = (typeof mutators)[number];

export const freekick = {
  first: "Goal. Now choose what changes. It stays for the rest of the run, and it adds up.",
  goal: "In. Pick the next change.",
  many: (count: number) => `${count} goals with one kick. This is where the name comes from.`,
  missed: "Saved. The yellow line shows where it will go, so wait until it bends past the wall.",
  over: (goals: number) =>
    `That was the last life, with ${goals} ${goals === 1 ? "goal" : "goals"}. A new run begins, and all changes are gone.`,
} as const;

export const follower = {
  begin: ["You have one new follower.", "Keep walking. The longer you wait, the more of them fit into the picture."],
  taken: (count: number) =>
    count > 6
      ? `${count} in one picture. That will do well.`
      : count > 2
        ? `${count} of them. With more patience there would be more.`
        : "Smile. You weren’t alone in it.",
} as const;

export const doors = ["red", "blue", "green"] as const;
export type Door = (typeof doors)[number];

export interface Claim {
  text: string;
  /** Whether it would be true, if this is where the honey and the bear are. */
  holds: (honey: Door, bear: Door) => boolean;
}
/** What the bear says in each round. None of it is ever true, and that is enough to find the honey. */
export const rounds: readonly (readonly Claim[])[] = [
  [{ text: "There’s no honey behind the red one.", holds: (honey) => honey !== "red" }],
  [{ text: "The honey is behind red. Or behind blue.", holds: (honey) => honey !== "green" }],
  [
    { text: "I’m behind blue or green.", holds: (_, bear) => bear !== "red" },
    { text: "And the honey is behind green.", holds: (honey) => honey === "green" },
  ],
];

/** Everywhere the two can be, if all of it is a lie. */
export const possible = (claims: readonly Claim[]) =>
  doors.flatMap((honey) =>
    doors
      .filter((bear) => bear !== honey && claims.every(({ holds }) => !holds(honey, bear)))
      .map((bear) => ({ honey, bear })),
  );

export const bear = {
  hello:
    "That voice belongs to a bear. There’s honey behind one of the doors. He always lies, and he’s very proud of it.",
  right: ["Honey. He didn’t expect that you’d think.", "Again. Now he’s annoyed."],
  empty: "Empty. You can hear him laughing. Think about what it means that he always lies.",
  caught: "That was the bear. He says he isn’t angry. So he is.",
  won: "All three. You took every sentence and turned it around. That’s one of Enrique’s games: 100 Doors, 1 Bear.",
} as const;

export const domino = {
  start: "The first one is as tall as your thumb. Each one after it is half as big again.",
  end: "Eleven steps, from a thumb to a house. Enrique made a game of it. It ends with Mount Everest.",
} as const;
