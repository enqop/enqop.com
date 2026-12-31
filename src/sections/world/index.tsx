import * as React from "react";
import tall from "@/assets/valley-tall.webp";
import tallDay from "@/assets/valley-tall-day.webp";
import wide from "@/assets/valley-wide.webp";
import wideDay from "@/assets/valley-wide-day.webp";
import { cards } from "@/cards";
import { type CardId, pages } from "@/content/checks";
import { Hud } from "./hud";
import { IndexPanel } from "./index-panel";
import { Page } from "./page";
import { Start } from "./start";
import { useWorld } from "./use-world";

const NAME = "Enrique Jose Ortega";
const nothing = () => {};

/** All pages as plain HTML, for whoever comes without a script. The browser throws them away once there is one. */
function Plain() {
  const [plain, setPlain] = React.useState(true);
  React.useEffect(() => setPlain(false), []);
  if (!plain) return null;
  return (
    <div className="valley-plain">
      {pages.map(({ id }) => {
        const { title, line, status, Body } = cards[id];
        return (
          <article key={id} id={id}>
            <h2 className="type-title">{title}</h2>
            {status && <div className="mt-2">{status}</div>}
            <p className="type-lead mt-2 mb-5">{line}</p>
            <div className="flex flex-col gap-5">
              <Body onVisit={nothing} theme="onyx" onTheme={nothing} found={[]} />
            </div>
          </article>
        );
      })}
    </div>
  );
}

export function Valley() {
  const {
    canvas,
    world,
    presence,
    loaded,
    reason,
    attempt,
    retry,
    waiting,
    view,
    card,
    index,
    toggleIndex,
    mode,
    flip,
    muted,
    setMuted,
    theme,
    wear,
    visit,
    enter,
    close,
  } = useWorld();
  const frame = React.useRef<HTMLElement>(null);
  const there = presence === "here";
  const walking = there && view?.walking === true;
  const open = card !== undefined || index;
  /** Whatever was pressed to open the drawer gets the focus back, and the list remembers which page was read last. */
  const opener = React.useRef<Element>(null);
  const [read, setRead] = React.useState<CardId>();
  if (card && card !== read) setRead(card);
  const was = React.useRef(open);
  if (open && !was.current && typeof document !== "undefined") opener.current = document.activeElement;

  React.useEffect(() => {
    document.title = card ? `${cards[card].title} · ${NAME}` : `${NAME} · Senior software engineer`;
  }, [card]);

  // Once there is nothing to read any more, the keys belong to the valley again.
  React.useEffect(() => {
    const closed = was.current && !open;
    was.current = open;
    if (open) return;
    if (walking) return frame.current?.focus({ preventScroll: true });
    if (!closed) return;
    const { current } = opener;
    const button = current?.isConnected && current !== document.body ? current : frame.current?.querySelector("button");
    if (button instanceof HTMLElement) button.focus({ preventScroll: true });
  }, [walking, open]);

  return (
    <>
      <main
        ref={frame}
        tabIndex={-1}
        aria-label="The valley"
        className="valley"
        data-presence={presence}
        data-walking={walking || undefined}
        data-open={open || undefined}
      >
        <picture>
          <source media="(max-aspect-ratio: 4/5)" srcSet={mode === "dark" ? tall : tallDay} />
          <img src={mode === "dark" ? wide : wideDay} alt="" className="valley-picture" fetchPriority="high" />
        </picture>
        {/* A canvas whose graphics card gave up can't be used again. */}
        <canvas key={attempt} ref={canvas} className="valley-canvas" aria-hidden />
        {!walking && (
          <Start
            reason={reason}
            onRetry={retry}
            presence={presence}
            loaded={loaded}
            waiting={waiting}
            onEnter={enter}
            onIndex={toggleIndex}
            mode={mode}
            onMode={flip}
          />
        )}
        {walking && view && (
          <Hud
            view={view}
            world={world}
            busy={open}
            muted={muted}
            onMuted={setMuted}
            mode={mode}
            onMode={flip}
            open={index ? "places" : card}
            onIndex={toggleIndex}
            onVisit={visit}
            onClose={close}
          />
        )}
        {index && (
          <IndexPanel
            world={world}
            walking={walking}
            passed={view?.passed ?? []}
            found={view?.found ?? []}
            there={presence !== "missing"}
            read={read}
            onVisit={visit}
            onClose={close}
            onRestart={() => world.current?.restart()}
          />
        )}
        {card && (
          <Page
            card={card}
            there={presence !== "missing"}
            onIndex={toggleIndex}
            onClose={close}
            onVisit={visit as (card: CardId) => void}
            theme={theme}
            onTheme={wear}
            found={view?.found ?? []}
          />
        )}
      </main>
      <Plain />
    </>
  );
}
