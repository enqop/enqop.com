import * as React from "react";
import { cn } from "@/components/lib/cn";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ToggleGroup } from "@/components/ui/toggle-group";
import { after, code, count, days, key, levels, repos, type Update, updates } from "@/content/vulnt";
import { Text } from "./parts";

/** One colour, from strong to weak, because these are four steps of the same thing. */
const shades = [
  "bg-destructive",
  "bg-[color-mix(in_oklab,var(--destructive)_74%,var(--card))]",
  "bg-[color-mix(in_oklab,var(--destructive)_54%,var(--card))]",
  "bg-[color-mix(in_oklab,var(--destructive)_36%,var(--card))]",
];
const TALL = 28;
const sum = (day: readonly number[]) => day.reduce((all, one) => all + one, 0);
function daysAgo(index: number, many: number) {
  const ago = many - 1 - index;
  return ago === 0 ? "Today" : ago === 1 ? "Yesterday" : `${ago} days ago`;
}

const states: Record<Update["state"] | "merged", { tone: Tone; name: string }> = {
  ready: { tone: "success", name: "Ready" },
  merged: { tone: "neutral", name: "Merged" },
  blocked: { tone: "warning", name: "Blocked" },
  unknown: { tone: "neutral", name: "Not checked" },
};

function Holes({ merged }: { merged: boolean }) {
  const shown = merged ? [...days.slice(0, -1), after] : days;
  const [picked, setPicked] = React.useState<number>();
  const index = picked ?? shown.length - 1;
  const day = shown[index] ?? after;
  return (
    <figure>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="type-label">Open vulnerabilities by day</span>
        <span className="type-small text-muted-foreground tabular-nums">
          {daysAgo(index, shown.length)}: {sum(day)}
        </span>
      </figcaption>
      <div
        className="mt-3 flex h-32 items-end gap-1.5 border-separator border-b"
        onPointerLeave={() => setPicked(undefined)}
      >
        {shown.map((counts, at) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a day is its place in the row
          <div key={at} className="flex h-full flex-1 flex-col justify-end" onPointerEnter={() => setPicked(at)}>
            <div
              className={cn(
                "flex flex-col gap-0.5 overflow-hidden rounded-t-sm transition-[height,opacity] duration-500",
                picked !== undefined && picked !== at && "opacity-50",
              )}
              style={{ height: `${(sum(counts) / TALL) * 100}%` }}
            >
              {counts.map((many, level) =>
                many ? <span key={levels[level]} className={shades[level]} style={{ flexGrow: many }} /> : null,
              )}
            </div>
          </div>
        ))}
      </div>
      <ul className="type-small mt-2.5 flex flex-wrap gap-x-4 gap-y-1">
        {levels.map((level, at) => (
          <li key={level} className="flex items-center gap-1.5 tabular-nums">
            <span aria-hidden className={cn("size-2.5 rounded-full", shades[at])} />
            {level} {day[at]}
          </li>
        ))}
      </ul>
      <table className="sr-only">
        <caption>Open vulnerabilities by day</caption>
        <thead>
          <tr>
            <th>Day</th>
            {levels.map((level) => (
              <th key={level}>{level}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((counts, at) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a day is its place in the row
            <tr key={at}>
              <th>{daysAgo(at, shown.length)}</th>
              {counts.map((many, level) => (
                <td key={levels[level]}>{many}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

type View = "overview" | "updates" | "code";

/** The dashboard of Vulnt, with fourteen repositories that don’t exist. It scans and merges like the real one looks. */
export function Dashboard() {
  const [view, setView] = React.useState<View>("overview");
  const [scanned, setScanned] = React.useState(repos.length);
  const [merged, setMerged] = React.useState(0);
  const [merging, setMerging] = React.useState(false);
  const ready = updates.filter(({ state }) => state === "ready");
  const scanning = scanned < repos.length;
  React.useEffect(() => {
    if (!scanning) return;
    const timer = setTimeout(() => setScanned((before) => before + 1), 150);
    return () => clearTimeout(timer);
  });
  React.useEffect(() => {
    if (!merging) return;
    if (merged >= ready.length) return setMerging(false);
    const timer = setTimeout(() => setMerged((before) => before + 1), 420);
    return () => clearTimeout(timer);
  });
  const left = ready.length - merged;
  const scan = () => {
    setMerged(0);
    setScanned(0);
  };

  return (
    <section aria-label="A sample of the dashboard" className="surface overflow-clip">
      <header className="flex flex-wrap items-center justify-between gap-3 border-separator border-b px-4 py-3">
        <ToggleGroup
          label="Part of the dashboard"
          size="sm"
          value={view}
          onValueChange={(value) => setView(value as View)}
          items={[
            { value: "overview", label: "Overview" },
            { value: "updates", label: "Updates" },
            { value: "code", label: "Code" },
          ]}
        />
        <span className="type-small ms-auto text-muted-foreground">Sample data</span>
        <Button size="sm" variant="outline" onClick={scan} disabled={scanning || merging} focusableWhenDisabled>
          Scan now
        </Button>
      </header>
      <p role="status" className="sr-only">
        {scanning
          ? `Scanning ${repos.length} repositories`
          : merging
            ? "Merging"
            : `${left} ${left === 1 ? "fix" : "fixes"} ready, 1 key to revoke`}
      </p>
      <div className="flex min-h-88 flex-col gap-5 p-4">
        {scanning ? (
          <div className="m-auto w-full max-w-72 text-center">
            <p className="type-heading tabular-nums">
              {scanned} of {repos.length}
            </p>
            <p className="mt-1 h-5 truncate font-mono text-muted-foreground text-sm">{repos[scanned]?.name}</p>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-foreground transition-[width] duration-150"
                style={{ width: `${(scanned / repos.length) * 100}%` }}
              />
            </div>
          </div>
        ) : view === "overview" ? (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <p className="type-title text-balance">
                {left
                  ? `${left} ${left === 1 ? "fix" : "fixes"} ready, 1 key to revoke`
                  : "Fixes merged, 1 key to revoke"}
              </p>
              <Button onClick={() => setMerging(true)} loading={merging} disabled={left === 0} focusableWhenDisabled>
                {left ? "Merge ready fixes" : "Merged"}
              </Button>
            </div>
            <Holes merged={left === 0} />
            <div className="rounded-control bg-muted p-3">
              <p className="type-label">Payment key in the Git history</p>
              <p className="mt-1 font-mono text-sm">{key.what}</p>
              <p className="type-small mt-1 text-muted-foreground">
                {key.where}. Revoke the key first, because deleting the line doesn’t remove it.
              </p>
            </div>
            <p className="type-small text-muted-foreground">
              {repos.length - count("unknown")} of {repos.length} repositories checked. “playground” couldn’t be cloned,
              so it isn’t reported as safe.
            </p>
          </>
        ) : view === "updates" ? (
          <ul className="-my-3 divide-y divide-separator">
            {updates.map((update) => {
              const at = ready.indexOf(update);
              const { tone, name } = states[at >= 0 && at < merged ? "merged" : update.state];
              return (
                <li key={update.repo} className="flex items-start justify-between gap-4 py-3">
                  <span className="min-w-0">
                    <span className="block font-mono text-sm">{update.repo}</span>
                    <span className="type-small block">{update.change}</span>
                    <span className="type-small block text-muted-foreground">{update.why}</span>
                  </span>
                  <Badge tone={tone}>{name}</Badge>
                </li>
              );
            })}
          </ul>
        ) : (
          <>
            <ul className="-my-3 divide-y divide-separator">
              {code.map(({ where, what }) => (
                <li key={where} className="py-3">
                  <span className="type-body block font-medium">{what}</span>
                  <span className="block break-all font-mono text-muted-foreground text-sm">{where}</span>
                </li>
              ))}
            </ul>
            <Text className="type-small">Pattern matches need manual review.</Text>
          </>
        )}
      </div>
    </section>
  );
}
