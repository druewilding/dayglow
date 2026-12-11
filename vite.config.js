import { readFileSync } from "node:fs";

import { defineConfig } from "vite";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

// Writes version.json next to the page, so open dashboards can tell when a
// new release has been deployed (see src/core/updates.js).
function versionFile() {
  return {
    name: "dayglow-version",
    apply: "build",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ version }) });
    },
  };
}

export default defineConfig(({ command }) => ({
  // Relative, so the same build works at druewilding.com/dayglow/ and anywhere else
  base: "./",
  define: {
    "import.meta.env.VITE_APP_VERSION": JSON.stringify(command === "build" ? version : "dev"),
  },
  plugins: [versionFile()],
  test: {
    environment: "happy-dom",
    include: ["test/unit/**/*.test.js"],
    css: false,
  },
}));
