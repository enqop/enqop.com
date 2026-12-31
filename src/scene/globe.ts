/** Where things are on a planet, and how long an answer needs to get there. The sums are Antipode's. */
import { cities, dataCenters, land, observatory, type Place } from "@/content/earth";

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

export function toPlace(name: string, [x, y, z]: Vector): Place {
  return { name, lat: Math.asin(Math.max(-1, Math.min(1, y))) / RAD, lon: Math.atan2(x, z) / RAD };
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

/** Evenly spread points on the ball, only where there is land. */
export function landDots(count: number): Vector[] {
  const bits = Uint8Array.from(atob(land), (letter) => letter.charCodeAt(0));
  const dots: Vector[] = [];
  for (let i = 0; i < count; i++) {
    const y = 1 - ((i + 0.5) / count) * 2;
    const around = i * Math.PI * (3 - Math.sqrt(5));
    const ring = Math.sqrt(1 - y * y);
    const dot: Vector = [Math.sin(around) * ring, y, Math.cos(around) * ring];
    const { lat, lon } = toPlace("", dot);
    const bit = Math.min(179, Math.floor(90 - lat)) * 360 + Math.min(359, Math.floor(lon + 180));
    if (((bits[bit >> 3] ?? 0) >> (7 - (bit & 7))) & 1) dots.push(dot);
  }
  return dots;
}

export { cities, dataCenters, observatory };
