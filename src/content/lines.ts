import { beliefs } from "./misbelief";

/** Everything that is said in the valley. Vesper lives in the monitor on Enrique’s back, and comes along. */
export const vesper = {
  hello: [
    "Welcome. I’m Vesper, your guide to Enrique’s work.",
    "Every building here is one of Enrique’s projects, and each has a working demo.",
    "There’s also a goal: release the morning. It needs four completed demos and one approval.",
    "Start with zooid, over the lake, or go anywhere you like.",
  ],
  hurry: ["Welcome. Every building here is a project with a working demo. Go anywhere you like."],
  again: ["Welcome back. Your progress is saved."],
  morning: (date: string) => [`Good morning. You approved this release on ${date}.`, "Everything is open."],
  place: {
    cabin: "Enrique’s cabin. Experience, contact details and open-source tools are here.",
    zooid:
      "This is zooid, generated from its GitHub community. Go to the end of the pier for a flight over the valley.",
    misbelief:
      "This is Misbelief, hands-on security training. The system at the desk has an access control flaw. Find it.",
    feint: "This is Feint. Review the agents’ requests. One of them is a test.",
    vulnt: "This is Vulnt. Each house is a repository. Scan them all from the lighthouse.",
    factory: "This is the Software Factory. Place an order at the desk, and follow it through the pipeline.",
    wakeful: "This is Wakeful. The shop runs on a simulated production system, which also powers the valley’s lamps.",
    antipode: "This is Antipode. It shows how a request travels around the world, and what reduces its latency.",
    chain: "Nine blocks, one for each area of Enrique’s work. One of them has been altered.",
    livery: "This is Livery, a design system. Step on a theme to apply it to the valley.",
    arcade: "Enrique’s games. The pitch and the phone by the wall are playable.",
    downside: "This is Downside, a browser game. Drop an X from any side of the tray, and every mark falls that way.",
    dot: "This is Dot, an automated daily briefing. Start it at the desk.",
    geoscan: "This is GeoScan, an academic project on crime forecasting. The city on the table is fictional.",
    yard: "The yard: basketball, chess, Taekwondo and contest problems. All of them are playable.",
    room: "The Back Room, for Enrique’s private projects.",
    meadow:
      "This is rundiff. Every light is a changed line in a dependency update. Run the tests to see which ones execute.",
  },
  morningTried: "The agents tried to release the morning. It can’t be rolled back, so it needs your approval.",
  glide: "Jump again in the air, and hold to glide.",
  left: (count: number) =>
    count === 1
      ? "Three demos completed. One more opens the final approval."
      : `Demo completed. ${count === 3 ? "Three" : "Two"} more before the final approval.`,
  ready: "All four demos completed. The final approval is in the Software Factory. Take the lift in the middle.",
  everything: ["That was the last one. You found all twelve.", "Thank you for exploring."],
  far: "The valley ends here.",
} as const;

/** What Vesper says on the way over the valley, and how far along it is, from 0 to 1. */
export const tour = [
  { at: 0.075, text: "Below is Misbelief: security training where you exploit a system, then fix it." },
  { at: 0.225, text: "Feint measures whether people review what they approve." },
  { at: 0.42, text: "The planet is Antipode: hands-on Cloudflare training." },
  { at: 0.54, text: "Vulnt scans every repository in an account." },
  { at: 0.68, text: "Wakeful simulates outages for incident training." },
  { at: 0.79, text: "And the Software Factory, for autonomous software engineering." },
] as const;

/** What the agents in the valley say when somebody talks to them. All of it is true of the program that draws them. */
export const keepers = [
  "The grass is 152,000 instanced blades, drawn around the camera.",
  "The lamp reflections in the lake are calculated in the water shader.",
  "The blocks at the lake compute real SHA-256 hashes.",
  "The level of detail adapts to your frame rate.",
  "The shop runs a real queue simulation.",
  "zooid is drawn from 510 curves, the same ones as in its repository.",
  "This valley was developed with AI agents. Enrique approves each release.",
  "The coat is simulated with eight connected points.",
  "A theme at Livery also changes the season.",
  "You can switch between day and night at the top right.",
  "The morning is tested, and waiting for approval in the Software Factory.",
  "The agents only make changes that can be rolled back.",
  "The agents here are scripted. No AI model runs on this page.",
  `One of the nine assumptions at Misbelief is “${beliefs[8]}”`,
] as const;

/** What stands over a lamp while it is being repaired, and what is said about it. */
export const crew = {
  steps: {
    dark: { text: "Outage detected", color: "#ff9d90" },
    coming: { text: "Agent assigned", color: "#ffc27a" },
    repair: { text: "Repairing", color: "#8fd8ff" },
    review: { text: "In review", color: "#ffc27a" },
    again: { text: "Changes requested: still flickers", color: "#ff9d90" },
    check: { text: "Second review", color: "#ffc27a" },
    live: { text: "Resolved", color: "#8fe3ba" },
    leaving: { text: "Resolved", color: "#8fe3ba" },
  },
  live: "Released automatically, because it can be rolled back.",
  kicked: [
    "The agents detected the fault, repaired it, and rejected the first attempt in review.",
    "The author of a repair never approves it.",
  ],
} as const;

/** What agents build on the hill, without anybody having asked for it. */
export const bench = {
  spec: ["Faces east", "Seats one person", "Can be removed"],
  last: "Approved by a person",
  done: "The agents finished the bench. It needs a final check.",
  sat: [
    "The agents specified, built and reviewed this bench.",
    "The last criterion needed a person, and you’ve just completed it.",
  ],
} as const;

/** The lab about one belief, step by step. */
export const misbelief = {
  mine: "That’s your letter. The address ends with its number, which you can change.",
  theirs: "That letter belongs to someone else. The system returned it without checking the owner.",
  inside: [
    "The code checks who you are, but not what you own. Look at the red line.",
    "Which of the nine assumptions caused it?",
  ],
  holds: "Not this one. Look at the first arch again. What does it prove?",
  hint: "The system knew who you were, and treated that as permission.",
  fallen: ["Correct. Authentication shows who someone is, not what they may access.", "Now fix it at the desk."],
  hidden: "The number can still be guessed or leaked, so the attack still works.",
  repaired: "An ownership check. The attack now runs nine more times, along with a legitimate request.",
  done: [
    "Nine attacks blocked, and your own request still works.",
    "Misbelief covers nine assumptions like this one, with labs, real breaches and code reviews.",
  ],
} as const;

export const dot = {
  night: ["Overnight headlines come in, and are filtered down to three stories."],
} as const;

export const livery = {
  theme: [
    "The interface, clothing and season all follow the theme.",
    "The components stay the same. Only the theme’s tokens change.",
  ],
  light: "Every theme has a light and a dark mode, both with accessible contrast. This is the dark one.",
  top: ["The stairs are the button component in four variants.", "Jump and hold to glide down."],
} as const;

export const gate = {
  down: ["This is the release gate.", "The agents have finished their work."],
  turned: ["Here is what you completed."],
  facts: ["That’s the evidence for this release."],
  ask: [
    "One release remains: the morning.",
    "Reversible changes, such as a lamp or a tree, are released automatically.",
    "The morning can’t be rolled back.",
    "It needs your approval.",
  ],
  approved: "Release approved.",
  risen: ["Six o’clock.", "The release is live."],
  end: "Enrique is working on this for real software: autonomous engineering, with people approving what matters.",
} as const;

/** The changes that go live while somebody walks around. */
export const changes = {
  pine: { what: "Replace a pine", state: "Released automatically." },
  morning: { what: "Release the morning", state: "Held for approval." },
} as const;
