import { readFileSync } from "node:fs";

const fixture = (name) => JSON.parse(readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), "utf8"));

export const fixtures = {
  forecast: fixture("open-meteo-forecast"),
  places: fixture("open-meteo-geocoding"),
  pulls: fixture("github-pulls"),
  events: fixture("google-calendar-events"),
};

/** Stands in for every service dayglow talks to, so tests never touch the internet. */
export async function fakeServices(page) {
  const calls = { github: [], calendar: [] };
  await page.route(/api\.open-meteo\.com/, (route) => route.fulfill({ json: fixtures.forecast }));
  await page.route(/geocoding-api\.open-meteo\.com/, (route) => route.fulfill({ json: fixtures.places }));
  await page.route("https://api.github.com/graphql", (route) => {
    calls.github.push(route.request());
    return route.fulfill({ json: fixtures.pulls });
  });
  await page.route(/googleapis\.com\/calendar/, (route) => {
    calls.calendar.push(route.request());
    return route.fulfill({ json: fixtures.events });
  });
  await page.route(/avatars\.githubusercontent\.com|accounts\.google\.com/, (route) => route.abort());
  return calls;
}

/** Starts the page with a setup already saved, as if it had been made before. */
export async function startWith(page, config, { googleToken } = {}) {
  await page.addInitScript(
    ([saved, token]) => {
      if (sessionStorage.getItem("dayglow-test-started")) return;
      sessionStorage.setItem("dayglow-test-started", "yes");
      localStorage.setItem("dayglow:config", JSON.stringify(saved));
      if (token) {
        localStorage.setItem(
          "dayglow:google-token",
          JSON.stringify({ accessToken: token, expiresAt: Date.now() + 3600e3 })
        );
      }
    },
    [{ version: 1, ...config }, googleToken]
  );
}

/** The saved setup, read from the page. */
export function savedConfig(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem("dayglow:config")));
}

export const card = (page, type) => page.locator(`.dg-card[data-type="${type}"]`);
