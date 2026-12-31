import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const target = ["chrome123", "safari17.5", "firefox120"];

export default defineConfig({
  // Relative addresses, so the built page works on any host and in any folder.
  base: "./",
  // The script and the HTML of the build have to name a file in the same way. Styles look beside themselves.
  experimental: {
    renderBuiltUrl: (file, { hostType }) => (hostType === "css" ? { relative: true } : `./${file}`),
  },
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: { target, cssTarget: target },
  test: { environment: "jsdom", include: ["test/**/*.test.{ts,tsx}"] },
});
