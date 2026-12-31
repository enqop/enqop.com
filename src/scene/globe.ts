/** Where things are on a planet, and how long an answer needs to get there. The sums are Antipode's. */
import { cities, dataCenters, observatory, type Place } from "@/content/earth";

export type Vector = readonly [x: number, y: number, z: number];

const RAD = Math.PI / 180;
const EARTH = 6371;
/** From somebody's home to the first real network, in milliseconds. */
const LAST_MILE = 6;
/** Connect, agree on a secret, ask. */
const TRIPS = 3;

export function toVector({ lat, lon }: Pick<Place, "lat" | "lon">): Vector {
  const around = Math.cos(lat * RAD);
  return [around * Math.sin(lon * RAD), Math.sin(lat * RAD), around * Math.cos(lon * RAD)];
}

export function kilometers(a: Place, b: Place) {
  const [ax, ay, az] = toVector(a);
  const [bx, by, bz] = toVector(b);
  return EARTH * Math.acos(Math.max(-1, Math.min(1, ax * bx + ay * by + az * bz)));
}

/** The place that is closest. */
export function nearest(to: Place, among: readonly Place[] = dataCenters) {
  return among.reduce((best, place) => (kilometers(to, place) < kilometers(to, best) ? place : best));
}

export interface Answer {
  from: Place;
  to: Place;
  ms: number;
}

/** What a visitor waits for the site: from the server in Chile, or from a data center nearby. */
export function answer(from: Place, nearby: boolean): Answer {
  const to = nearby ? nearest(from) : observatory;
  const roundTrip = 1 + 0.016 * kilometers(from, to);
  return { from, to, ms: Math.round(TRIPS * (roundTrip + LAST_MILE)) };
}

export { cities, dataCenters, observatory };
