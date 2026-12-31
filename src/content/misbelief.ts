/** The nine sentences that every breach begins with, as Misbelief writes them. */
export const beliefs = [
  "It’s only data.",
  "It came from them.",
  "They’re signed in, so it’s fine.",
  "Nobody can reach it from outside.",
  "Nothing changes in between.",
  "It’s encrypted, so it’s safe.",
  "We know what we’re running.",
  "It will fit.",
  "We would notice.",
] as const;

/** The lab in the valley: a small system with one mistake in it. Everything in it is made up. */
export const lab = {
  title: "Misbelief",
  about: "Interactive cybersecurity learning",
  steps: ["Attack it", "Look inside", "Find the belief", "Repair it"],
  owner: "You",
  mine: { id: 41, to: "You", text: "Your library card is ready." },
  theirs: { id: 42, to: "Somebody else", text: "Dear Ada, the test results are back." },
  code: [
    { text: 'app.get("/letters/:id", signedIn, (request, reply) => {' },
    { text: "  const letter = letters.find(request.params.id);" },
    { text: "  // Whose letter is it? Nobody asks.", bad: true },
    { text: "  reply.send(letter);" },
    { text: "});" },
  ],
  repaired: "  if (letter.owner !== request.user.id) return reply.send(404);",
  attacks: 50,
} as const;
