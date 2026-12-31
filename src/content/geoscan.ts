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
  hello: "This is a fictional city with synthetic data. GeoScan itself is private.",
  history: "Each dot is one report, over twelve weeks. Choose the district you expect to be busiest next evening.",
  right: "That matches the forecast, which also shows its probability.",
  wrong: (name: string) =>
    `The forecast is highest around the ${name}, because it weighs the hour as well as the total.`,
  end: "It forecasts places and times, never individuals.",
} as const;
