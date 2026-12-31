/**
 * Wakeful's ticket shop in small. People ask, workers answer, and everybody else waits in line.
 * Nothing here says that the shop goes down. It does when more comes in than fits.
 */

export const services = [
  "edge",
  "balancer",
  "web",
  "catalog",
  "cache",
  "database",
  "checkout",
  "queue",
  "worker",
  "payments",
] as const;
export type Service = (typeof services)[number];
export type State = "well" | "strained" | "failing";

/** Buyers a second, workers, and how long a purchase keeps one of them busy, in seconds. */
export const BUYERS = 40;
export const WORKERS = 100;
const PURCHASE = { fast: 0.45, slow: 8.1 };
/** The line refuses more people than this. */
export const ROOM = 400;
/** A buyer who has waited longer than this has already left. */
const PATIENCE = 4;

export interface Health {
  /** Share of the checkout workers with something to do. */
  busy: number;
  /** People in the line for them. */
  waiting: number;
  /** Seconds for one payment. */
  payment: number;
  /** Seconds from the wish to buy until the ticket. */
  wait: number;
  /** Share of the buyers who get a ticket. */
  sold: number;
  states: Record<Service, State>;
}

export class System {
  slow = false;
  private working = BUYERS * PURCHASE.fast;
  private waiting = 0;
  private sold = 1;

  /** Lets seconds go by. */
  pass(seconds: number) {
    const steps = Math.ceil(seconds / 0.05);
    for (let i = 0; i < steps; i++) this.step(seconds / steps);
  }

  private step(delta: number) {
    const purchase = this.slow ? PURCHASE.slow : PURCHASE.fast;
    this.working -= (this.working / purchase) * delta;
    this.waiting = Math.min(ROOM, this.waiting + BUYERS * delta);
    const next = Math.min(this.waiting, WORKERS - this.working);
    this.working += next;
    this.waiting -= next;
    // Tickets sold is an average over the last moments, as on any dashboard.
    const patient = this.wait <= PATIENCE ? 1 : 0;
    this.sold += (patient - this.sold) * Math.min(1, delta);
  }

  private get wait() {
    const purchase = this.slow ? PURCHASE.slow : PURCHASE.fast;
    return purchase + (this.waiting * purchase) / WORKERS;
  }

  get health(): Health {
    const { slow, waiting, wait, sold } = this;
    const checkout: State = waiting > 40 ? "failing" : slow ? "strained" : "well";
    return {
      busy: this.working / WORKERS,
      waiting,
      payment: slow ? PURCHASE.slow : PURCHASE.fast,
      wait,
      sold,
      states: {
        edge: "well",
        balancer: "well",
        web: waiting > 40 ? "strained" : "well",
        catalog: "well",
        cache: "well",
        database: "well",
        checkout,
        queue: "well",
        worker: "well",
        payments: slow ? "failing" : "well",
      },
    };
  }
}
