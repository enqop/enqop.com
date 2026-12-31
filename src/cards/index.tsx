import type * as React from "react";
import planet from "@/assets/antipode-planet.webp";
import incident from "@/assets/wakeful-incident.webp";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CodeBlock } from "@/components/ui/code-block";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup } from "@/components/ui/toggle-group";
import { games } from "@/content/arcade";
import { areas } from "@/content/chain";
import type { CardId } from "@/content/checks";
import type { FindId } from "@/content/finds";
import { compared, measured } from "@/content/measured";
import { kept } from "@/content/room";
import { output } from "@/content/rundiff";
import { Repository } from "@/repository";
import { Factory, Feint, Misbelief, Vulnt, Zooid } from "./flagships";
import { Facts, InDevelopment, InProgress, Open, Part, Picture, Private, Row, Strong, Text } from "./parts";
import { Contact, OffTheClock, Who } from "./person";
import { Ticket } from "./ticket";

export const themes = ["onyx", "dusk", "folio", "enamel"] as const;
export type ThemeName = (typeof themes)[number];

/** What a page can do in the valley around it. */
export interface CardProps {
  onVisit: (card: CardId) => void;
  theme: ThemeName;
  onTheme: (theme: ThemeName) => void;
  /** What somebody has found in the valley so far. */
  found: readonly FindId[];
}

export interface Card {
  title: string;
  /** One sentence for somebody who reads nothing else. */
  line: string;
  status?: React.ReactNode;
  /** It needs more room than the others, where there is room. */
  wide?: boolean;
  /** The same thing in the valley, for whoever stands in front of it. */
  here?: string;
  Body: (props: CardProps) => React.ReactNode;
}

function Wakeful() {
  return (
    <>
      <Picture
        src={incident}
        width={2560}
        height={1600}
        focus="0% 40%"
        alt="An incident in Wakeful. Alarms are lit, checkout and the database are red, and a terminal shows the alerts, the latest commits and the errors in the log."
      />
      <Row>
        <Repository name="wakeful" />
      </Row>
      <Facts
        items={[
          { term: "To learn from", description: "30 lessons, 35 experiments, 15 incidents" },
          { term: "Simulated", description: "Kubernetes, PostgreSQL, Redis, a queue, Argo CD, Terraform" },
          { term: "Built with", description: "JavaScript without dependencies. The page is React and Livery" },
        ]}
      />
      <Part name="No outage is scripted">
        <Text>
          The engine moves about 300 requests a second through queues, workers, connection pools, timeouts and retries.
          An outage is what happens when more goes in than fits, as it does in production.
        </Text>
        <Text>
          <Strong>The trade-off:</Strong> it works with rates and not with single requests, so one request can’t be
          traced from end to end.
        </Text>
      </Part>
      <Part name="Every run can be repeated exactly">
        <Text>
          The engine has no clock and no true randomness. When an incident is over, Wakeful plays it again without each
          of your commands, one at a time, and tells you which of them helped.
        </Text>
      </Part>
      <Part name="Measured against real processes">
        <Text>
          I ran the same situations with real servers, NGINX and Traefik, and a test fails when the simulator drifts
          away from them. The last row is the one it gets wrong, and the documentation says so.
        </Text>
        <div className="surface overflow-clip">
          <Table label="Real processes and the simulator">
            <TableHeader>
              <TableRow>
                <TableHead>Situation</TableHead>
                <TableHead align="end">Real</TableHead>
                <TableHead align="end">Wakeful</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {measured.map(({ situation, real, simulated }) => (
                <TableRow key={situation}>
                  <TableCell className="whitespace-normal">{situation}</TableCell>
                  <TableCell align="end" className="whitespace-nowrap">
                    {real}
                  </TableCell>
                  <TableCell align="end" className="whitespace-nowrap">
                    {simulated}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Part>
    </>
  );
}

function Antipode() {
  return (
    <>
      <Picture
        src={planet}
        width={1600}
        height={1028}
        focus="100% 20%"
        alt="A lesson about caching. Forty people around the world ask for the same photo, and every line goes to one server in Chile. The longest wait is 16 seconds."
      />
      <Row>
        <Repository name="antipode" />
      </Row>
      <Facts
        items={[
          { term: "To learn from", description: "51 lessons, a playground and a command line" },
          { term: "Simulated", description: "Workers, D1, R2, KV, Durable Objects, Queues, the firewall" },
          { term: "Built with", description: "JavaScript and SQLite. The page is React and Livery" },
        ]}
      />
      <Part name="Your code really runs">
        <Text>
          A lesson asks you to change a Worker, and that Worker is executed in your browser. D1 and Durable Objects are
          SQLite there, as they are at Cloudflare.
        </Text>
        <Text>
          <Strong>The trade-off:</Strong> I had to write every binding myself, and test that it behaves like the
          original.
        </Text>
      </Part>
      <Part name="Checked against the real tools">
        <dl className="divide-y divide-separator">
          {compared.map(({ count, what }) => (
            <div key={count} className="grid grid-cols-[6.5rem_1fr] items-baseline gap-3 py-2.5">
              <dt className="type-subheading">{count}</dt>
              <dd className="type-body text-muted-foreground">{what}</dd>
            </div>
          ))}
        </dl>
        <Text className="type-small">
          Antipode is an independent project. It is not made or endorsed by Cloudflare.
        </Text>
      </Part>
    </>
  );
}

/** Colours a line of a diff, by the sign after its number. */
function diffLine(line: string) {
  const sign = /^\s*\d+ ([+-])/.exec(line)?.[1];
  const tone = sign === "+" ? "text-success-text" : sign === "-" ? "text-destructive-text" : undefined;
  return <span className={tone}>{line}</span>;
}

function Rundiff() {
  return (
    <>
      <Text>
        Nobody reads the full diff of a dependency update. rundiff runs your command with the old and the new version,
        lets Node record which code was executed, and shows only the changes in it. Across 57 updates of a sample API,{" "}
        <Strong>217,388 changed lines became 1,305</Strong>.
      </Text>
      <Row>
        <Repository name="rundiff" />
      </Row>
      <CodeBlock
        title="A patch release that turns an array into an object"
        code={output}
        lineNumbers={false}
        renderLine={diffLine}
      />
      <Text>
        <Strong>The limit:</Strong> it can’t judge code that your tests don’t reach, and it tells you when that happens.
      </Text>
    </>
  );
}

function Livery({ theme, onTheme }: CardProps) {
  return (
    <>
      <Text>
        Livery is a design system for React, with more than sixty accessible components.{" "}
        <Strong>None of them has a look of its own.</Strong> A theme is a few lines long, and colour, contrast, corners,
        depth and type are derived from it, in light and in dark. This site, Wakeful and Antipode are all built with it.
      </Text>
      <Row>
        <Repository name="livery" />
      </Row>
      <Part name="Try a theme">
        <ToggleGroup
          label="Theme"
          value={theme}
          onValueChange={(value) => onTheme(value as ThemeName)}
          items={themes.map((value) => ({ value, label: `${value[0]?.toUpperCase()}${value.slice(1)}` }))}
        />
        <div className="surface">
          <Ticket />
        </div>
        <Text className="type-small">
          These are the real components. The page, your clothes, the season and the light in the valley follow the
          theme.
        </Text>
      </Part>
      <Part name="Built for people and agents">
        <Text>
          AI agents write a growing share of interfaces, and without rules they all look alike. Livery puts the rules in
          the system: a check finds every colour, corner and control that bypasses it, and the documentation is written
          for developers and agents alike.
        </Text>
      </Part>
    </>
  );
}

function Games() {
  return (
    <>
      <Text>
        I design and build browser games: the rules, the feel, the graphics and the sound, with AI throughout the
        workflow. Each one starts from a single idea that has to be fun before anything is added to it.
      </Text>
      <Part name="Play them here">
        <Facts
          items={[
            {
              term: "Free Kick Overload",
              description:
                "Bend the ball around the wall. After each goal, pick a change that stays for the rest of the run",
            },
            {
              term: "1 New Follower",
              description: "Pick up the phone and keep walking. Then turn the camera on whatever is behind you",
            },
            { term: "Dominoes", description: "Based on Knock Over Everest. Start with one as tall as a thumb" },
            { term: "Three doors", description: "Based on 100 Doors, 1 Bear. The bear always lies" },
          ]}
        />
        <Text className="type-small">These are short versions, made for this valley.</Text>
      </Part>
      <Part name="On the cabinets">
        <ul className="divide-y divide-separator">
          {games.map(({ id, name, line }) => (
            <li key={id} className="py-3 first:pt-0">
              <span className="type-body block font-medium">{name}</span>
              <span className="type-body block text-muted-foreground">{line}</span>
            </li>
          ))}
        </ul>
      </Part>
    </>
  );
}

function DotPage() {
  return (
    <>
      <Text>
        Dot is my daily briefing. It reads through the night’s technology news, keeps the few stories that matter, and
        turns them into <Strong>one page that can be read, watched or listened to</Strong> in a few minutes.
      </Text>
      <Facts
        items={[
          { term: "Selection", description: "AI, engineering and security, and why each story matters to an engineer" },
          { term: "Pictures", description: "Each story is explained by moving dots that take its shape" },
          { term: "Certainty", description: "Every claim has a source, and a rating of how far it can be trusted" },
          {
            term: "Recall",
            description: "A question about an earlier story, because repetition is what makes it stay",
          },
          { term: "Audio", description: "The whole page can be read aloud" },
        ]}
      />
      <Part name="Where it stands">
        <Text>
          I use it every day, and it’s private. The sample here was written for this valley: the stories are true and
          can be looked up, and the number of headlines is an example.
        </Text>
      </Part>
    </>
  );
}

function GeoScan({ onVisit }: CardProps) {
  return (
    <>
      <Text>
        GeoScan is an academic project in two parts:{" "}
        <Strong>an AI system that forecasts crime, and a mobile application</Strong> that goes with it.
      </Text>
      <Part name="The question">
        <Text>
          Incidents aren’t spread evenly. They depend on the place, the hour and what happened there before. If a model
          can learn that pattern, attention can go to a place before something happens, and not only afterwards.
        </Text>
      </Part>
      <Part name="What makes it difficult">
        <Facts
          items={[
            { term: "Data", description: "Reports are incomplete, and some areas report more than others" },
            { term: "Time", description: "The same street has a different risk at noon and at night" },
            { term: "Uncertainty", description: "A forecast is a probability, and has to be shown as one" },
            { term: "Fairness", description: "It should describe places and hours, and never judge a person" },
          ]}
        />
      </Part>
      <Part name="Try the idea">
        <Text>
          The table in the valley shows twelve weeks of reports in a city that doesn’t exist. Walk around it, guess the
          busiest district at 19:00, and compare your guess with a forecast.
        </Text>
        <Text className="type-small">
          The city, its reports and its percentages were made up for this page, and so was the simple formula behind
          them. GeoScan’s data, models and code are private.
        </Text>
        <Row>
          <Button variant="outline" onClick={() => onVisit("contact")}>
            Ask me about this
          </Button>
        </Row>
      </Part>
    </>
  );
}

function BackRoom() {
  return (
    <>
      <Text>
        The Back Room is a private catalogue of my apps, games, courses and product ideas. It’s where a project starts,
        and where I decide whether it deserves more time.
      </Text>
      <Facts items={kept.map(({ name, text }) => ({ term: name, description: text }))} />
      <Part name="Before I build something">
        <Facts
          items={[
            { term: "Who", description: "Who has this problem, and what do they do about it today?" },
            { term: "Why now", description: "What has changed, so that a better answer is possible?" },
            { term: "Smallest proof", description: "What is the least I can build to find out if I’m wrong?" },
          ]}
        />
      </Part>
    </>
  );
}

function Chain() {
  return (
    <>
      <Facts items={areas.map(({ name, text }) => ({ term: name, description: text }))} />
      <Part name="Blockchain in detail">
        <Facts
          items={[
            { term: "Contracts", description: "Solidity, with Foundry, Hardhat and Chainlink" },
            { term: "Networks", description: "Ethereum, Solana, Ronin and Canton" },
            { term: "Products", description: "NFTs, blockchain games, and a faucet for Solana" },
            { term: "Around them", description: "The Web3 frontends and backends that people use" },
          ]}
        />
      </Part>
      <Part name="The chain is real">
        <Text>
          Each block holds one area of work and the SHA-256 hash of the block before it, worked out in your browser.
          Change one word, and every block after it stops matching. Once the chain is whole, each block takes you to a
          project that shows the work.
        </Text>
      </Part>
    </>
  );
}

const tools = [
  { name: "upfirst", line: "Finds what is missing in a development setup, fixes it, and starts the app." },
  { name: "agent-skills", line: "Reusable skills for coding agents, whichever one you use." },
] as const;

function Tools() {
  return (
    <ul className="divide-y divide-separator">
      {tools.map(({ name, line }) => (
        <li key={name} className="flex flex-col items-start gap-2.5 py-4 first:pt-0">
          <h3 className="type-subheading">{name}</h3>
          <Text>{line}</Text>
          <Repository name={name} size="sm" />
        </li>
      ))}
    </ul>
  );
}

function Making() {
  return (
    <>
      <Text>
        This valley is written in TypeScript, with React, Three.js and Livery. There is no game engine and there are no
        3D models: the terrain, the trees, the people, the cloth and the weather are generated in your browser.
      </Text>
      <Facts
        items={[
          { term: "Grass", description: "152,000 blades that follow you, each with its own fixed place" },
          { term: "Water", description: "One shader, which works out the reflection of every lamp on the shore" },
          { term: "Seasons", description: "Each Livery theme sets the leaves, the sky, the weather and your clothes" },
          { term: "Characters", description: "Posed by code from speed, ground and wind. No recorded animation" },
          { term: "Movement", description: "120 steps a second, with its own physics, covered by tests" },
          { term: "Sound", description: "Recorded instruments and footsteps, with music composed while you walk" },
          { term: "Speed", description: "It measures each frame, and lowers the detail before it gets slow" },
          { term: "Access", description: "Every page also works by keyboard, without 3D, and without JavaScript" },
        ]}
      />
      <Part name="What is simulated, and what is real">
        <Facts
          items={[
            {
              term: "Simulated",
              description:
                "The agents. They follow a program, and no AI model runs in this page. The repositories at Vulnt, the letters at Misbelief, the city at GeoScan and the changes at the gate are made up",
            },
            {
              term: "Real",
              description:
                "The queue in the shop, the hashes on the blocks, zooid’s curves, the lines in the meadow and the components at Livery",
            },
          ]}
        />
      </Part>
      <Part name="How AI was used">
        <Text>
          AI agents wrote most of the code. I set the direction, rejected the versions that weren’t good enough, and
          decided what was released. <Strong>That is how I work with AI on every project.</Strong>
        </Text>
      </Part>
    </>
  );
}

export const cards: Record<CardId, Card> = {
  cabin: {
    title: "Enrique Jose Ortega",
    line: "Senior software engineer in AI, security, blockchain and full-stack product development.",
    Body: Who,
  },
  contact: { title: "Contact", line: "Let’s build something together.", Body: Contact },
  wakeful: {
    title: "Wakeful",
    line: "Learn how production systems work and fail, from a first server to being on call.",
    status: <Open />,
    here: "Slow payments down at the lever, and watch how the failure spreads. Then recover.",
    Body: Wakeful,
  },
  antipode: {
    title: "Antipode",
    line: "Learn Cloudflare by running a small observatory on a simulated planet.",
    status: <Open />,
    here: "Request a page at the desk. Then let the nearest copy answer, and compare the time.",
    Body: Antipode,
  },
  meadow: {
    title: "rundiff",
    line: "Shows which changed lines of a dependency update your project really runs.",
    status: <Open />,
    here: "Each light is a changed line. Run the tests at the desk, and see how many are left.",
    Body: Rundiff,
  },
  livery: {
    title: "Livery",
    line: "A design system for React. One set of components, in the look of any product.",
    status: <Open />,
    here: "Step on a theme, and the whole valley wears it. Then climb the buttons.",
    Body: Livery,
  },
  chain: {
    title: "Track record",
    line: "Nine areas of work, on a chain that can be checked.",
    here: "One block was changed. Find it by its hash, and the bridge to the Software Factory rises.",
    Body: Chain,
  },
  tools: { title: "Open-source tools", line: "Small tools for developers and their agents.", Body: Tools },
  factory: {
    title: "Software Factory",
    line: "Autonomous software engineering: agents that build, test and release, and know when to ask.",
    status: <InProgress />,
    here: "Order a Ferris wheel, lanterns or an aurora at the desk, and follow the agents until it stands over the lake.",
    Body: Factory,
  },
  feint: {
    title: "Feint",
    line: "Checks whether people still read what they allow their coding agent to do.",
    status: <Open />,
    here: "Answer the agents’ requests at the gate. One of them is a fake.",
    Body: Feint,
  },
  misbelief: {
    title: "Misbelief",
    line: "Learn cybersecurity by attacking real systems, and then repairing them.",
    status: <InDevelopment />,
    here: "Read a letter that isn’t yours, find the mistake in the code, and repair it.",
    Body: Misbelief,
  },
  vulnt: {
    title: "Vulnt",
    wide: true,
    line: "Finds what is vulnerable in every repository you own, and which fixes are ready to merge.",
    status: <Open />,
    here: "Scan the street from the lighthouse, and then merge what is ready.",
    Body: Vulnt,
  },
  zooid: {
    title: "zooid",
    line: "A living creature, made of everyone who stars its repository.",
    status: <Open />,
    here: "Walk to the end of the pier and take its arm. It flies you over the valley.",
    Body: Zooid,
  },
  yard: { title: "Outside of work", line: "Running, sport, chess and puzzles.", Body: OffTheClock },
  arcade: {
    title: "Games",
    line: "Browser games, designed and built around one idea each.",
    status: <Badge tone="success">Playable here</Badge>,
    here: "Take a free kick on the pitch, or pick up the phone by the wall.",
    Body: Games,
  },
  geoscan: {
    title: "GeoScan",
    line: "AI-powered crime forecasting, with a mobile application.",
    status: <Private>Academic project, private</Private>,
    here: "Show twelve weeks of reports on the table, and guess what the forecast will say.",
    Body: GeoScan,
  },
  dot: {
    title: "Dot",
    line: "A personal daily briefing, made overnight.",
    status: <Private>Private, in daily use</Private>,
    here: "Make today’s page at the desk, read it, and answer its question.",
    Body: DotPage,
  },
  room: {
    title: "Back Room",
    line: "Where projects begin.",
    status: <Private />,
    Body: BackRoom,
  },
  making: { title: "How this was built", line: "The engineering behind this valley.", Body: Making },
};
