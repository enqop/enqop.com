import { ArrowUp, AtSign, Map as MapIcon, Moon, Sun, Volume2, VolumeX } from "lucide-react";
import * as React from "react";
import { cn } from "@/components/lib/cn";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Kbd } from "@/components/ui/kbd";
import { type CardId, checks, pages, questions } from "@/content/checks";
import { finds } from "@/content/finds";
import type { View, World } from "@/world/world";
import type { Mode } from "./settings";

export interface HudProps {
  view: View;
  world: React.RefObject<World | undefined>;
  /** Something else is open and has the attention. */
  busy: boolean;
  muted: boolean;
  onMuted: (muted: boolean) => void;
  mode: Mode;
  onMode: () => void;
  /** What lies in the drawer now. */
  open: CardId | "places" | undefined;
  onIndex: () => void;
  onVisit: (card: CardId) => void;
  onClose: () => void;
}

/** What somebody needs while they walk, and nothing else. */
export function Hud({ view, world, busy, muted, onMuted, mode, onMode, open, onIndex, onVisit, onClose }: HudProps) {
  const { prompt, line, place, passed, found, find, change, stage, morning, moved } = view;
  const news = finds.find(({ id }) => id === find);
  const below = stage !== "closed" && stage !== "risen";
  const contact = () => (open === "contact" ? onClose() : onVisit("contact"));
  const name = pages.find(({ id }) => id === place)?.name;
  return (
    <>
      <div className="valley-top">
        <div className="valley-words">
          <p className="type-label">
            Enrique Jose Ortega <span className="font-normal opacity-75 max-sm:hidden">Senior software engineer</span>
          </p>
          <p className="type-small mt-0.5 flex items-center gap-2.5">
            <span className="font-mono">{mode === "light" ? "12:00" : morning ? "06:00" : "05:59"}</span>
            {!morning && (
              <span
                role="img"
                aria-label={`${passed.length} of ${questions.length} demos are completed`}
                className="flex gap-1"
              >
                {questions.map(({ id }) => (
                  <span
                    key={id}
                    className={cn(
                      "size-2 rounded-full border border-current",
                      checks.some((check) => check.id === id && passed.includes(check.id))
                        ? "bg-current"
                        : "opacity-60",
                    )}
                  />
                ))}
              </span>
            )}
            {found.length > 0 && (
              <span className="tabular-nums opacity-75">
                {found.length} of {finds.length} found
              </span>
            )}
            {name && !below && <span className="opacity-75 max-sm:hidden">{name}</span>}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="secondary" onClick={onIndex} aria-expanded={open === "places"}>
            <MapIcon /> Places
          </Button>
          <Button
            variant="secondary"
            onClick={contact}
            aria-expanded={open === "contact"}
            aria-label="Contact"
            className="max-sm:size-(--control-height) max-sm:px-0"
          >
            <AtSign /> <span className="max-sm:hidden">Contact</span>
          </Button>
          <ModeButton mode={mode} onMode={onMode} />
          <IconButton
            variant="secondary"
            label={muted ? "Turn the sound on" : "Turn the sound off"}
            shortcut="N"
            tooltip="bottom"
            icon={muted ? <VolumeX /> : <Volume2 />}
            onClick={() => onMuted(!muted)}
          />
        </div>
      </div>

      <div className={cn("valley-bottom", busy && "valley-bottom-busy")}>
        <p aria-live="polite" className="valley-caption type-lead">
          {line}
        </p>
        {/* What can be done here is said as well, because it appears without anybody asking. */}
        <p role="status" className="sr-only">
          {!busy && prompt && [prompt.detail, prompt.label, prompt.other].filter(Boolean).join(". ")}
          {!busy && !prompt && change && `${change.what} ${change.state}`}
        </p>
        {prompt && !busy && (
          <div className="flex max-w-full flex-col items-center gap-3">
            {prompt.detail && (
              <code className="surface max-w-[min(46rem,100%)] px-4 py-3 text-start font-mono text-sm break-words text-foreground">
                {prompt.detail}
              </code>
            )}
            <div className="flex gap-2">
              <Button
                size="lg"
                variant={prompt.id === "approve" ? "signal" : "default"}
                onClick={() => world.current?.use()}
              >
                {prompt.label} <Kbd keys="E" className="only-keys" />
              </Button>
              {prompt.other && (
                <Button size="lg" variant="outline" onClick={() => world.current?.refuse()}>
                  {prompt.other} <Kbd keys="Q" className="only-keys" />
                </Button>
              )}
            </div>
          </div>
        )}
        {!moved && !busy && !prompt && <Hints />}
      </div>

      {news && !busy && (
        <div className="valley-find surface" role="status">
          <p className="type-small text-muted-foreground">
            Found, {found.length} of {finds.length}
          </p>
          <p className="type-subheading mt-0.5">{news.name}</p>
          <p className="type-body mt-1">{news.told}</p>
        </div>
      )}

      {change && !news && !busy && (
        <div className="valley-change valley-words type-small">
          <p className="font-medium">{change.what}</p>
          <p className="opacity-80">{change.state}</p>
        </div>
      )}

      {!busy && <Thumbs world={world} />}
    </>
  );
}

/** Day or night, for the page and for the whole valley. */
export const ModeButton = ({ mode, onMode }: Pick<HudProps, "mode" | "onMode">) => (
  <IconButton
    variant="secondary"
    label={mode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
    shortcut="L"
    tooltip="bottom"
    icon={mode === "dark" ? <Sun /> : <Moon />}
    onClick={onMode}
  />
);

const Hints = () => (
  <div className="valley-hints valley-words type-small">
    <p className="only-keys flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
      <span>
        <Kbd keys="W" /> <Kbd keys="A" /> <Kbd keys="S" /> <Kbd keys="D" /> run
      </span>
      <span>
        <Kbd keys="shift" /> sprint
      </span>
      <span>
        <Kbd keys="Space" /> jump, twice, and hold to glide
      </span>
      <span>
        Click to look around, <Kbd keys="Esc" /> to get the mouse back
      </span>
      <span>
        <Kbd keys="M" /> places, <Kbd keys="L" /> day and night
      </span>
    </p>
    <p className="only-fingers">Left thumb to run, right thumb to look around</p>
  </div>
);

/** What the hands do on a screen without keys. */
function Thumbs({ world }: Pick<HudProps, "world">) {
  const ring = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const valley = world.current;
    // It moves with every event of a finger, which is too often for React.
    valley?.onThumb((thumb) => {
      const { current } = ring;
      if (!current) return;
      current.hidden = !thumb;
      if (!thumb) return;
      const [x, y] = [thumb.toX - thumb.x, thumb.toY - thumb.y];
      const far = Math.min(1, 46 / Math.max(1, Math.hypot(x, y)));
      current.style.translate = `${thumb.x}px ${thumb.y}px`;
      (current.firstElementChild as HTMLElement).style.translate = `${x * far}px ${y * far}px`;
    });
    return () => {
      valley?.onThumb(undefined);
      // A page can open under a thumb that never comes up again.
      if (valley?.controls) valley.controls.pressed.jump = false;
    };
  }, [world]);
  const jump = (down: boolean) => () => {
    if (world.current) world.current.controls.pressed.jump = down;
  };
  return (
    <>
      <div ref={ring} hidden aria-hidden className="valley-thumb">
        <span />
      </div>
      <div className="valley-jump only-fingers">
        <IconButton
          label="Jump, and hold to glide"
          icon={<ArrowUp />}
          variant="outline"
          tooltip={false}
          onPointerDown={jump(true)}
          onPointerUp={jump(false)}
          onPointerCancel={jump(false)}
          onPointerLeave={jump(false)}
          onContextMenu={(event) => event.preventDefault()}
        />
      </div>
    </>
  );
}
