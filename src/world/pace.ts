/** Milliseconds of work before the browser gets its turn. Shorter than a frame, so the page stays quick meanwhile. */
const SLICE = 10;

/** After so long, everybody else has a turn as well, such as the page that shows how far it is. */
const POLITE = 60;

/** `yield` lets the browser draw, but comes back before anything else that waits. */
function turn(late: boolean) {
  const { scheduler } = globalThis as { scheduler?: { yield?: () => Promise<void> } };
  return (late ? undefined : scheduler?.yield?.()) ?? new Promise<void>((go) => setTimeout(go));
}

/** Called between two pieces of long work. It waits when the browser has waited long enough. */
export type Pace = () => Promise<void>;

export function createPace(signal: AbortSignal): Pace {
  let since = performance.now();
  let polite = since;
  return async () => {
    const now = performance.now();
    if (now - since < SLICE) return;
    const late = now - polite > POLITE;
    await turn(late);
    signal.throwIfAborted();
    since = performance.now();
    if (late) polite = since;
  };
}

/** Milliseconds of work in one frame, while somebody already walks. */
const SPARE = 5;

/** The same for work that can wait. Every frame is drawn first, and has the most of the time. */
export function createSparePace(signal: AbortSignal): Pace {
  let since = 0;
  return async () => {
    if (performance.now() - since < SPARE) return;
    await new Promise<void>((go) => requestAnimationFrame(() => setTimeout(go)));
    signal.throwIfAborted();
    since = performance.now();
  };
}
