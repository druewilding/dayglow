import { defineConfig, devices } from "@playwright/test";

// End-to-end tests, in a real browser, against the built site (as deployed).
// Every service is stood in for with the fixtures in test/fixtures, so the
// tests never touch the internet.
export default defineConfig({
  testDir: "test/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:4174/",
    locale: "en-GB",
    timezoneId: "Europe/Copenhagen",
    colorScheme: "dark",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: "npm run build && npx vite preview --port 4174 --strictPort",
    url: "http://localhost:4174/",
    reuseExistingServer: !process.env.CI,
  },
});
