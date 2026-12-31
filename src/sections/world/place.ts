import * as React from "react";
import type { CardId } from "@/content/checks";

export type Drawer = CardId | "places" | undefined;

const plain = () => location.pathname + location.search;

/**
 * What lies in the drawer, and the address that names it, so that somebody can send it to somebody else. Opening the
 * drawer is one step in the history, however many pages somebody reads in it. So Back closes it, and a second Back
 * leaves.
 */
export function usePlace(drawer: Drawer, setDrawer: (drawer: Drawer) => void) {
  const now = React.useRef(drawer);
  /** The step is on its way out, which the browser does a moment later. */
  const leaving = React.useRef(false);
  return React.useMemo(() => {
    const write = (next: Drawer) => {
      const address = next && next !== "places" ? `#${next}` : plain();
      const stepped = history.state?.drawer === true;
      if (!next) {
        if (stepped) {
          leaving.current = true;
          history.back();
        } else history.replaceState(null, "", address);
      } else if (leaving.current) return;
      else if (stepped) history.replaceState({ drawer: true }, "", address);
      else if (address !== location.hash) history.pushState({ drawer: true }, "", address);
    };
    const show = (next: Drawer) => {
      if (next === now.current) return;
      now.current = next;
      setDrawer(next);
      write(next);
    };
    return {
      show,
      /** Whether anything lies in the drawer. */
      open: () => now.current !== undefined,
      toggle: () => show(now.current === "places" ? undefined : "places"),
      /** The browser went to an address without a page. */
      leave: () => {
        const again = leaving.current ? now.current : undefined;
        leaving.current = false;
        // Something else was opened before the browser was done.
        if (again) return write(again);
        if (location.hash) history.replaceState(null, "", plain());
        now.current = history.state?.drawer === true ? "places" : undefined;
        setDrawer(now.current);
      },
    };
  }, [setDrawer]);
}
