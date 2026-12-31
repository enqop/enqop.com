import { ArrowUpRight } from "lucide-react";
import portrait from "@/assets/portrait.webp";
import { Button, ButtonLink } from "@/components/ui/button";
import { type FindId, finds } from "@/content/finds";
import { profiles } from "@/content/links";
import type { CardProps } from "./index";
import { Facts, Part, Row, Text } from "./parts";

export function Who({ onVisit }: CardProps) {
  return (
    <>
      <div className="flex flex-col items-start gap-4 sm:flex-row">
        <img
          src={portrait}
          alt="Enrique as a small child, in black and white"
          width={981}
          height={1080}
          loading="lazy"
          className="surface h-auto w-28 shrink-0"
        />
        <Text>
          I design and build full-stack products, from architecture to deployment, and hold a computer science degree
          with a specialisation in artificial intelligence. My current focus is autonomous software engineering: agent
          orchestration, independent verification and controlled releases.
        </Text>
      </div>
      <Row>
        <Button onClick={() => onVisit("factory")}>Current work</Button>
        <Button variant="outline" onClick={() => onVisit("contact")}>
          Contact me
        </Button>
      </Row>
      <Part name="Experience">
        <Facts
          items={[
            {
              term: "AI and agents",
              description: "Planning, coding and review agents, multi-agent orchestration and workflow automation",
            },
            {
              term: "Full-stack",
              description: "Frontends, APIs, databases, infrastructure and deployments",
            },
            {
              term: "Blockchain",
              description: "Smart contracts, web3 apps, wallets, NFTs and a faucet. Ethereum, Solana, Ronin and Canton",
            },
            {
              term: "Security",
              description: "Developer security tooling and a hands-on training platform",
            },
            { term: "Commerce", description: "Shopify storefronts and e-commerce" },
            {
              term: "Search",
              description: "Technical SEO, analytics, page speed and conversion",
            },
            {
              term: "Education",
              description: "Learning platforms with teacher booking, calendars and scheduling",
            },
            { term: "Mobile", description: "Apps for Android and iOS, native and cross-platform" },
          ]}
        />
      </Part>
      <Part name="How I work">
        <Text>
          I work across architecture, frontend, backend, data, APIs and deployment. I’ve also led technical work,
          trained end users and given a talk on software engineering best practices.
        </Text>
        <Text>
          I use AI agents throughout development, with defined acceptance criteria, independent review and automated
          tests before release.
        </Text>
      </Part>
      <Part name="Technologies">
        <Facts
          items={[
            { term: "Frontend", description: "TypeScript, React, Next.js, Vue, Nuxt, Angular" },
            { term: "Backend", description: "Node.js, NestJS, Go, Python, Django, Flask, Spring Boot, Laravel" },
            { term: "Contracts", description: "Solidity, Foundry, Hardhat, Chainlink" },
            { term: "Data", description: "PostgreSQL, MySQL, Oracle, SQLite, MongoDB" },
            { term: "Mobile", description: "Kotlin, Java, Swift, Ionic" },
            { term: "Operations", description: "Linux, AWS, DigitalOcean" },
          ]}
        />
      </Part>
    </>
  );
}

export function Contact() {
  return (
    <>
      <Text>For roles, product work or questions about a project, message me on X.</Text>
      <ul aria-label="Profiles" className="flex flex-col gap-2">
        {profiles.map(({ name, href, handle, what }, index) => (
          <li key={name}>
            <ButtonLink
              href={href}
              size="lg"
              variant={index === 0 ? "default" : "outline"}
              className="h-auto w-full justify-between py-3 text-start"
            >
              <span>
                <span className="block">
                  {name} <span className="font-normal opacity-70">{handle}</span>
                </span>
                <span className="type-small block font-normal opacity-70">{what}</span>
              </span>
              <ArrowUpRight />
            </ButtonLink>
          </li>
        ))}
      </ul>
    </>
  );
}

const life: readonly { id: FindId; term: string; description: string }[] = [
  { id: "lap", term: "Running", description: "A timed lap of the lake" },
  { id: "hoop", term: "Basketball", description: "The hoop in the yard" },
  { id: "boards", term: "Taekwondo", description: "Three boards to break" },
  { id: "chess", term: "Chess", description: "A mate in two" },
  { id: "balloons", term: "Programming contests", description: "Three contest problems" },
  { id: "bear", term: "Puzzle design", description: "Three doors, from 100 Doors, 1 Bear" },
];

/** The person. Whoever plays in the yard sees it being ticked off. */
export function OffTheClock({ found }: CardProps) {
  return (
    <>
      <Text>
        I run marathons, play basketball and have practised Taekwondo. I’ve played in chess tournaments, and competed in
        programming contests in college.
      </Text>
      <Part name="In the valley">
        <Facts
          items={life.map(({ id, term, description }) => ({
            term,
            description: found.includes(id) ? `${description} (completed)` : description,
          }))}
        />
      </Part>
    </>
  );
}

/** Everything that is hidden. What hasn’t been found only gives a hint. */
export function Finds({ found }: Pick<CardProps, "found">) {
  return (
    <ul className="flex flex-col gap-2.5">
      {finds.map(({ id, name, hint, told }) => {
        const seen = found.includes(id);
        return (
          <li key={id} className="flex gap-2.5">
            <span
              aria-hidden
              className={
                seen
                  ? "mt-1.5 size-2 shrink-0 rounded-full bg-foreground"
                  : "mt-1.5 size-2 shrink-0 rounded-full border border-input"
              }
            />
            <span className="type-small">
              <span className="block font-medium">{seen ? `${name}, found` : name}</span>
              <span className="block text-muted-foreground">{seen ? told : hint}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
