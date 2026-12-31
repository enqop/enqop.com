import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { App } from "./app";

/** The page as HTML, so it can be read before the script arrives, or without it. */
export const render = () =>
  renderToString(
    <StrictMode>
      <App />
    </StrictMode>,
  );
