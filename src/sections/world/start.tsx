import { ArrowUpRight } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button, ButtonLink } from "@/components/ui/button";
import { profiles } from "@/content/links";
import { ModeButton } from "./hud";
import type { Mode } from "./settings";
import type { Presence } from "./use-world";

export interface StartProps {
  presence: Presence;
  /** How much of the valley is there, in percent. */
  loaded: number | undefined;
  /** Why there is no valley, if there is none. */
  reason: string | undefined;
  waiting: boolean;
  onEnter: () => void;
  onIndex: () => void;
  onRetry: () => void;
  mode: Mode;
  onMode: () => void;
}

/** Who this is about, and the two ways to go on: to walk, or to go straight to the work. */
export function Start({ presence, loaded, reason, waiting, onEnter, onIndex, onRetry, mode, onMode }: StartProps) {
  const possible = presence !== "missing";
  return (
    <header className="valley-start">
      <Avatar name="Enrique Jose Ortega" src="./enrique.webp" size="lg" decorative />
      <h1 className="valley-title mt-5">Enrique Jose Ortega</h1>
      <p className="type-lead lg:type-heading mt-3 max-w-[36ch]">
        Senior software engineer. I build AI agents, developer tools and full-stack products.
      </p>
      <div className="needs-script mt-7 flex flex-wrap items-center gap-2">
        {possible && (
          <Button size="lg" onClick={onEnter} loading={waiting}>
            Walk in
          </Button>
        )}
        <Button size="lg" variant={possible ? "outline" : "default"} onClick={onIndex}>
          Show me the work
        </Button>
        <ModeButton mode={mode} onMode={onMode} />
        {!possible && (
          <Button size="lg" variant="outline" onClick={onRetry}>
            Try 3D again
          </Button>
        )}
      </div>
      {/* Both have the same height, so nothing moves when it is done. */}
      <div className="needs-script mt-5 min-h-10">
        {presence === "coming" && loaded !== undefined ? (
          <div className="valley-loading pt-1">
            <div
              role="progressbar"
              aria-label="Loading the 3D scene"
              aria-valuenow={loaded}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-1 overflow-hidden rounded-full bg-muted"
            >
              <div className="h-full bg-foreground transition-[width] duration-200" style={{ width: `${loaded}%` }} />
            </div>
            <p className="type-small mt-2 tabular-nums">Loading the 3D scene, {loaded}%</p>
          </div>
        ) : (
          <p className="type-small max-w-[46ch] text-muted-foreground">
            {possible
              ? "Explore my projects in 3D and try their demos, or open the list. Best with sound."
              : `3D isn’t available here, so the valley stays a picture. Every project still has its page. (${reason})`}
          </p>
        )}
      </div>
      <nav aria-label="Profiles" className="-ms-3 mt-3">
        <ul className="flex flex-wrap">
          {profiles.map(({ name, href }) => (
            <li key={name}>
              <ButtonLink href={href} variant="ghost">
                {name} <ArrowUpRight />
              </ButtonLink>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
