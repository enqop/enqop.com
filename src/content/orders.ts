/** The five floors of the tower, from the bottom to the top. Each step of an order happens on one of them. */
export const floors = [
  { id: "spec", name: "Spec", task: "Write down what done means" },
  { id: "plan", name: "Plan", task: "Split it, and find what depends on what" },
  { id: "build", name: "Build", task: "Many small changes, side by side" },
  { id: "verify", name: "Verify", task: "Somebody else tries to break it" },
  { id: "release", name: "Release", task: "Go live slowly, and watch" },
] as const;
export type Floor = (typeof floors)[number]["id"];

export interface Step {
  floor: Floor;
  /** Seconds. A step that waits for a person has none. */
  lasts: number;
  /** What the agents write down while they work. The first word is who. */
  log: readonly string[];
  /** What the product should do meanwhile. */
  act: string;
  /** It didn’t pass, and goes back. */
  fails?: boolean;
}

export interface Order {
  id: "wheel" | "lanterns" | "aurora";
  name: string;
  /** What the visitor asks for. */
  ask: string;
  /** What has to be true before it can go live. */
  done: readonly string[];
  steps: readonly Step[];
  /** What is said when it is live. */
  live: readonly string[];
}

/** What a visitor can order. The agents, their notes and the tests are a simulation, and the board says so. */
export const orders: readonly Order[] = [
  {
    id: "wheel",
    name: "A Ferris wheel",
    ask: "Build a Ferris wheel on the lake. It has to be safe with every cabin full.",
    done: ["8 cabins, 22 m high", "Safe with every cabin full", "Stops within 4 seconds"],
    steps: [
      {
        floor: "spec",
        lasts: 4,
        act: "wait",
        log: ["spec “Safe” needs a number. Every cabin full, times two.", "spec 3 criteria. Each one can be tested."],
      },
      {
        floor: "plan",
        lasts: 4,
        act: "wait",
        log: ["plan 44 parts, 4 branches", "plan Towers first. The rest can go in parallel."],
      },
      {
        floor: "build",
        lasts: 13,
        act: "build",
        log: [
          "build-1 Towers are up",
          "build-2 Hub and spokes",
          "build-3 Rim closed",
          "build-4 Cabins attached",
          "build-2 Merged, no conflicts",
        ],
      },
      {
        floor: "verify",
        lasts: 5,
        act: "test",
        fails: true,
        log: ["verify Load test: every cabin full, times two", "verify Cabin 5 came loose. Sending it back."],
      },
      {
        floor: "build",
        lasts: 5,
        act: "repair",
        log: ["build-4 One bolt can’t hold it. Using two.", "build-4 Added the test that would have caught it"],
      },
      {
        floor: "verify",
        lasts: 5,
        act: "again",
        log: ["verify Load test: 8 of 8 hold", "verify Stops in 3.1 seconds"],
      },
      {
        floor: "release",
        lasts: 4,
        act: "release",
        log: ["release It can be stopped and taken down", "release Low risk, and proven. No approval needed."],
      },
    ],
    live: ["The wheel is live. The first version failed its load test, and nobody had to tell them."],
  },
  {
    id: "lanterns",
    name: "A hundred lanterns",
    ask: "Put a hundred lanterns over the lake. Nobody should notice if one of them fails.",
    done: ["100 lanterns", "At most 1% go dark", "Can be called back in a minute"],
    steps: [
      { floor: "spec", lasts: 4, act: "wait", log: ["spec “Nobody should notice” means under 1%", "spec 3 criteria"] },
      {
        floor: "plan",
        lasts: 4,
        act: "wait",
        log: ["plan One lantern first, then 3, then all", "plan A failure stops the rollout by itself"],
      },
      { floor: "build", lasts: 5, act: "wait", log: ["build-1 Lantern", "build-2 Rollback", "build-3 Monitoring"] },
      { floor: "verify", lasts: 3, act: "wait", log: ["verify Tests pass. That proves little about real wind."] },
      { floor: "release", lasts: 5, act: "one", log: ["release 1% live", "release Watching: steady for 5 seconds"] },
      {
        floor: "release",
        lasts: 5,
        act: "three",
        fails: true,
        log: ["release 3% live", "release One of them flickers. Rollout stopped."],
      },
      {
        floor: "build",
        lasts: 4,
        act: "repair",
        log: ["build-1 Wind over the water was stronger than planned", "build-1 New shield. Same test, real wind."],
      },
      {
        floor: "release",
        lasts: 7,
        act: "all",
        log: ["release 3% steady", "release 25%, 50%, 100%", "release 0 dark"],
      },
    ],
    live: ["All of them are up. The rollout stopped at three, while the problem was still small."],
  },
  {
    id: "aurora",
    name: "Northern lights",
    ask: "Give the whole valley northern lights.",
    done: ["Visible from everywhere", "Not brighter than the moon", "A person agrees"],
    steps: [
      {
        floor: "spec",
        lasts: 4,
        act: "wait",
        log: ["spec Everybody will see it at the same moment", "spec Nobody can unsee it. Marked as irreversible."],
      },
      { floor: "plan", lasts: 4, act: "wait", log: ["plan Prepare everything, change nothing"] },
      { floor: "build", lasts: 6, act: "wait", log: ["build-1 Curtains", "build-2 Colour", "build-3 Movement"] },
      {
        floor: "verify",
        lasts: 5,
        act: "preview",
        log: ["verify Previewed over the tower", "verify All tests pass. That isn’t the question."],
      },
      {
        floor: "release",
        lasts: 0,
        act: "preview",
        log: ["release This can’t be undone. It needs a person.", "release Waiting for you"],
      },
      { floor: "release", lasts: 5, act: "release", log: ["release Approved by a person", "release Live"] },
    ],
    live: ["You approved it, so it’s live. What can’t be undone always waits for a person."],
  },
];

export const factoryWords = {
  first: "Give them an order. They write the spec, build it, break it, repair it and release it. You only watch.",
  declined: "Fine. It stays in the drawer, and nothing has changed. That is what the gate is for.",
} as const;
