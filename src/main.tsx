import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { App } from "./app";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root");

const page = (
  <StrictMode>
    <App />
  </StrictMode>
);

// The built page arrives with its HTML in it. The development server sends an empty one.
if (root.firstElementChild) hydrateRoot(root, page);
else createRoot(root).render(page);
