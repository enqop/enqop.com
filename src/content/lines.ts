import { beliefs } from "./misbelief";

/** Everything that is said in the valley. Vesper lives in the monitor on Enrique’s back, and comes along. */
export const vesper = {
  hello: [
    "Good morning. I’m Vesper. I live in the old monitor on your back.",
    "You’re Enrique today. AI agents built this valley overnight, and they want to release it.",
    "It stays 05:59 until you approve it. First, five questions need an answer.",
    "Each answer is a project. Start with the one that is floating over the lake, or go wherever you like.",
  ],
  hurry: ["AI agents built this valley overnight, and you decide whether it goes live. Have a look around."],
  again: ["Welcome back. The answers you found are still here."],
  morning: (date: string) => [
    `Good morning. You approved this one on ${date}.`,
    "Everything is open. Go wherever you like.",
  ],
  place: {
    cabin: "This is the cabin. The photo by the door is Enrique, some years ago.",
    zooid: "Question one: will anybody care? This is zooid. Walk to the end of the pier and take its arm.",
    misbelief:
      "This is Misbelief, for learning security by doing it. The system at the desk has a real mistake in it. Find it.",
    feint: "This is Feint. The agents need permission, and one of the requests is fake. Read before you press Allow.",
    vulnt: "This is Vulnt. Each house is a repository. Scan all of them from the lighthouse.",
    factory: "This is the Software Factory. Order something at the desk, and watch it being built.",
    wakeful: "This is Wakeful. The shop runs on a real simulation, and every lamp in the valley depends on it.",
    antipode: "The second moon is Antipode. It shows how a request travels around the world, and what makes it fast.",
    chain: "Nine blocks, one for each area of Enrique’s work. Somebody changed one of them.",
    livery: "This is Livery, a design system. Step on a theme, and the whole valley will wear it.",
    arcade: "These are Enrique’s games. Take a free kick on the pitch, or pick up the phone by the wall.",
    dot: "This is Dot. It reads the news overnight, and makes one page of it. Start it at the desk.",
    geoscan: "This is GeoScan. It forecasts where incidents are likely. The city on the table is made up.",
    yard: "The yard. Basketball, chess, Taekwondo and contest problems. All of it can be used.",
    room: "Red lanterns, in the forest. This one isn’t on the signpost.",
    meadow: "Every light is a changed line in a dependency update. Run the tests to see which ones matter.",
  },
  morningTried:
    "They tried to start the morning by themselves. That can’t be undone, so it was taken back. It needs you.",
  glide: "Jump again in the air, and then hold it. The coat will carry you.",
  left: (count: number) =>
    count === 1
      ? "That’s three answers. One more, and the last question opens."
      : `That’s an answer. ${count === 3 ? "Three" : "Two"} more before the last one.`,
  ready: "Four answers. The last question is in the Software Factory. Take the lift in the middle.",
  everything: ["That was everything. You found all twelve.", "Thank you for looking so closely."],
  far: "The valley ends here. The work is behind you.",
} as const;

/** What Vesper says on the way over the valley, and how far along it is, from 0 to 1. */
export const tour = [
  { at: 0.075, text: "Down there is Misbelief. You learn security by attacking a system, and then by repairing it." },
  { at: 0.225, text: "Feint. It checks whether people still read what they approve." },
  { at: 0.42, text: "That planet is Antipode. It teaches Cloudflare by letting you build on it." },
  { at: 0.54, text: "Vulnt. One light that looks at every repository you own." },
  { at: 0.68, text: "Wakeful, where outages are simulated, so that people can practise for real ones." },
  { at: 0.79, text: "And the Software Factory. Agents build in there, and the morning waits at the top." },
] as const;

/** What the agents in the valley say when somebody talks to them. All of it is true of the program that draws them. */
export const keepers = [
  "I look after the grass. There are 152,000 blades, and all of them are where you are.",
  "The lamps in the lake aren’t drawn twice. One formula works out every reflection.",
  "Every block at the lake works out its own SHA-256. I checked them by hand. Nobody asked me to.",
  "If your computer gets slow, we take some grass away. Most people never notice.",
  "The shop isn’t acting. It has a real queue, and the queue really fills up.",
  "zooid isn’t a film. It’s 510 curves, and they are the same ones as in its repository.",
  "Agents built this valley, and Enrique decides what goes live. That part isn’t a story.",
  "Your coat is eight points on a string. It’s a very good string.",
  "Step on a theme at Livery, and we change the season. It takes us two seconds.",
  "Try the button for day and night. We have both ready.",
  "I’ve tested the morning. It works. I’ve never seen it.",
  "Everything we change can be taken back. That’s why we may change it.",
  "I only follow a program. No AI model runs in here, and the page says so.",
  `My favourite from Misbelief is “${beliefs[8]}”. Nobody noticed that it’s wrong.`,
] as const;

/** What stands over a lamp while it is being repaired, and what is said about it. */
export const crew = {
  steps: {
    dark: { text: "Went dark", color: "#ff9d90" },
    coming: { text: "Noticed. Somebody is on the way", color: "#ffc27a" },
    repair: { text: "Repairing", color: "#8fd8ff" },
    review: { text: "Somebody else reviews it", color: "#ffc27a" },
    again: { text: "Sent back: it still flickers", color: "#ff9d90" },
    check: { text: "Second review", color: "#ffc27a" },
    live: { text: "Live. Nobody was asked", color: "#8fe3ba" },
    leaving: { text: "Live. Nobody was asked", color: "#8fe3ba" },
  },
  live: "Live. It can be undone, so nobody was asked.",
  kicked: [
    "They noticed it, repaired it, and sent their own work back once.",
    "The one who repairs a lamp is never the one who approves the repair.",
  ],
} as const;

/** What agents build on the hill, without anybody having asked for it. */
export const bench = {
  spec: ["Faces the morning", "Holds one person and one monitor", "Can be taken away again"],
  last: "Enrique likes it",
  done: "They finished the bench. Somebody should try it.",
  sat: [
    "They wrote the spec for this bench themselves, built it, and checked it.",
    "The last line on the board needed a person. That was you.",
  ],
} as const;

/** The lab about one belief, step by step. */
export const misbelief = {
  mine: "That’s your letter. The address ends with its number, and nobody said that you can’t change it.",
  theirs: "That one isn’t yours. You didn’t break anything. You only asked, and the system answered.",
  inside: [
    "It asks who you are, and then it stops asking. Look at the red line.",
    "Behind every hole like this is something that somebody believed. Which of the nine was it?",
  ],
  holds: "That one was true here. Look at the first arch again. What does it prove, and what doesn’t it?",
  hint: "The system knew exactly who you were. It took that for permission.",
  fallen: [
    "“They’re signed in, so it’s fine.” Signed in says who somebody is, and not what is theirs.",
    "Now repair it, at the desk.",
  ],
  hidden: "They can still guess it, or find it in a link. The attack goes straight through.",
  repaired: "One question more. Now the attack runs again, nine times, with your own letter in between.",
  done: [
    "Nine were stopped, and yours came through. That is a repair, and not a hope.",
    "That was one belief. Misbelief has nine of them, with labs, real breaches and code reviews for each.",
  ],
} as const;

export const dot = {
  night: ["Everything that was written last night comes in at once. Watch how little of it stays."],
} as const;

export const livery = {
  theme: [
    "The page, the buttons, your clothes and the season. All of it follows the theme.",
    "The components stay the same. A theme decides how they look, and that is what a design system is for.",
  ],
  light: "Every theme has a day and a night, and both are readable. The one you’re in now is the night.",
  top: [
    "Those stairs are the button component, in four variants. They react to being pressed, as the small ones do.",
    "Now jump, and hold it.",
  ],
} as const;

export const gate = {
  down: ["You’re the first person who has come down here.", "This is where the valley was made."],
  turned: ["We know who you are. You’re the one who decides."],
  facts: ["We built everything out there in one night. You have looked at it more closely than anybody."],
  ask: [
    "So this is the last question. What may go live without you?",
    "Most of it. A pine, a lamp, a line of code. If it’s wrong, we take it back, and we prove that we can.",
    "But nobody can take a morning back. What can’t be undone waits for a person.",
    "So we waited. For you.",
  ],
  approved: "Thank you.",
  risen: ["Six o’clock.", "They have never seen it before. Look at them."],
  end: "This is what Enrique is working on: software that builds itself, and knows when it has to ask.",
} as const;

/** The changes that go live while somebody walks around. */
export const changes = {
  pine: { what: "Replace a pine", state: "Live. Nobody was asked." },
  morning: { what: "Let the morning come", state: "Taken back. It needs a person." },
} as const;
