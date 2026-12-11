import { defineConfig, devices } from "@playwright/test";

import base from "./playwright.config.js";

// The README's screenshots, made with the same built site as the end-to-end
// tests: npm run screenshots
export default defineConfig({
  ...base,
  testDir: "test/screenshots",
  reporter: "list",
  use: { ...base.use, trace: "off" },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 2 },
    },
  ],
});
