import { ArrowUpRight, Check } from "lucide-react";
import portrait from "@/assets/portrait.webp";
import { Button, ButtonLink } from "@/components/ui/button";
import { type FindId, finds } from "@/content/finds";
import { profiles } from "@/content/links";
import type { CardProps } from "./index";
import { Facts, Part, Row, Strong, Text } from "./parts";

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
          I studied computer science with a specialisation in artificial intelligence. I build products end to end, and
          my focus now is autonomous software engineering: agents that do real work, and the controls that make that
          work safe to release.
        </Text>
      </div>
      <Row>
        <Button onClick={() => onVisit("factory")}>What I’m building now</Button>
        <Button variant="outline" onClick={() => onVisit("contact")}>
          Contact me
        </Button>
      </Row>
      <Part name="Experience">
        <Facts
          items={[
            {
              term: "AI and agents",
              description:
                "Agents that plan, build and review, the orchestration between them, and workflow automation",
            },
            {
              term: "Full-stack",
              description: "Frontends, APIs and databases, and the infrastructure and deployments behind them",
            },
            {
              term: "Blockchain",
              description: "Smart contracts, NFTs, games and a faucet, across Ethereum, Solana, Ronin and Canton",
            },
            {
              term: "Security",
              description: "Security tools for developers, and a platform for learning it hands-on",
            },
            { term: "Commerce", description: "Shopify storefronts and e-commerce" },
            {
              term: "Search",
              description: "Technical SEO, analytics, and optimising pages for speed, visibility and results",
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
          I work across the whole of a product: architecture, frontend, backend, data, APIs and deployment. That has
          included technical leadership, training the people who use what we built, and a talk on{" "}
          <Strong>software engineering best practices</Strong>.
        </Text>
        <Text>
          I use AI in every part of that, and I direct it the way I would direct a team: a clear outcome, an independent
          review, and evidence before anything is released.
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
      <Text>
        For a role, a product, or a question about anything in this valley. A message on X reaches me directly.
      </Text>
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
  { id: "lap", term: "Marathons", description: "I run them. The lake here is a shorter course" },
  { id: "chess", term: "Chess", description: "I’ve played in tournaments" },
  { id: "hoop", term: "Basketball", description: "I play it" },
  { id: "boards", term: "Taekwondo", description: "I practised it" },
  { id: "balloons", term: "Programming contests", description: "I competed in college" },
  { id: "bear", term: "Puzzle games", description: "I play them, and I design them" },
];

/** The person. Whoever plays in the yard sees it being ticked off. */
export function OffTheClock({ found }: CardProps) {
  return (
    <>
      <Text>Most of what I do outside of work is about practice, or about a problem that takes a while.</Text>
      <ul className="divide-y divide-separator">
        {life.map(({ id, term, description }) => (
          <li key={id} className="flex items-start justify-between gap-4 py-3 first:pt-0">
            <span>
              <span className="type-body block font-medium">{term}</span>
              <span className="type-body block text-muted-foreground">{description}</span>
            </span>
            {found.includes(id) && (
              <span className="type-small flex shrink-0 items-center gap-1 text-success-text">
                <Check aria-hidden className="size-3.5" /> Done
              </span>
            )}
          </li>
        ))}
      </ul>
      <Text className="type-small">You can try each of them somewhere in this valley.</Text>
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
