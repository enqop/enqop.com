import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { App } from "./app";
import { cards } from "./cards";
import { pages } from "./content/checks";
import { profiles } from "./content/links";

const nothing = () => {};

/** The page as HTML, so it can be read before the script arrives, or without it. */
export const render = () =>
  renderToString(
    <StrictMode>
      <App />
    </StrictMode>,
  );

/** The page of each project as a document of its own, for search engines and for links. It needs no script. */
export const documents = () =>
  pages.map(({ id }, index) => {
    const { title, line, status, Body } = cards[id];
    const next = pages[(index + 1) % pages.length] ?? pages[0];
    const html = renderToString(
      <div className="document">
        <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <a href="../" className="type-label">
            Enrique Jose Ortega
          </a>
          <a href={`../#${id}`} className="type-label">
            Open in the 3D valley
          </a>
        </header>
        <main className="flex flex-col gap-5">
          <div>
            <h1 className="type-display text-balance">{title}</h1>
            {status && <div className="mt-3">{status}</div>}
            <p className="type-lead mt-3">{line}</p>
          </div>
          <Body onVisit={nothing} theme="onyx" onTheme={nothing} found={[]} />
        </main>
        <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-separator border-t pt-5">
          <span className="flex gap-5">
            {profiles.map(({ name, href }) => (
              <a key={name} href={href}>
                {name}
              </a>
            ))}
          </span>
          <a href={`./${next.id}`}>Next: {next.name}</a>
        </footer>
      </div>,
    );
    return { id, title, line, html };
  });
