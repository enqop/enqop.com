import * as React from "react";
import { type ThemeName, themes } from "@/cards";
import { type CardId, isCard } from "@/content/checks";
import type { View, World } from "@/world/world";
import { usePlace } from "./place";
import { useSettings } from "./settings";

/** The words at the start are on the left, so what they are about stands more to the right. */
const START = 0.23;
/** On a narrow window the words lie below, so they stand higher. */
const LIFT = -0.25;
/** On a phone, what is said lies over the lower part. This keeps their feet above it. */
const STEP_UP = -0.05;

/** What the browser says when it has no WebGL at all. */
const NONE = "WebGL is off";

/** Whether the valley is there: on its way, there, or not possible in this browser. */
export type Presence = "coming" | "here" | "missing";

/** The same request that the valley makes later, so there is only ever one of them. */
const canDraw = (canvas: HTMLCanvasElement) =>
  Boolean(canvas.getContext("webgl2", { antialias: false, powerPreference: "high-performance" }));

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const fromAddress = () => {
  // Anybody can write an address, so it can be anything.
  const id = location.hash.slice(1).toLowerCase();
  return isCard(id) ? id : undefined;
};

/** Somebody with little data decides first whether they want the valley. */
const thrifty = () => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true;

/** Whether a page lies below the valley, as in the styles, and not beside it. */
const stacked = () => window.innerWidth <= 832 && window.innerHeight > 480;

/** The valley behind the page, and what the two tell each other. */
export function useWorld() {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const world = React.useRef<World>(undefined);
  const ready = React.useRef(false);
  /** What somebody wanted before the valley was there. */
  const wish = React.useRef<() => void>(undefined);
  /** Brings somebody back to where they were when the graphics card gave up. */
  const back = React.useRef<() => void>(undefined);
  /** Loads the valley, if it waits to be asked. */
  const load = React.useRef<() => void>(undefined);
  const [presence, setPresence] = React.useState<Presence>("coming");
  /** Why there is no valley. */
  const [reason, setReason] = React.useState<string>();
  /** The first try has all the detail. When a graphics card gives up, the next one is as simple as possible. */
  const [attempt, setAttempt] = React.useState(0);
  /** Where somebody was when it did. */
  const last = React.useRef<{ x: number; z: number }>(undefined);
  const [waiting, setWaiting] = React.useState(false);
  /** How much of the valley is there, in percent. Nothing while it waits to be asked for. */
  const [loaded, setLoaded] = React.useState<number | undefined>(0);
  const [view, setView] = React.useState<View>();
  /** What lies in the drawer. There is one drawer, so it is one thing. */
  const [drawer, setDrawer] = React.useState<CardId | "places">();
  const card = drawer === "places" ? undefined : drawer;
  const index = drawer === "places";
  const [muted, setMuted] = React.useState(false);
  const silent = React.useRef(muted);
  silent.current = muted;
  const place = usePlace(drawer, setDrawer);
  const { mode, setMode, theme, setTheme } = useSettings();
  const now = React.useRef({ mode, theme });
  now.current = { mode, theme };

  /** Does it now, or as soon as the valley is there. Without a valley there is only the page. */
  const when = React.useCallback((act: (world: World) => void) => {
    if (ready.current && world.current) return act(world.current);
    wish.current = () => world.current && act(world.current);
    load.current?.();
    setWaiting(true);
  }, []);

  /** Whatever they wanted before, they want something else now. */
  const forget = React.useCallback(() => {
    wish.current = undefined;
    setWaiting(false);
  }, []);

  /** The map and the list of places. The same button closes them again. */
  const toggleIndex = React.useCallback(() => {
    world.current?.controls.free();
    if (place.open()) world.current?.close();
    forget();
    place.toggle();
  }, [forget, place]);
  const flip = React.useCallback(() => setMode((mode) => (mode === "dark" ? "light" : "dark")), [setMode]);

  const visit = React.useCallback(
    (next: CardId) => {
      place.show(next);
      when((world) => {
        world.enter(true);
        world.visit(next);
      });
    },
    [place, when],
  );

  const close = React.useCallback(() => {
    forget();
    place.show(undefined);
    world.current?.close();
  }, [forget, place]);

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
      setLoaded(0);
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
      const lost = (event: Event) => {
        event.preventDefault();
        made.run(false);
        if (attempt > 0) return give("The graphics card stopped twice");
        const { walking, walker } = made;
        if (walking) {
          last.current = { x: walker.x, z: walker.z };
          back.current = () => world.current?.enter(true, last.current);
        }
        setPresence("coming");
        setLoaded(0);
        setAttempt(1);
      };
      element.addEventListener("webglcontextlost", lost);
      // Whoever leaves meanwhile doesn't need the rest of it.
      stop = () => {
        element.removeEventListener("webglcontextlost", lost);
        made.dispose();
      };
      try {
        await made.build((share) => setLoaded(Math.round(share * 100)));
      } catch (error) {
        if (gone) return;
        throw error;
      }
      if (gone) return;
      const observer = new ResizeObserver(() => made.resize(element.clientWidth, element.clientHeight));
      const seen = () => made.run(document.visibilityState === "visible");
      made.onView = setView;
      made.onCard = (next) => place.show(next);
      made.muted = silent.current;
      made.onWear = (name) => setTheme(name as ThemeName);
      made.onLight = (light) => setMode(light ? "light" : "dark");
      made.onKey = (code) => {
        if (code === "KeyM") toggleIndex();
        if (code === "KeyL") flip();
        if (code === "KeyN") setMuted((muted) => !muted);
      };
      made.resize(element.clientWidth, element.clientHeight);
      if (stacked()) made.lean(0, LIFT);
      else made.lean(START);
      observer.observe(element);
      document.addEventListener("visibilitychange", seen);
      world.current = made;
      made.onReady = () => {
        ready.current = true;
        setPresence("here");
        setWaiting(false);
        back.current?.();
        wish.current?.();
        back.current = wish.current = undefined;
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

    // The words come first.
    const start = () => {
      load.current = undefined;
      begin().catch((error: unknown) => {
        if (gone) return;
        console.warn("The valley can’t be shown here.", error);
        give(error instanceof Error ? error.message : String(error));
      });
    };
    if (thrifty()) {
      load.current = start;
      setLoaded(undefined);
    }
    // The download doesn't have to wait for the words.
    else void import("@/world/world").catch(() => undefined);
    const timer = thrifty() ? undefined : setTimeout(start, 120);
    return () => {
      gone = true;
      clearTimeout(timer);
      stop?.();
    };
  }, [place, attempt, toggleIndex, flip, setMode, setTheme]);

  /** Once more, from the beginning. */
  const retry = React.useCallback(() => {
    setPresence("coming");
    setLoaded(0);
    setReason(undefined);
    setAttempt((attempt) => attempt + 1);
  }, []);

  React.useEffect(() => {
    const go = () => {
      const next = fromAddress();
      if (next) return visit(next);
      const open = place.open();
      place.leave();
      if (open) world.current?.close();
    };
    if (location.hash) go();
    // The buttons of the browser, and an address that somebody writes.
    window.addEventListener("popstate", go);
    return () => window.removeEventListener("popstate", go);
  }, [visit, place]);

  // What lies over the valley covers a part of it. On a narrow window it lies below, and the middle stays.
  const walking = view?.walking === true;
  const covered = card !== undefined || index;
  React.useEffect(() => {
    const read = card !== undefined || walking;
    const lean = () => {
      const { innerWidth: width } = window;
      if (stacked()) world.current?.lean(0, covered ? -0.3 : walking ? STEP_UP : LIFT);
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

  // What is behind a page can't be used by accident.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new valley has to hear it too
  React.useEffect(() => {
    if (world.current) world.current.busy = covered;
  }, [covered, presence]);

  // Before somebody walks, the valley doesn't listen to keys yet, and these two work everywhere.
  React.useEffect(() => {
    if (walking) return;
    const press = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, select")) return;
      if (event.code === "KeyL") flip();
      if (event.code === "KeyM") toggleIndex();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [walking, flip, toggleIndex]);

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
  };
}
