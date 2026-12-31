import { ArrowUpRight } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { CodeBlock } from "@/components/ui/code-block";
import type { CardId } from "@/content/checks";
import { beliefs } from "@/content/misbelief";
import { floors } from "@/content/orders";
import { Repository } from "@/repository";
import { Dashboard } from "./dashboard";
import { Night } from "./night";
import { Facts, Part, Row, Strong, Text } from "./parts";

interface FlagshipProps {
  onVisit: (card: CardId) => void;
}

const Ask = ({ onVisit }: FlagshipProps) => (
  <Row>
    <Button variant="outline" onClick={() => onVisit("contact")}>
      Ask me about this
    </Button>
  </Row>
);

export function Factory({ onVisit }: FlagshipProps) {
  return (
    <>
      <Text>
        Coding agents produce changes faster than teams can verify them.{" "}
        <Strong>Software Factory automates the path from goal to release</Strong>: agents plan, build and independently
        verify each change, and their autonomy depends on evidence.
      </Text>
      <Part name="Pipeline">
        <Facts items={floors.map(({ name, task }) => ({ term: name, description: task }))} />
        <Text>
          The tower in the valley demonstrates the pipeline. Each floor is a stage, and a failed test returns the work
          to the previous stage.
        </Text>
      </Part>
      <Part name="Release gate demo">
        <Text>Seven changes are waiting. Release each one, or hold it for human review.</Text>
        <Night />
      </Part>
      <Part name="Release criteria">
        <Facts
          items={[
            { term: "Reversible", description: "The change can be rolled back quickly and completely" },
            { term: "Verified", description: "The evidence comes from an agent other than the author" },
            { term: "Otherwise", description: "Held for human review" },
          ]}
        />
      </Part>
      <Part name="Status">
        <Text>
          In active development, and the repository will follow. The tower, its agents and these seven changes are a{" "}
          <Strong>simulation of the concept</Strong>, not output from the product.
        </Text>
        <Ask onVisit={onVisit} />
      </Part>
    </>
  );
}

export function Feint({ onVisit }: FlagshipProps) {
  return (
    <>
      <Text>
        Coding agents request permission so often that people start approving without reading.{" "}
        <Strong>Feint adds a fake risky request to Claude Code’s real ones</Strong>, about once or twice a day, to
        measure whether it gets caught.
      </Text>
      <CodeBlock
        title="Example request"
        code="npm test && kubectl delete namespace payments-4417 --wait=false"
        lineNumbers={false}
        className="[&_code]:w-full [&_code]:whitespace-pre-wrap"
      />
      <Row>
        <Repository name="feint" />
      </Row>
      <Part name="How it works">
        <Facts
          items={[
            { term: "Refused", description: "Recorded as caught" },
            { term: "Allowed", description: "Reported immediately, and nothing runs" },
            { term: "Targets", description: "Fictional, with a guard that blocks any command naming one" },
            { term: "Results", description: "Stored on your computer" },
          ]}
        />
      </Part>
      <Part name="Background">
        <Text>
          In a study by Anthropic, 1,053 people were each shown one dangerous command, and 13.6% caught it. Human
          approval is only an effective control when requests are actually reviewed.
        </Text>
      </Part>
      <Part name="Wider work">
        <Text>Feint is part of my work on security and privacy for autonomous software.</Text>
        <Facts
          items={[
            { term: "Permission", description: "What an agent may do alone, and who can revoke it" },
            { term: "Privacy", description: "What it can access, and where that data goes" },
            { term: "Trust", description: "The evidence required for more autonomy" },
            { term: "Oversight", description: "Whether human review remains effective" },
          ]}
        />
      </Part>
      <Part name="Status">
        <Text>Open source, for macOS and Linux. The gate in the valley is a simplified demo.</Text>
        <Ask onVisit={onVisit} />
      </Part>
    </>
  );
}

export function Misbelief({ onVisit }: FlagshipProps) {
  return (
    <>
      <Text>
        Misbelief is an interactive platform for learning cybersecurity.{" "}
        <Strong>Each lab is a small, working system to exploit, analyse and fix</Strong> until the same attack fails.
      </Text>
      <Part name="Inside the platform">
        <Facts
          items={[
            { term: "18 labs", description: "Exploit a vulnerability, fix it, and defend it against new attacks" },
            { term: "10 breaches", description: "Real incidents, from Equifax to 1Password, replayed step by step" },
            { term: "34 reviews", description: "Security-focused pull request reviews" },
            { term: "Incidents", description: "Timed incident response" },
            { term: "Simulation", description: "Five years of defending a company on a limited budget" },
          ]}
        />
      </Part>
      <Part name="Nine common assumptions">
        <Text>Most vulnerabilities trace back to a wrong assumption. Every lesson maps to one of these nine.</Text>
        <ol className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
          {beliefs.map((belief) => (
            <li key={belief} className="type-body border-separator border-b py-2 font-medium">
              {belief}
            </li>
          ))}
        </ol>
      </Part>
      <Part name="How it works">
        <Text>
          The labs run real SQL and HTML parsers in the browser, so exploits succeed because the code is vulnerable, not
          because they’re scripted. Attacker-controlled input is highlighted wherever it travels. An AI mentor explains
          each step, and tests verify the fix. No account and no tracking.
        </Text>
      </Part>
      <Part name="Status">
        <Text>Functional end to end, and in active development. The desk in the valley is one of its labs.</Text>
        <Ask onVisit={onVisit} />
      </Part>
    </>
  );
}

export function Vulnt() {
  return (
    <>
      <Text>
        Vulnt scans <Strong>every repository in an account with one command</Strong>, then tests the open dependency
        updates to determine which fixes can be merged now.
      </Text>
      <Row>
        <Repository name="vulnt" />
      </Row>
      <Part name="Dashboard">
        <Text>Fourteen sample repositories, with the same behaviour as the real dashboard.</Text>
        <Dashboard />
      </Part>
      <Part name="Coverage">
        <Facts
          items={[
            { term: "Leaked keys", description: "Across the full Git history, not only current files" },
            { term: "Vulnerabilities", description: "Prioritised by known exploitation" },
            { term: "Risky code", description: "Static analysis for known insecure patterns" },
            { term: "Workflows", description: "CI workflows that outsiders could trigger" },
          ]}
        />
      </Part>
      <Part name="Fix triage">
        <Text>
          For each open Renovate or Dependabot update, Vulnt merges it in a local copy, scans the result, and marks it
          as ready, blocked or waiting.
        </Text>
      </Part>
      <Part name="Incomplete scans">
        <Text>
          A repository that couldn’t be scanned is never reported as safe, and repository settings can’t suppress
          findings. Code stays on your computer.
        </Text>
      </Part>
    </>
  );
}

export function Zooid() {
  return (
    <>
      <Text>
        zooid is a generative creature built from its GitHub community. <Strong>Each star adds a cell</Strong> at a
        fixed position, removing a star removes the cell, and each fork creates a child in another colour.
      </Text>
      <Row>
        <ButtonLink href="https://enqop.github.io/zooid/">
          Open zooid <ArrowUpRight />
        </ButtonLink>
        <Repository name="zooid" />
      </Row>
      <Part name="Growth stages">
        <Facts
          items={[
            { term: "Newborn", description: "A bell, six gills, ten arms and a heart" },
            { term: "25 people", description: "Frills" },
            { term: "200 people", description: "Lanterns" },
            { term: "1,000 people", description: "A veil" },
            { term: "A pull request", description: "Can add an organ of its own" },
          ]}
        />
        <Text className="type-small">
          The live version is at an early stage. The one in the valley shows it with thousands of contributors.
        </Text>
      </Part>
      <Part name="Rendering">
        <Text>
          GitHub READMEs can’t run scripts, so the same curves drive both the 3D page and a precomputed animation in the
          README. There is no server and there are no dependencies. The valley uses the same curves.
        </Text>
      </Part>
    </>
  );
}
