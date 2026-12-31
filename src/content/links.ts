export const GITHUB = "https://github.com/enqop";

/** Served by this site. The whole address, because a preview may be somewhere else. */
export const DOWNSIDE = "https://enqop.com/downside/";

/** Where people can reach Enrique. */
export const profiles = [
  { name: "X", handle: "@itsenqop", href: "https://x.com/itsenqop", what: "Send me a message" },
  { name: "GitHub", handle: "enqop", href: GITHUB, what: "Open-source projects" },
  {
    name: "YouTube",
    handle: "@enqop",
    href: "https://www.youtube.com/@enqop",
    what: "Videos",
  },
] as const;
