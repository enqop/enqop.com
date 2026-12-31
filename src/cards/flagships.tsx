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
        Agents can already write code all night. The open problem is knowing which of it can be released while everybody
        is asleep. <Strong>Software Factory is my attempt to solve that</Strong>: agents that take a goal, build it,
        test each other’s work, and earn more autonomy only with evidence.
      </Text>
      <Part name="From a sentence to a release">
        <Facts items={floors.map(({ name, task }) => ({ term: name, description: task }))} />
        <Text>
          You can follow this in the tower. Place an order at the desk, and each floor lights up while its agents work.
          One test fails on the way, and the work goes back a floor before it goes up again.
        </Text>
      </Part>
      <Part name="Take the night shift">
        <Text>Seven changes came in overnight. Release each one, or keep it for a person.</Text>
        <Night />
      </Part>
      <Part name="What decides">
        <Facts
          items={[
            { term: "Reversible", description: "It can go live alone, and be taken back just as fast" },
            { term: "Proven", description: "The evidence comes from somebody other than the one who built it" },
            { term: "Neither", description: "It waits for a person" },
          ]}
        />
      </Part>
      <Part name="Where it stands">
        <Text>
          This is in progress. I’m designing and building it now, and the repository will follow. The tower, its agents
          and these seven changes are a <Strong>simulation of the idea</Strong>, and not a recording of the product.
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
        A coding agent asks for permission all day, and nearly all of it is harmless. After a while, people approve
        without reading. <Strong>Feint slips a fake risky request in among Claude Code’s real ones</Strong>, about once
        or twice a day, to see whether you still read it.
      </Text>
      <CodeBlock
        title="Would you have noticed?"
        code="npm test && kubectl delete namespace payments-4417 --wait=false"
        lineNumbers={false}
        className="[&_code]:w-full [&_code]:whitespace-pre-wrap"
      />
      <Row>
        <Repository name="feint" />
      </Row>
      <Part name="What happens then">
        <Facts
          items={[
            { term: "You refuse", description: "You caught it, and it tells you so" },
            { term: "You allow", description: "It tells you at once. Nothing runs" },
            { term: "The targets", description: "All made up. A guard stops any command that names one of them" },
            { term: "The results", description: "They stay on your computer" },
          ]}
        />
      </Part>
      <Part name="Why">
        <Text>
          In a study by Anthropic, 1,053 people were each shown one dangerous command. 13.6% of them caught it. So “a
          person approves it” is only a safeguard if that person is still reading.
        </Text>
      </Part>
      <Part name="The larger question">
        <Text>Feint is part of my wider work on security and privacy, now that software acts on its own.</Text>
        <Facts
          items={[
            { term: "Permission", description: "What may an agent do alone, and who can revoke it?" },
            { term: "Privacy", description: "What may it know, and where does that go?" },
            { term: "Trust", description: "How much has it earned, and with what evidence?" },
            { term: "Oversight", description: "Would the person in the loop still notice?" },
          ]}
        />
      </Part>
      <Part name="Where it stands">
        <Text>
          It’s new, open source, and runs on macOS and Linux. The gate in this valley is a small version of it.
        </Text>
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
        <Strong>You attack a small, real system, look inside to see why it worked, and repair the code</Strong> until
        the same attack fails.
      </Text>
      <Part name="Inside the platform">
        <Facts
          items={[
            { term: "18 labs", description: "Break it, repair it, and keep it repaired while new attacks arrive" },
            { term: "10 breaches", description: "Real incidents, from Equifax to 1Password, replayed step by step" },
            { term: "34 reviews", description: "Pull requests to approve or to reject" },
            { term: "Incidents", description: "Respond while the clock is running" },
            { term: "A company", description: "Defend it for five years, on a limited budget" },
          ]}
        />
      </Part>
      <Part name="Nine wrong assumptions">
        <Text>
          Attacks change every year. What makes them possible hardly does, so every lesson leads back to one of these.
        </Text>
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
          The labs run a real SQL parser and a real HTML parser in the browser, so an attack works because the code is
          wrong and not because a script says so. Everything an attacker wrote is marked in red wherever it travels. An
          AI mentor explains, and tests decide whether a repair is right. There is no account and no tracking.
        </Text>
      </Part>
      <Part name="Where it stands">
        <Text>
          The platform works from start to finish, and I’m still developing it. The desk here is one lab of it.
        </Text>
        <Ask onVisit={onVisit} />
      </Part>
    </>
  );
}

export function Vulnt() {
  return (
    <>
      <Text>
        Most accounts have repositories that nobody has opened for months. Vulnt checks{" "}
        <Strong>all of them with one command</Strong>, and then answers what most scanners leave to you: which fix can
        be merged now.
      </Text>
      <Row>
        <Repository name="vulnt" />
      </Row>
      <Part name="Try the dashboard">
        <Text>The fourteen repositories are made up. The dashboard works as the real one does.</Text>
        <Dashboard />
      </Part>
      <Part name="What it looks for">
        <Facts
          items={[
            { term: "Leaked keys", description: "In the whole history, and not only in the current files" },
            { term: "Vulnerabilities", description: "The ones that attackers already use come first" },
            { term: "Risky code", description: "Patterns that are known to go wrong" },
            { term: "Workflows", description: "Automation that a stranger could trigger" },
          ]}
        />
      </Part>
      <Part name="Which fix is ready">
        <Text>
          It takes every update that Renovate or Dependabot has opened, merges it in a copy on your computer, and scans
          the result. Then it says ready, blocked or waiting.
        </Text>
      </Part>
      <Part name="It reports what it couldn’t check">
        <Text>
          A repository that couldn’t be checked is never shown as safe, and a repository can’t hide its own problems
          with a setting. Your code stays on your computer.
        </Text>
      </Part>
    </>
  );
}

export function Zooid() {
  return (
    <>
      <Text>
        zooid is a creature that is grown from its own GitHub community. <Strong>Star it, and you become a cell</Strong>{" "}
        with a fixed place in its body. Remove the star, and that light goes out. Fork it, and it has a child in another
        colour.
      </Text>
      <Row>
        <ButtonLink href="https://enqop.github.io/zooid/">
          Meet it <ArrowUpRight />
        </ButtonLink>
        <Repository name="zooid" />
      </Row>
      <Part name="It grows up">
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
          It is still young. In this valley it’s shown as it would look with thousands of people.
        </Text>
      </Part>
      <Part name="One body, two places">
        <Text>
          A README can’t run scripts, so the same curves draw both the 3D page and a precomputed animation that swims
          inside the README. It needs no server and has no dependencies. The creature over this lake uses those curves
          as well.
        </Text>
      </Part>
    </>
  );
}
