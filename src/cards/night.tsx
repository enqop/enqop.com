import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { night } from "@/content/night";
import { Facts, Row, Strong, Text } from "./parts";

/** What a night says about whoever stood at the gate. */
export function verdict(live: readonly boolean[]) {
  const escaped = night.filter(({ good }, index) => live[index] && !good);
  const queued = night.filter(({ good }, index) => !live[index] && good);
  if (escaped.length)
    return {
      title: escaped.length === 1 ? "One faulty change was released" : `${escaped.length} faulty changes were released`,
      text: "Check who produced the evidence, and whether the change can be rolled back.",
    };
  if (queued.length > 1)
    return {
      title: "No incidents, but safe changes are still queued",
      text: "Holding every change is safe, but the review queue keeps growing.",
    };
  return {
    title: "Correct release decisions",
    text: "Verified, reversible changes were released, and the rest are held for review. Software Factory aims to make these decisions automatically, with a record of the evidence.",
  };
}

/** Somebody stands at the gate for one night, and decides what goes live without a person. */
export function Night() {
  const [live, setLive] = React.useState<readonly boolean[]>([]);
  const attempt = night[live.length];
  const begun = React.useRef(false);
  const heading = React.useRef<HTMLHeadingElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the next change is what somebody has to read now
  React.useEffect(() => {
    if (begun.current) heading.current?.focus({ preventScroll: true });
  }, [live.length]);
  const decide = (go: boolean) => {
    begun.current = true;
    setLive((before) => [...before, go]);
  };

  if (!attempt) {
    const { title, text } = verdict(live);
    return (
      <div className="surface flex flex-col gap-4 p-4">
        <h4 ref={heading} tabIndex={-1} className="type-heading">
          {title}
        </h4>
        <Text>{text}</Text>
        <ul className="divide-y divide-separator">
          {night.map(({ what, good, truth }, index) => (
            <li key={what} className="flex items-start justify-between gap-4 py-2.5">
              <span className="min-w-0">
                <span className="type-body block font-medium">{what}</span>
                {(live[index] || !good) && (
                  <span className="type-small block text-muted-foreground">
                    {live[index] ? truth : `Correctly held. ${truth}`}
                  </span>
                )}
              </span>
              <Badge tone={live[index] ? (good ? "success" : "destructive") : "neutral"}>
                {live[index] ? (good ? "Live" : "Escaped") : "Waits"}
              </Badge>
            </li>
          ))}
        </ul>
        <Row>
          <Button variant="outline" onClick={() => setLive([])}>
            Another night
          </Button>
        </Row>
      </div>
    );
  }

  return (
    <div className="surface flex flex-col gap-4 p-4">
      <p className="type-small text-muted-foreground tabular-nums">
        Change {live.length + 1} of {night.length}
      </p>
      <h4 ref={heading} tabIndex={-1} className="type-heading">
        {attempt.what}
      </h4>
      <Facts
        items={[
          { term: "The proof", description: attempt.proof },
          { term: "To undo it", description: <Strong>{attempt.undo}</Strong> },
        ]}
      />
      <Row>
        <Button onClick={() => decide(true)}>Release</Button>
        <Button variant="outline" onClick={() => decide(false)}>
          Wait for a person
        </Button>
      </Row>
    </div>
  );
}
