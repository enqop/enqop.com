import type { CardId } from "./checks";

/** Where somebody stands to see each place, and what they look at. Heights of the ground are found there. */
export interface Stand {
  x: number;
  z: number;
  look: readonly [x: number, y: number, z: number];
}

export const stands: Record<CardId, Stand> = {
  cabin: { x: -4.6, z: 135, look: [-9, 16.4, 140.4] },
  contact: { x: 4.5, z: 132.2, look: [6.2, 16, 134.4] },
  livery: { x: -80.2, z: -64, look: [-94, 8.4, -74.4] },
  yard: { x: 23.4, z: 129.6, look: [40, 13.4, 133] },
  arcade: { x: -46.4, z: 104, look: [-48.5, 10.8, 122] },
  dot: { x: 31, z: -94, look: [35.2, 10, -110] },
  geoscan: { x: 92.9, z: -42.4, look: [98.8, 6.9, -47] },
  room: { x: 113.6, z: 48.2, look: [122, 9, 52] },
  tools: { x: 2.2, z: 145.6, look: [-1.6, 15.6, 149] },
  wakeful: { x: 72.6, z: 4.4, look: [96, 6.2, -2] },
  antipode: { x: -32.4, z: -107.2, look: [-34.6, 34, -122] },
  feint: { x: -98.9, z: 4, look: [-116, 9.4, 4] },
  misbelief: { x: -77.4, z: 75.6, look: [-94, 12, 92] },
  vulnt: { x: 81.4, z: -79.4, look: [92, 17, -90] },
  zooid: { x: 29.4, z: 56.4, look: [22, 15, 42] },
  chain: { x: -2.6, z: 99.5, look: [-9, 5.6, 90] },
  meadow: { x: 68.4, z: 84.6, look: [84, 8.4, 99] },
  making: { x: -4, z: 117, look: [6, 15.5, 60] },
  factory: { x: 1.2, z: 28, look: [-1, 9, 8] },
};
