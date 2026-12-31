/**
 * What real processes did, and what Wakeful's simulator says for the same situation. Copied from
 * `docs/how-honest.md` in Wakeful, where a test fails when the two drift apart.
 */
export const measured = [
  { situation: "Wait for a free worker, server 70% busy", real: "1.4 ms", simulated: "1.2 ms" },
  { situation: "The same at 88%", real: "5.6 ms", simulated: "6.6 ms" },
  { situation: "The same at 95%", real: "22 ms", simulated: "21 ms" },
  {
    situation: "One of four pods answers 500 at once, behind NGINX: visitors who get it",
    real: "78%",
    simulated: "76%",
  },
  { situation: "One of four pods crashed, behind Traefik: failed requests", real: "25%", simulated: "25%" },
  { situation: "A tight CPU limit: how much longer the slowest 1% take", real: "10.7×", simulated: "2.8×" },
] as const;

/** What Antipode was compared with. Copied from its README. */
export const compared = [
  {
    count: "143 of 146",
    what: "small programs give the same answer as workerd, the runtime that Cloudflare uses. The other three are written down, with the reason.",
  },
  { count: "161", what: "versions of the lesson projects went through wrangler deploy, as a dry run." },
  { count: "65", what: "sets of Terraform files went through terraform validate." },
  { count: "136", what: "prices, limits and rules are stored with the sentence of the documentation that says so." },
] as const;
