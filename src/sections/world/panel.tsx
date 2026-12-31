import { ArrowLeft, X } from "lucide-react";
import * as React from "react";
import { cn } from "@/components/lib/cn";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";

export interface PanelProps {
  /** Its heading, which gets the focus when it opens. */
  title: string;
  status?: React.ReactNode;
  line?: string;
  /** For what needs more room, on a window that has it. */
  wide?: boolean | undefined;
  /** Back to all places. */
  onBack?: () => void;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * The one drawer of the valley. There is never a second one: whatever opens takes the place of what was open. The
 * valley goes on beside it, and one can still walk.
 */
export function Panel({ title, status, line, wide, onBack, onClose, footer, children }: PanelProps) {
  const id = React.useId();
  const heading = React.useRef<HTMLHeadingElement>(null);
  const body = React.useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: another title is another page, which begins at its top
  React.useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    body.current?.scrollTo?.(0, 0);
  }, [title]);
  const name = (
    <h2 ref={heading} id={id} tabIndex={-1} className="type-title text-balance">
      {title}
    </h2>
  );
  return (
    <section aria-labelledby={id} data-page className={cn("valley-panel surface", wide && "valley-panel-wide")}>
      <div className="flex items-center justify-between gap-3 px-2.5 pt-2.5">
        {onBack ? (
          <Button variant="ghost" onClick={onBack}>
            <ArrowLeft /> All places
          </Button>
        ) : (
          <div className="ps-2.5 pt-1.5">{name}</div>
        )}
        <IconButton label="Close" icon={<X />} onClick={onClose} tooltip={false} />
      </div>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: whatever scrolls can be reached with a keyboard */}
      <div ref={body} tabIndex={0} className="valley-panel-body px-5 pb-6">
        <header className={cn("pb-5", onBack && "pt-2")}>
          {onBack && name}
          {line && <p className="type-lead mt-2 text-pretty">{line}</p>}
          {status && <div className="mt-3">{status}</div>}
        </header>
        {children}
      </div>
      {footer && <footer className="border-separator border-t p-2.5">{footer}</footer>}
    </section>
  );
}
