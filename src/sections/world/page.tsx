import { ArrowLeft, ArrowRight } from "lucide-react";
import { type CardProps, cards } from "@/cards";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { type CardId, pages } from "@/content/checks";
import { Panel } from "./panel";

export interface PageProps extends CardProps {
  card: CardId;
  /** Whether there is a valley around it. */
  there: boolean;
  /** To the map and the list. */
  onIndex: () => void;
  onClose: () => void;
}

const at = (index: number) => pages[(index + pages.length) % pages.length] ?? pages[0];

/** The page of a place, with the way to the one before and after it. */
export function Page({ card, there, onIndex, onClose, ...props }: PageProps) {
  const { title, line, status, here, wide, Body } = cards[card];
  const index = pages.findIndex(({ id }) => id === card);
  const [before, after] = [at(index - 1), at(index + 1)];
  return (
    <Panel
      title={title}
      line={line}
      status={status}
      wide={wide}
      onBack={onIndex}
      onClose={onClose}
      footer={
        <nav aria-label="Other places" className="flex items-center justify-between gap-2">
          <IconButton
            label={`Previous: ${before.name}`}
            icon={<ArrowLeft />}
            tooltip={false}
            onClick={() => props.onVisit(before.id)}
          />
          <span className="type-small text-muted-foreground tabular-nums">
            {index + 1} of {pages.length}
          </span>
          <Button variant="ghost" onClick={() => props.onVisit(after.id)}>
            Next: {after.name} <ArrowRight />
          </Button>
        </nav>
      }
    >
      <div className="flex flex-col gap-5">
        {there && here && (
          <p className="type-body rounded-control bg-muted px-3.5 py-3">
            <span className="font-medium">Try it here.</span> {here}
          </p>
        )}
        <Body {...props} />
      </div>
    </Panel>
  );
}
