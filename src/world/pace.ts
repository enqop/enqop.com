/** Milliseconds of work before the browser gets its turn. Shorter than a frame, so the page stays quick meanwhile. */
const SLICE = 10;

const turn = () => {
  const { scheduler } = globalThis as { scheduler?: { yield?: () => Promise<void> } };
  return scheduler?.yield?.() ?? new Promise<void>((go) => setTimeout(go));
};

/** Called between two pieces of long work. It waits when the browser has waited long enough. */
export type Pace = () => Promise<void>;

export function createPace(signal: AbortSignal): Pace {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < SLICE) return;
    await turn();
    signal.throwIfAborted();
    since = performance.now();
  };
}
