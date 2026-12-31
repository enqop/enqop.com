/** A number from 0 to 1 that belongs to an index, and is the same on every visit. */
export function luckOf(index: number, seed = 0) {
  const x = Math.sin(index * 127.1 + seed * 311.7 + 1.7) * 43758.5453;
  return x - Math.floor(x);
}

/** A row of such numbers. */
export function createLuck(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}
