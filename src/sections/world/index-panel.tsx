import { Check } from "lucide-react";
import * as React from "react";
import { Finds } from "@/cards/person";
import { Button } from "@/components/ui/button";
import { type CardId, type CheckId, pages } from "@/content/checks";
import { type FindId, finds } from "@/content/finds";
import { icons } from "@/content/icons";
import type { World } from "@/world/world";
import { ValleyMap } from "./map";
import { Panel } from "./panel";

export interface IndexPanelProps {
  world: React.RefObject<World | undefined>;
  walking: boolean;
  passed: readonly CheckId[];
  found: readonly FindId[];
  there: boolean;
  /** The page that was open before, so that nobody has to look for their place in the list. */
  read: CardId | undefined;
  onVisit: (card: CardId) => void;
  onClose: () => void;
  /** Everything as it was on the first night. */
  onRestart: () => void;
}

const groups = [...new Set(pages.map(({ group }) => group))];

/** Every place: on a map, and in a list for whoever would rather read. */
export function IndexPanel({
  world,
  walking,
  passed,
  found,
  there,
  read,
  onVisit,
  onClose,
  onRestart,
}: IndexPanelProps) {
  const [lit, setLit] = React.useState<CardId>();
  const [sure, setSure] = React.useState(false);
  const rows = React.useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when it opens
  React.useEffect(() => {
    const row = read && rows.current?.querySelector<HTMLElement>(`[data-row="${read}"]`);
    if (!row) return;
    row.focus({ preventScroll: true });
    row.scrollIntoView?.({ block: "center" });
  }, []);
  const map = there && <ValleyMap world={world} walking={walking} lit={lit} onVisit={onVisit} />;
  return (
    <Panel
      title={walking ? "Places" : "Work"}
      line={walking ? "Choose one, and you’ll fly there." : "Every project, with its own page."}
      onClose={onClose}
    >
      <div ref={rows} className="flex flex-col gap-6">
        {walking && map}
        {groups.map((group) => (
          <section key={group}>
            <h3 className="type-small text-muted-foreground">{group}</h3>
            <ul className="-mx-3 mt-1">
              {pages
                .filter((page) => page.group === group)
                .map(({ id, name, about }) => {
                  const Icon = icons[id];
                  return (
                    <li key={id}>
                      <Button
                        variant="ghost"
                        data-row={id}
                        onClick={() => onVisit(id)}
                        onPointerEnter={() => setLit(id)}
                        onPointerLeave={() => setLit(undefined)}
                        onFocus={() => setLit(id)}
                        onBlur={() => setLit(undefined)}
                        className="h-auto w-full items-center justify-start gap-3 px-3 py-2 text-start"
                      >
                        <Icon aria-hidden className="shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1">
                          <span className="block">{name}</span>
                          <span className="type-small block font-normal text-wrap text-muted-foreground">{about}</span>
                        </span>
                        {passed.some((check) => check === id) && (
                          <span className="type-small flex items-center gap-1 text-success-text">
                            <Check aria-hidden className="size-3.5" /> Done
                          </span>
                        )}
                      </Button>
                    </li>
                  );
                })}
            </ul>
          </section>
        ))}
        {!walking && map}
        {there && (
          <section className="border-separator border-t pt-5">
            <h3 className="type-subheading">
              Hidden in the valley: {found.length} of {finds.length} found
            </h3>
            <div className="mt-3">
              <Finds found={found} />
            </div>
          </section>
        )}
        {there && passed.length + found.length > 0 && (
          <div className="border-separator border-t pt-5">
            <Button
              variant="outline"
              onClick={() => (sure ? onRestart() : setSure(true))}
              onBlur={() => setSure(false)}
            >
              {sure ? "Yes, forget what I found" : "Start again from the beginning"}
            </Button>
          </div>
        )}
      </div>
    </Panel>
  );
}
