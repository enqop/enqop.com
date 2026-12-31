import { ArrowUpRight } from "lucide-react";
import type * as React from "react";
import planet from "@/assets/antipode-planet.webp";
import board from "@/assets/downside.webp";
import incident from "@/assets/wakeful-incident.webp";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { CodeBlock } from "@/components/ui/code-block";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup } from "@/components/ui/toggle-group";
import { games } from "@/content/arcade";
import { areas } from "@/content/chain";
import type { CardId } from "@/content/checks";
import type { FindId } from "@/content/finds";
import { DOWNSIDE } from "@/content/links";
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
          { term: "Content", description: "30 lessons, 35 experiments, 15 incidents" },
          { term: "Simulated", description: "Kubernetes, PostgreSQL, Redis, a queue, Argo CD, Terraform" },
          { term: "Built with", description: "JavaScript without dependencies. The page is React and Livery" },
        ]}
      />
      <Part name="Simulation model">
        <Text>
          The engine models about 300 requests a second across queues, workers, connection pools, timeouts and retries.
          Outages aren’t scripted. They emerge when load exceeds capacity.
        </Text>
        <Text>
          <Strong>The trade-off:</Strong> it models rates, not individual requests, so a single request can’t be traced
          end to end.
        </Text>
      </Part>
      <Part name="Deterministic replay">
        <Text>
          The engine uses no wall clock and only seeded randomness. After an incident, Wakeful replays it with each of
          your commands removed in turn, and reports which ones helped.
        </Text>
      </Part>
      <Part name="Validated against real services">
        <Text>
          I ran the same scenarios with real servers, NGINX and Traefik. Tests fail if the simulator drifts from those
          results. The last row is a known, documented mismatch.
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
          { term: "Content", description: "51 lessons, a playground and a command line" },
          { term: "Simulated", description: "Workers, D1, R2, KV, Durable Objects, Queues, the firewall" },
          { term: "Built with", description: "JavaScript and SQLite. The page is React and Livery" },
        ]}
      />
      <Part name="Execution model">
        <Text>
          Lessons ask you to change a Worker, which then runs in your browser. D1 and Durable Objects are backed by
          SQLite, as they are at Cloudflare.
        </Text>
        <Text>
          <Strong>The trade-off:</Strong> every binding is reimplemented, and tested against the original’s behaviour.
        </Text>
      </Part>
      <Part name="Validated against the real tools">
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
        Dependency diffs are usually too large to review. rundiff runs your command with the old and new versions, uses
        Node’s coverage data to see which code executed, and shows only the changes in it. Across 57 updates of a sample
        API, <Strong>217,388 changed lines became 1,305</Strong>.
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
        <Strong>The limit:</Strong> it can’t assess code that the command doesn’t execute, and reports when that
        happens.
      </Text>
    </>
  );
}

function Livery({ theme, onTheme }: CardProps) {
  return (
    <>
      <Text>
        Livery is a design system for React, with more than sixty accessible components.{" "}
        <Strong>A theme is a few lines long</Strong>, and colour, contrast, corners, depth and type are derived from it
        for light and dark mode. This site, Wakeful and Antipode are built with it.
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
          These are the production components. The theme also changes the season, light and clothing in the valley.
        </Text>
      </Part>
      <Part name="Enforced by tooling">
        <Text>
          A command-line check reports every colour, corner and control that bypasses the design system. The
          documentation is structured for both developers and coding agents.
        </Text>
      </Part>
    </>
  );
}

function Games() {
  return (
    <>
      <Text>
        I design and build browser games, including mechanics, graphics and sound. Each one starts as a single mechanic,
        and grows only once that works.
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

function Downside() {
  return (
    <>
      <Picture
        src={board}
        width={864}
        height={540}
        focus="50% 50%"
        alt="A position in Downside on a small orange board. An X waits at the right edge of the top row."
      />
      <Row>
        <ButtonLink href={DOWNSIDE}>
          Play Downside <ArrowUpRight />
        </ButtonLink>
        <Repository name="downside" />
      </Row>
      <Text>
        Drop a mark from any side of the board, and every mark on it falls that way. Four in a row wins, and the board
        can’t be tipped straight back. It’s a rebuild of a game I wrote in 2019, whose original AI is the first of five
        opponents.
      </Text>
      <Facts
        items={[
          { term: "Engine", description: "Rust, compiled to 86 KB of WebAssembly" },
          { term: "Opponents", description: "Five, from the 2019 minimax to one with a complete solution" },
          { term: "Neural network", description: "4 KB, trained on 156,000 games of self-play" },
          { term: "Hosting", description: "Static files, without a server. A two-player game is stored in its link" },
        ]}
      />
      <Part name="Solved">
        <Text>
          The first player can force a win on move 19, and no sooner. A separate check verified the strategy against
          every reply, across 8,228 positions.
        </Text>
      </Part>
    </>
  );
}

function DotPage() {
  return (
    <>
      <Text>
        Dot is my daily technology briefing. It processes overnight news, selects the most relevant stories, and
        produces <Strong>one page to read, watch or listen to</Strong> in a few minutes.
      </Text>
      <Facts
        items={[
          { term: "Selection", description: "AI, engineering and security, with the relevance of each story" },
          { term: "Visuals", description: "Particle animations that illustrate each story" },
          { term: "Certainty", description: "Every claim has a source and a confidence rating" },
          {
            term: "Recall",
            description: "A question about an earlier story, for spaced repetition",
          },
          { term: "Audio", description: "Full text-to-speech" },
        ]}
      />
      <Part name="Status">
        <Text>
          Private, and in daily use. The version in the valley is a sample: its stories are real and sourced, and its
          headline count is illustrative.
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
      <Part name="Approach">
        <Text>
          Incidents cluster by location, time and history. A model that learns those patterns can help direct attention
          before an incident, instead of only after it.
        </Text>
      </Part>
      <Part name="Technical challenges">
        <Facts
          items={[
            { term: "Data", description: "Incomplete reports, and uneven reporting between areas" },
            { term: "Time", description: "Risk at the same location varies by hour" },
            { term: "Uncertainty", description: "Forecasts are probabilities, and must be presented as such" },
            { term: "Fairness", description: "Forecasts describe places and times, never individuals" },
          ]}
        />
      </Part>
      <Part name="Demo">
        <Text>
          The table in the valley shows twelve weeks of reports for a fictional city. Choose the district you expect to
          be busiest at 19:00, and compare your choice with the forecast.
        </Text>
        <Text className="type-small">
          The city, reports, percentages and formula in this demo are synthetic. GeoScan’s data, models and code are
          private.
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
        The Back Room is my private catalogue of apps, games, courses and product concepts. The repositories are
        private, so they’re listed here by area.
      </Text>
      <Facts items={kept.map(({ name, text }) => ({ term: name, description: text }))} />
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
            { term: "Products", description: "Web3 apps, wallets, NFTs and a faucet" },
            { term: "Integration", description: "Web3 frontends and backends" },
          ]}
        />
      </Part>
      <Part name="How the chain works">
        <Text>
          Each block stores one area of work and the SHA-256 hash of the previous block, computed in your browser.
          Changing a word invalidates every block after it. Once the chain is valid, each block links to a related page.
        </Text>
      </Part>
    </>
  );
}

const tools = [
  { name: "upfirst", line: "Detects and fixes missing parts of a development setup, then starts the app." },
  { name: "agent-skills", line: "Reusable skills for coding agents, independent of vendor." },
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
        Written in TypeScript with React, Three.js and Livery, without a game engine or 3D model files. Terrain, trees,
        characters, cloth and weather are generated in the browser.
      </Text>
      <Facts
        items={[
          { term: "Grass", description: "152,000 instanced blades around the camera, with stable positions" },
          { term: "Water", description: "One shader, with analytic reflections for every lamp on the shore" },
          { term: "Seasons", description: "Each Livery theme sets foliage, sky, weather and clothing" },
          { term: "Characters", description: "Procedural animation from speed, terrain and wind" },
          { term: "Movement", description: "Custom physics at a fixed 120 Hz, covered by tests" },
          { term: "Sound", description: "Sampled instruments and footsteps, with generative music" },
          { term: "Speed", description: "Adaptive quality, based on measured frame time" },
          { term: "Access", description: "Every page works by keyboard, without 3D and without JavaScript" },
          {
            term: "Workflow",
            description: "Developed with AI coding agents. Types, tests and accessibility are checked on every change",
          },
        ]}
      />
      <Part name="Simulated and real parts">
        <Facts
          items={[
            {
              term: "Simulated",
              description:
                "The agents are scripted, and no AI model runs on this page. The repositories at Vulnt, letters at Misbelief, city at GeoScan and changes at the release gate are sample data",
            },
            {
              term: "Real",
              description:
                "The queue model at Wakeful, block hashes, zooid’s curves, rundiff’s line counts and the Livery components",
            },
          ]}
        />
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
  contact: { title: "Contact", line: "Roles, projects and questions.", Body: Contact },
  wakeful: {
    title: "Wakeful",
    line: "Site reliability training on a simulated production system.",
    status: <Open />,
    here: "Slow the payment service down at the lever, watch the failure spread, then recover.",
    Body: Wakeful,
  },
  antipode: {
    title: "Antipode",
    line: "Hands-on Cloudflare training in a browser simulation.",
    status: <Open />,
    here: "Request a page at the desk, then serve it from the nearest location and compare latency.",
    Body: Antipode,
  },
  meadow: {
    title: "rundiff",
    line: "Shows which changed lines in a dependency update your project executes.",
    status: <Open />,
    here: "Each light is a changed line. Run the tests at the desk to keep only the executed ones.",
    Body: Rundiff,
  },
  livery: {
    title: "Livery",
    line: "A themeable design system for React.",
    status: <Open />,
    here: "Step on a theme to apply it to the whole valley.",
    Body: Livery,
  },
  chain: {
    title: "Track record",
    line: "Nine areas of experience.",
    here: "One block was altered. Find it by its hash to raise the bridge to the Software Factory.",
    Body: Chain,
  },
  tools: { title: "Open-source tools", line: "Developer and agent tooling.", Body: Tools },
  factory: {
    title: "Software Factory",
    line: "Autonomous software engineering, with verified and controlled releases.",
    status: <InProgress />,
    here: "Place an order at the desk, and follow it from specification to release.",
    Body: Factory,
  },
  feint: {
    title: "Feint",
    line: "Measures whether people review the permissions they give coding agents.",
    status: <Open />,
    here: "Review the agents’ requests at the gate. One of them is a test.",
    Body: Feint,
  },
  misbelief: {
    title: "Misbelief",
    line: "Hands-on cybersecurity training: exploit, understand, fix.",
    status: <InDevelopment />,
    here: "Exploit an access control flaw, find it in the code, and fix it.",
    Body: Misbelief,
  },
  vulnt: {
    title: "Vulnt",
    wide: true,
    line: "Vulnerability scanning and fix triage across all your repositories.",
    status: <Open />,
    here: "Scan the repositories from the lighthouse, then merge the fixes that are ready.",
    Body: Vulnt,
  },
  zooid: {
    title: "zooid",
    line: "A generative creature that grows with its GitHub community.",
    status: <Open />,
    here: "Go to the end of the pier for a flight over the valley.",
    Body: Zooid,
  },
  yard: { title: "Outside of work", line: "Sport, chess and puzzles.", Body: OffTheClock },
  arcade: {
    title: "Games",
    line: "Browser game design and development.",
    status: <Badge tone="success">Playable here</Badge>,
    here: "Take a free kick on the pitch, or pick up the phone by the wall.",
    Body: Games,
  },
  downside: {
    title: "Downside",
    line: "Tic-tac-toe where you choose which side is down.",
    status: <Open />,
    here: "Walk to any side of the tray, and drop an X. Each of the three positions has one winning move.",
    Body: Downside,
  },
  geoscan: {
    title: "GeoScan",
    line: "AI-powered crime forecasting, with a mobile application.",
    status: <Private>Academic project, private</Private>,
    here: "Run twelve weeks of reports on the table, and compare your prediction with the forecast.",
    Body: GeoScan,
  },
  dot: {
    title: "Dot",
    line: "An automated daily technology briefing.",
    status: <Private>Private, in daily use</Private>,
    here: "Generate a sample page at the desk, and read it.",
    Body: DotPage,
  },
  room: {
    title: "Back Room",
    line: "Private projects and product concepts.",
    status: <Private />,
    Body: BackRoom,
  },
  making: { title: "How this was built", line: "The engineering behind this valley.", Body: Making },
};
