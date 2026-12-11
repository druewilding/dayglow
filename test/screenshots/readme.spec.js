// The README's screenshots: `npm run screenshots` writes them to docs/.
// Run it again whenever the look changes.
// Every service is stood in for, with made-up events and pull requests.

import { test } from "@playwright/test";

import { fixtures } from "../e2e/helpers.js";
import { avatar, events, NOW, pulls } from "./data.js";

const place = { name: "Copenhagen", latitude: 55.68, longitude: 12.57 };

const dashboard = {
  version: 1,
  widgets: [
    { id: "clock", type: "clock", x: 0, y: 0, w: 4, h: 3, settings: {} },
    { id: "weather", type: "weather", x: 4, y: 0, w: 5, h: 3, settings: { location: place } },
    { id: "palette", type: "palette", x: 9, y: 0, w: 3, h: 3, settings: {} },
    { id: "calendar", type: "calendar", x: 0, y: 3, w: 4, h: 5, settings: { days: 3 } },
    { id: "github", type: "github", x: 4, y: 3, w: 5, h: 5, settings: { show: "involved", title: "Pull requests" } },
    {
      id: "count-up",
      type: "count-up",
      x: 9,
      y: 3,
      w: 3,
      h: 3,
      settings: { title: "In Copenhagen", start: "2019-08-01", units: ["years", "months", "weeks", "days"] },
    },
    { id: "countdown", type: "countdown", x: 9, y: 6, w: 3, h: 2, settings: {} },
  ],
  connections: { github: { token: "ghp_example" }, google: { clientId: "example.apps.googleusercontent.com" } },
  appearance: { mode: "auto", motion: true, name: "Alex" },
};

async function fakeServices(page) {
  await page.route(/api\.open-meteo\.com/, (route) => route.fulfill({ json: fixtures.forecast }));
  await page.route("https://api.github.com/graphql", (route) => route.fulfill({ json: pulls }));
  await page.route(/googleapis\.com\/calendar/, (route) => route.fulfill({ json: events }));
  await page.route(/avatars\.githubusercontent\.com/, (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: avatar(new URL(route.request().url()).pathname.slice(1)) })
  );
}

// One in the day's own colors, and one in another day's, picked in the color calendar: 15 December's pink
const SHOTS = [
  { mode: "dark", colorDay: "" },
  { mode: "light", colorDay: "2026-12-15" },
];

for (const { mode, colorDay } of SHOTS) {
  test(`the dashboard, ${mode}`, async ({ page }) => {
    const config = {
      ...dashboard,
      appearance: { ...dashboard.appearance, colorDay, colorDayPickedOn: colorDay && "2026-12-11" },
    };
    await page.emulateMedia({ colorScheme: mode });
    await page.clock.install({ time: NOW });
    await fakeServices(page);
    await page.addInitScript(
      ([config, token]) => {
        localStorage.setItem("dayglow:config", JSON.stringify(config));
        localStorage.setItem(
          "dayglow:google-token",
          JSON.stringify({ accessToken: token, expiresAt: Date.now() + 3600e3 })
        );
      },
      [config, "ya29.example"]
    );
    await page.goto("./");
    await page.locator(".gh__pull").first().waitFor();
    await page.locator(".cal__event").first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    // Let the cards rise in and the avatars load
    await page.clock.runFor(2000);
    await page.waitForTimeout(2500);
    // The window as tall as the page, so the background reaches all the way down. Measured
    // in a short window first, as the page is never shorter than the window it's in.
    await page.setViewportSize({ width: 1440, height: 400 });
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({ width: 1440, height });
    // A nudge of the mouse, as the buttons fade away when nobody's using it
    await page.mouse.move(20, 20);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `docs/screenshot-${mode}.jpg`, type: "jpeg", quality: 88 });
  });
}
