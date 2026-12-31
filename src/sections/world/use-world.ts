import * as React from "react";
import { type ThemeName, themes } from "@/cards";
import { type CardId, isCard } from "@/content/checks";
import type { View, World } from "@/world/world";
import { useSettings } from "./settings";

/** The words at the start are on the left, so what they are about stands more to the right. */
const START = 0.23;
/** On a narrow window the words lie below, so they stand higher. */
const LIFT = -0.25;

/** What the browser says when it has no WebGL at all. */
const NONE = "WebGL is off";

/** Whether the valley is there: on its way, there, or not possible in this browser. */
export type Presence = "coming" | "here" | "missing";

/** The same request that the valley makes later, so there is only ever one of them. */
const canDraw = (canvas: HTMLCanvasElement) =>
  Boolean(canvas.getContext("webgl2", { antialias: false, powerPreference: "high-performance" }));

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const fromAddress = () => {
  const id = decodeURIComponent(location.hash.slice(1));
  return isCard(id) ? id : undefined;
};

/** The address names the page that is open, so that somebody can send it to somebody else. */
const toAddress = (card: CardId | undefined) =>
  history.replaceState(null, "", card ? `#${card}` : location.pathname + location.search);

/** The valley behind the page, and what the two tell each other. */
export function useWorld() {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const world = React.useRef<World>(undefined);
  const ready = React.useRef(false);
  /** What somebody wanted before the valley was there. */
  const wish = React.useRef<() => void>(undefined);
  const [presence, setPresence] = React.useState<Presence>("coming");
  /** Why there is no valley. */
  const [reason, setReason] = React.useState<string>();
  /** The first try has all the detail. When a graphics card gives up, the next one is as simple as possible. */
  const [attempt, setAttempt] = React.useState(0);
  /** Where somebody was when it did. */
  const last = React.useRef<{ x: number; z: number }>(undefined);
  const [waiting, setWaiting] = React.useState(false);
  const [view, setView] = React.useState<View>();
  /** What lies in the drawer. There is one drawer, so it is one thing. */
  const [drawer, setDrawer] = React.useState<CardId | "places">();
  const card = drawer === "places" ? undefined : drawer;
  const index = drawer === "places";
  const [muted, setMuted] = React.useState(false);
  const { mode, setMode, theme, setTheme } = useSettings();
  const now = React.useRef({ mode, theme });
  now.current = { mode, theme };

  /** Does it now, or as soon as the valley is there. Without a valley there is only the page. */
  const when = React.useCallback((act: (world: World) => void) => {
    if (ready.current && world.current) return act(world.current);
    wish.current = () => world.current && act(world.current);
    setWaiting(true);
  }, []);

  const show = React.useCallback((next: CardId | undefined) => {
    setDrawer(next);
    toAddress(next);
  }, []);

  /** The map and the list of places. The same button closes them again. */
  const toggleIndex = React.useCallback(() => {
    world.current?.controls.free();
    toAddress(undefined);
    setDrawer((drawer) => (drawer === "places" ? undefined : "places"));
  }, []);
  const flip = React.useCallback(() => setMode((mode) => (mode === "dark" ? "light" : "dark")), [setMode]);

  const visit = React.useCallback(
    (next: CardId) => {
      show(next);
      when((world) => {
        world.enter(true);
        world.visit(next);
      });
    },
    [show, when],
  );

  const close = React.useCallback(() => {
    show(undefined);
    world.current?.close();
  }, [show]);

  const enter = React.useCallback(() => when((world) => world.enter()), [when]);

  React.useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let gone = false;
    let stop: (() => void) | undefined;

    const give = (why: string) => {
      setReason(why);
      setPresence("missing");
      setWaiting(false);
    };

    const begin = async () => {
      if (!canDraw(element)) throw new Error(NONE);
      const { World, readCoats } = await import("@/world/world");
      // Letters that don't arrive are no reason to stop. The signs are written again when they come late.
      const letters = document.fonts?.load('600 20px "Mona Sans Variable"').catch(() => undefined);
      await Promise.race([letters, new Promise((go) => setTimeout(go, 1500))]);
      if (gone) return;
      const made = new World({
        canvas: element,
        calm: calm(),
        coats: readCoats(themes),
        gentle: attempt > 0,
        light: now.current.mode === "light",
        theme: now.current.theme,
      });
      const observer = new ResizeObserver(() => made.resize(element.clientWidth, element.clientHeight));
      const seen = () => made.run(document.visibilityState === "visible");
      const lost = (event: Event) => {
        event.preventDefault();
        made.run(false);
        if (attempt > 0) return give("The graphics card stopped twice");
        const { walking, walker } = made;
        if (walking) {
          last.current = { x: walker.x, z: walker.z };
          wish.current = () => world.current?.enter(true, last.current);
        }
        setPresence("coming");
        setAttempt(1);
      };
      made.onView = setView;
      made.onCard = (next) => show(next);
      made.onWear = (name) => setTheme(name as ThemeName);
      made.onLight = (light) => setMode(light ? "light" : "dark");
      made.onKey = (code) => {
        if (code === "KeyM") toggleIndex();
        if (code === "KeyL") flip();
        if (code === "KeyN") setMuted((muted) => !muted);
      };
      made.resize(element.clientWidth, element.clientHeight);
      if (window.innerWidth > 832) made.lean(START);
      else made.lean(0, LIFT);
      observer.observe(element);
      document.addEventListener("visibilitychange", seen);
      element.addEventListener("webglcontextlost", lost);
      world.current = made;
      made.onReady = () => {
        ready.current = true;
        setPresence("here");
        setWaiting(false);
        wish.current?.();
        wish.current = undefined;
      };
      seen();
      stop = () => {
        observer.disconnect();
        document.removeEventListener("visibilitychange", seen);
        element.removeEventListener("webglcontextlost", lost);
        made.dispose();
        ready.current = false;
        world.current = undefined;
      };
    };

    // The words come first. The valley takes a moment of hard work, and nothing else can happen during it.
    const timer = setTimeout(() => {
      begin().catch((error: unknown) => {
        if (gone) return;
        console.warn("The valley can’t be shown here.", error);
        give(error instanceof Error ? error.message : String(error));
      });
    }, 120);
    return () => {
      gone = true;
      clearTimeout(timer);
      stop?.();
    };
  }, [show, attempt, toggleIndex, flip, setMode, setTheme]);

  /** Once more, from the beginning. */
  const retry = React.useCallback(() => {
    setPresence("coming");
    setReason(undefined);
    setAttempt((attempt) => attempt + 1);
  }, []);

  React.useEffect(() => {
    const go = () => {
      const next = fromAddress();
      if (next) visit(next);
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, [visit]);

  // What lies over the valley covers a part of it. On a narrow window it lies below, and the middle stays.
  const walking = view?.walking === true;
  const covered = card !== undefined || index;
  React.useEffect(() => {
    const read = card !== undefined || walking;
    const lean = () => {
      const { innerWidth: width } = window;
      if (width <= 832) world.current?.lean(0, covered ? -0.3 : walking ? 0 : LIFT);
      else if (covered) world.current?.lean(read ? -Math.min(0.24, 240 / width) : START * 1.75);
      else world.current?.lean(walking ? 0 : START);
    };
    if (presence !== "missing") lean();
    window.addEventListener("resize", lean);
    return () => window.removeEventListener("resize", lean);
  }, [walking, card, covered, presence]);

  React.useEffect(() => {
    if (world.current) world.current.muted = muted;
  }, [muted]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the valley reads the colours of the page, which are these
  React.useEffect(() => {
    if (!world.current) return;
    world.current.light = mode === "light";
    world.current.repaint();
  }, [theme, mode]);

  /** From a page: the coat on the rail is another way to say the same. */
  const wear = React.useCallback(
    (name: ThemeName) => {
      if (world.current) world.current.wearTheme(name);
      else setTheme(name);
    },
    [setTheme],
  );

  React.useEffect(() => {
    if (!card && !index) return;
    const leave = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      close();
    };
    window.addEventListener("keydown", leave);
    return () => window.removeEventListener("keydown", leave);
  }, [card, index, close]);

  return {
    canvas,
    world,
    presence,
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
  };
}
