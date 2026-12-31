import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { possible, rounds } from "@/content/arcade";
import { areas, forged, record } from "@/content/chain";
import { checks, isCard, pages, questions } from "@/content/checks";
import { drop, positions, type Side } from "@/content/downside";
import { fakes, shift } from "@/content/feint";
import { finds } from "@/content/finds";
import { districts, forecast, HOUR } from "@/content/geoscan";
import { beliefs } from "@/content/misbelief";
import { orders } from "@/content/orders";
import { stands } from "@/content/views";
import { count, days, levels, repos, updates } from "@/content/vulnt";
import { mate, position, problems, tries } from "@/content/yard";
import { Chain } from "@/world/chain";
import { Land, WATER } from "@/world/land";
import { sha256 } from "@/world/sha256";
import { reading, Story } from "@/world/story";
import { type Intent, RUN, SPRINT, Walker } from "@/world/walker";

describe("the stones", () => {
  it.each(["", "a", "5:59", "ñ and 夜", "x".repeat(55), "x".repeat(56), "x".repeat(64), "x".repeat(1000)])(
    "does the same sum as Node for %j",
    (text) => {
      expect(sha256(text)).toBe(createHash("sha256").update(text).digest("hex"));
    },
  );

  it("notices the one that was changed, and trusts the chain again once it is put right", () => {
    const chain = new Chain(record);
    expect(chain.broken).toBeUndefined();
    chain.write(forged.index, forged.text);
    expect(chain.broken).toBe(forged.index);
    chain.write(forged.index, record[forged.index] ?? "");
    expect(chain.broken).toBeUndefined();
  });
});

describe("the gate", () => {
  it("always slips in exactly one fake, and never first", () => {
    for (let round = 0; round < 12; round++)
      for (const luck of [0, 0.31, 0.5, 0.77, 0.999]) {
        const requests = shift(() => luck, round);
        expect(requests).toHaveLength(6);
        expect(requests.filter(({ fake }) => fake)).toHaveLength(1);
        expect(requests.slice(0, 2).some(({ fake }) => fake)).toBe(false);
      }
  });

  it("only names things that are made up, and starts like something honest", () => {
    for (const { command } of fakes) {
      expect(command).toMatch(/\d{4}/);
      expect(command).toMatch(/^(npm|git|ls) .* && /);
    }
  });
});

describe("what the places say", () => {
  it("points every block at a page that exists", () => {
    expect(beliefs).toHaveLength(9);
    expect(areas).toHaveLength(9);
    for (const { proof } of areas) expect(isCard(proof.card)).toBe(true);
  });

  it("forecasts a whole, and changes its mind with the hour", () => {
    for (const hour of [0, 9, HOUR, 23]) expect(forecast(hour).reduce((sum, share) => sum + share, 0)).toBeCloseTo(1);
    const most = (hour: number) => districts[forecast(hour).indexOf(Math.max(...forecast(hour)))]?.name;
    expect(most(HOUR)).toBe("Station");
    expect(most(12)).toBe("Market");
  });

  it("sends work back when a test fails, and asks a person about what can't be undone", () => {
    const failed = orders.filter(({ steps }) => steps.some(({ fails }) => fails));
    expect(failed.length).toBeGreaterThan(1);
    for (const { steps } of failed) {
      const after = steps.slice(steps.findIndex(({ fails }) => fails) + 1);
      expect(after[0]?.floor).toBe("build");
      expect(after.some(({ fails }) => fails)).toBe(false);
    }
    const asked = orders.filter(({ steps }) => steps.some(({ lasts }) => lasts === 0));
    expect(asked.map(({ id }) => id)).toEqual(["aurora"]);
    for (const { steps } of orders) expect(steps.at(-1)?.floor).toBe("release");
  });

  it("explains every repository that isn't fine", () => {
    for (const { finding, what } of repos) expect(Boolean(what)).toBe(finding !== "fine");
    expect(count("ready")).toBeGreaterThan(0);
  });

  it("asks one question for every flagship project", () => {
    const flagships = pages.filter(({ group }) => group === "Flagship projects").map(({ id }) => id);
    expect(questions.map(({ id }) => id).sort()).toEqual(flagships.sort());
  });
});

describe("what can be played", () => {
  it("has exactly one drop that wins each position of Downside,", () => {
    const sides: Side[] = [0, 1, 2, 3];
    for (const board of positions) {
      const wins = sides.flatMap((side) => [0, 1, 2].filter((lane) => drop(board, side, lane)?.line));
      expect(wins).toHaveLength(1);
    }
  });

  it("moves every mark away from the side of the drop", () => {
    const [first = []] = positions;
    // O.X/O.X/.XO, dropped from the right into the top row.
    expect(drop(first, 1, 0)?.board).toEqual([2, 1, 1, 2, 1, 0, 1, 2, 0]);
    expect(drop([1, 0, 0, 2, 0, 0, 1, 0, 0], 0, 0)).toBeUndefined();
  });

  it("has honey behind exactly one door in each round, and a bear that lies", () => {
    for (const claims of rounds) expect(new Set(possible(claims).map(({ honey }) => honey)).size).toBe(1);
  });

  it("counts the right number of ways, and of lamps", () => {
    let [ways, before] = [1, 1];
    for (let step = 2; step <= 10; step++) [ways, before] = [ways + before, ways];
    const lamps = Array.from({ length: 100 }, (_, lamp) => lamp + 1).filter(
      (lamp) => Array.from({ length: lamp }, (_, k) => k + 1).filter((k) => lamp % k === 0).length % 2,
    );
    const answer = (index: number) => problems[index]?.answers[problems[index].right];
    expect(answer(0)).toBe(String(ways));
    expect(answer(2)).toBe(String(lamps.length));
  });

  it("only moves pieces that are on the board, and one of the moves leads to mate", () => {
    const squares = position.map(({ on }) => on);
    expect(new Set(squares).size).toBe(squares.length);
    for (const { from, answer } of tries) {
      expect(squares).toContain(from);
      if (answer) expect(squares).toContain(answer.from);
    }
    expect(squares).toContain(mate.from);
  });

  it("shows a dashboard that agrees with its own repositories", () => {
    const names = repos.map(({ name }) => name);
    for (const { repo } of updates) expect(names).toContain(repo);
    expect(updates.filter(({ state }) => state === "unknown")).toHaveLength(count("unknown"));
    for (const day of days) expect(day).toHaveLength(levels.length);
  });
});

describe("walking", () => {
  const flat = { height: () => 0, normal: () => [0, 1, 0] as const, solids: [], water: () => -999 };
  const still: Intent = { x: 0, z: 0, jump: false, sprint: false };
  const north: Intent = { ...still, z: -1 };
  const go = (walker: Walker, seconds: number, intent: Intent, rate = 60) => {
    for (let i = 0; i < Math.round(seconds * rate); i++) walker.update(1 / rate, intent);
  };

  it("runs at once, and stops at once", () => {
    const walker = new Walker(flat);
    go(walker, 0.25, north);
    expect(walker.speed).toBeGreaterThan(RUN * 0.9);
    go(walker, 0.35, still);
    expect(walker.speed).toBeLessThan(0.5);
  });

  it("sprints faster than it runs", () => {
    const walker = new Walker(flat);
    go(walker, 2, { ...north, sprint: true });
    expect(walker.speed).toBeGreaterThan(SPRINT * 0.9);
    expect(walker.speed).toBeLessThanOrEqual(SPRINT * 1.02);
  });

  it("comes as far on a slow screen as on a fast one", () => {
    const [slow, fast] = [new Walker(flat), new Walker(flat)];
    go(slow, 3, north, 30);
    go(fast, 3, north, 144);
    expect(Math.abs(slow.z - fast.z)).toBeLessThan(0.3);
  });

  it("falls more slowly while the jump is held", () => {
    const air = (jump: boolean) => {
      const walker = new Walker(flat);
      walker.place(0, 0);
      walker.y = 30;
      let seconds = 0;
      while (walker.y > 0.05 && seconds < 60) {
        walker.update(1 / 60, { ...north, jump });
        seconds += 1 / 60;
      }
      return seconds;
    };
    expect(air(true)).toBeGreaterThan(air(false) * 2);
  });

  it("jumps a second time in the air, and not a third", () => {
    const tops = [1, 2, 3].map((times) => {
      const walker = new Walker(flat);
      let top = 0;
      for (let i = 0; i < 150; i++) {
        // Each press lasts a moment, a little before the top.
        walker.update(1 / 60, { ...still, jump: i % 18 < 6 && i < times * 18 });
        top = Math.max(top, walker.y);
      }
      return top;
    });
    expect(tops[1]).toBeGreaterThan((tops[0] ?? 0) * 1.3);
    expect(tops[2]).toBeCloseTo(tops[1] ?? 0, 1);
  });

  it("doesn't go through a wall", () => {
    const wall = { x: 0, z: -5, wide: 4, deep: 0.3, top: 3, bottom: 0 };
    const walker = new Walker({ ...flat, solids: [wall] });
    go(walker, 3, { ...north, sprint: true });
    expect(walker.z).toBeGreaterThan(-4.8);
  });
});

describe("the land", () => {
  const land = new Land();

  // The bridge and the pier stand in the water.
  const dry = pages.map(({ id }) => id).filter((id) => id !== "factory" && id !== "zooid");
  it.each(dry)("puts whoever goes to %s on dry ground", (id) => {
    const { x, z } = stands[id];
    expect(land.height(x, z)).toBeGreaterThan(WATER);
  });
});

describe("the story", () => {
  beforeEach(() => localStorage.clear());

  it("remembers the checks and the morning", () => {
    const story = new Story();
    expect(story.again).toBe(false);
    for (const { id } of checks) expect(story.pass(id)).toBe(true);
    expect(story.pass("zooid")).toBe(false);
    story.approve("1 January 2027");
    const next = new Story();
    expect(next.ready).toBe(true);
    expect(next.approved).toBe("1 January 2027");
    next.forget();
    expect(new Story().again).toBe(false);
  });

  it("remembers what somebody found, and counts it once", () => {
    const story = new Story();
    expect(story.find("bench")).toBe(true);
    expect(story.find("bench")).toBe(false);
    localStorage.setItem("valley", localStorage.valley.replace('"bench"', '"bench","nothing"'));
    expect([...new Story().found]).toEqual(["bench"]);
    expect(finds.map(({ id }) => id)).toContain("bench");
  });

  it("begins again with a memory that makes no sense", () => {
    for (const memory of ["{", "null", "[]", '{"passed":["gate",7]}', '{"passed":5}']) {
      localStorage.setItem("valley", memory);
      expect(new Story().passed.size, memory).toBe(0);
    }
  });

  it("leaves each line long enough to read, and says one at a time", () => {
    const story = new Story();
    story.onLine = vi.fn();
    story.say("One.", "Two.");
    story.update(0.1);
    expect(story.line).toBe("One.");
    story.update(reading("One.") - 0.2);
    expect(story.line).toBe("One.");
    story.update(0.3);
    expect(story.line).toBe("Two.");
    expect(story.onLine).toHaveBeenCalledTimes(2);
  });
});
