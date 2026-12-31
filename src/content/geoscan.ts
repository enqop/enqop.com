/** A made-up city. The districts lie around its middle, and whoever stands beside one points at it. */
export const districts = [
  { name: "Harbour", weight: 0.16, peak: 1 },
  { name: "Old Town", weight: 0.2, peak: 22 },
  { name: "Station", weight: 0.31, peak: 19 },
  { name: "Campus", weight: 0.09, peak: 15 },
  { name: "Market", weight: 0.17, peak: 12 },
  { name: "Gardens", weight: 0.07, peak: 17 },
] as const;

export const WEEKS = 12;
/** The hour that everybody has to guess. */
export const HOUR = 19;

/** How likely each district is at an hour: how much happens there at all, and how near the hour is to its worst one. */
export function forecast(hour: number) {
  const raw = districts.map(({ weight, peak }) => {
    const off = Math.abs(((hour - peak + 36) % 24) - 12);
    return weight * (0.25 + 1.5 * Math.exp(-(off * off) / 14));
  });
  const sum = raw.reduce((a, b) => a + b, 0);
  return raw.map((value) => value / sum);
}

/** How likely every district is at each hour of a day, from midnight on. */
export const day = Array.from({ length: 24 }, (_, hour) => forecast(hour));

export const geoscan = {
  hello: "A city that doesn’t exist, with incidents that never happened. GeoScan is real, and it stays private.",
  history:
    "Twelve weeks of reports, one dot each. Walk around the table, and guess where the next evening will be busy.",
  right: "You saw it, too. The model says the same, and it also says how sure it is.",
  wrong: (name: string) =>
    `The model expects more around the ${name}. It weighs the hour, and not only the number of dots.`,
  end: "It forecasts places and hours. It says nothing about people, and that is the most important line in it.",
} as const;
