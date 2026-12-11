import { expect, test } from "@playwright/test";
import { getDailyColor, getDailyPalette } from "daily-color";

import { card, fakeServices, fixtures, savedConfig, startWith } from "./helpers.js";

/**
 * Makes Math.random the same every time, so a random day is always the same
 * one: SURPRISE. Not one number over and over, which could trip up code that
 * keeps trying until it gets something new.
 */
function fixedRandom() {
  let seed = 1;
  Math.random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

// The first random number above is 16806 / 2147483646, which picks the first day this century
const FIRST_RANDOM_DAY = "1 Jan 2000";

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-11T14:20:00+01:00") });
  await fakeServices(page);
});

test.describe("a first visit", () => {
  test("shows the starter dashboard in the day's colors", async ({ page }) => {
    await page.goto("./");
    await expect(page.locator(".dg-hello")).toHaveText("Good afternoon");
    await expect(page.locator(".dg-today")).toHaveText("Friday 11 December · week 50");
    const today = getDailyColor(new Date(2026, 11, 11));
    await expect(page.locator(".dg-swatch__hex")).toHaveText(today);
    await expect(page.locator(".dg-card")).toHaveCount(5);
    await expect(card(page, "palette").locator(".palette__swatch--big")).toContainText(today);
    const fill = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--dg-fill").trim()
    );
    expect(fill).toBe(today);
  });

  test("asks for what the cards need", async ({ page }) => {
    await page.goto("./");
    await expect(card(page, "weather")).toContainText("Choose a place for the weather.");
    await expect(card(page, "count-up")).toContainText("Choose a date to count up from.");
    await expect(card(page, "countdown").locator(".countdown__value").first()).toHaveText("20");
  });

  test("shows another day's colors when asked", async ({ page }) => {
    await page.goto("./?date=2026-06-21");
    await expect(page.locator(".dg-swatch__hex")).toHaveText(getDailyColor(new Date(2026, 5, 21)));
  });

  test("understands yesterday, today, tomorrow and random", async ({ page }) => {
    const hex = page.locator(".dg-swatch__hex");
    await page.goto("./?date=yesterday");
    await expect(hex).toHaveText(getDailyColor(new Date(2026, 11, 10)));
    await page.goto("./?date=tomorrow");
    await expect(hex).toHaveText(getDailyColor(new Date(2026, 11, 12)));
    await expect(page.locator(".dg-swatch__day")).toHaveText("12 Dec 2026");
    await page.goto("./?date=today");
    await expect(hex).toHaveText(getDailyColor(new Date(2026, 11, 11)));
    await expect(page.locator(".dg-swatch__day")).toBeHidden();
    await page.addInitScript(fixedRandom);
    await page.goto("./?date=random");
    await expect(page.locator(".dg-swatch__day")).toHaveText(FIRST_RANDOM_DAY);
  });
});

test.describe("the color calendar", () => {
  test("opens from the color, and shows a picked day's colors until you go back to today", async ({ page }) => {
    await page.goto("./");
    const calendar = page.getByRole("dialog", { name: "Pick a day's colors" });
    await page.locator(".dg-swatch").click();
    await expect(calendar).toBeVisible();
    await expect(calendar.locator(".dg-days__title")).toHaveText("December 2026");

    const other = getDailyColor(new Date(2026, 11, 3));
    await calendar.getByRole("button", { name: `3 December 2026, ${other}` }).click();
    await expect(page.locator(".dg-swatch__hex")).toHaveText(other);
    await expect(page.locator(".dg-swatch__day")).toHaveText("3 Dec 2026");
    await expect(card(page, "palette").locator(".palette__swatch--big")).toContainText(other);
    await expect(calendar).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(calendar).toBeHidden();
    await page.reload();
    await expect(page.locator(".dg-swatch__hex")).toHaveText(other);

    await page.locator(".dg-swatch").click();
    await calendar.getByRole("button", { name: "Today" }).click();
    await expect(page.locator(".dg-swatch__hex")).toHaveText(getDailyColor(new Date(2026, 11, 11)));
    await expect(page.locator(".dg-swatch__day")).toBeHidden();
  });

  test("surprises you with a day this century, and copies its color", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.addInitScript(fixedRandom);
    await page.goto("./");
    await page.locator(".dg-swatch").click();
    const calendar = page.getByRole("dialog", { name: "Pick a day's colors" });
    await calendar.getByRole("button", { name: "Surprise me" }).click();
    // Always the same day, as Math.random is fixed, but which one depends on what used it first
    await expect(page.locator(".dg-swatch__day")).toHaveText(/^\d{1,2} \w{3} 20\d\d$/);
    const surprise = new Date(await page.locator(".dg-swatch__day").textContent());
    await expect(page.locator(".dg-swatch__hex")).toHaveText(getDailyColor(surprise));
    const hex = await page.locator(".dg-swatch__hex").textContent();
    await calendar.getByRole("button", { name: `Copy ${hex}` }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(hex);
  });

  test("keeps a picked day after a reload, even when the address had ?date=", async ({ page }) => {
    await page.goto("./?date=tomorrow");
    await page.locator(".dg-swatch").click();
    const other = getDailyColor(new Date(2026, 11, 3));
    await page.getByRole("button", { name: `3 December 2026, ${other}` }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.reload();
    await expect(page.locator(".dg-swatch__hex")).toHaveText(other);
  });

  test("keeps the keyboard focus on the day picked", async ({ page }) => {
    await page.goto("./");
    await page.locator(".dg-swatch").click();
    const calendar = page.getByRole("dialog", { name: "Pick a day's colors" });
    const three = calendar.getByRole("button", { name: /^3 December 2026/ });
    await three.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".dg-swatch__day")).toHaveText("3 Dec 2026");
    await expect(three).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(calendar.getByRole("button", { name: /^4 December 2026/ })).toBeFocused();
  });

  test("closes on Escape without ending edit mode", async ({ page }) => {
    await page.goto("./");
    await page.locator('[data-action="edit"]').click();
    await expect(page.locator("body")).toHaveClass(/is-editing/);
    await page.locator(".dg-swatch").click();
    const calendar = page.getByRole("dialog", { name: "Pick a day's colors" });
    await expect(calendar).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(calendar).toBeHidden();
    await expect(page.locator("body")).toHaveClass(/is-editing/);
    await page.keyboard.press("Escape");
    await expect(page.locator("body")).not.toHaveClass(/is-editing/);
  });

  test("closes when you click somewhere else", async ({ page }) => {
    await page.goto("./");
    await page.locator(".dg-swatch").click();
    const calendar = page.getByRole("dialog", { name: "Pick a day's colors" });
    await expect(calendar).toBeVisible();
    await page.locator(".dg-hello").click();
    await expect(calendar).toBeHidden();
  });
});

test.describe("widgets", () => {
  test("can be added from the gallery, more than once", async ({ page }) => {
    await startWith(page, { widgets: [] });
    await page.goto("./");
    await expect(page.locator(".dg-empty")).toBeVisible();

    await page.locator(".dg-empty button").click();
    await page.locator('.dg-gallery__item[data-type="clock"]').click();
    await page.locator('[data-action="add"]').click();
    await page.locator('.dg-gallery__item[data-type="clock"]').click();

    await expect(card(page, "clock")).toHaveCount(2);
    await expect(card(page, "clock").first().locator(".clock__hm")).toHaveText("14:20");
    const saved = await savedConfig(page);
    expect(saved.widgets.map((w) => [w.x, w.y])).toEqual([
      [0, 0],
      [4, 0],
    ]);
  });

  test("open their settings when they need something", async ({ page }) => {
    await startWith(page, { widgets: [] });
    await page.goto("./");
    await page.locator('[data-action="add"]').click();
    await page.locator('.dg-gallery__item[data-type="count-up"]').click();
    const dialog = page.locator("dialog[open]");
    await expect(dialog).toContainText("Counting up from");
    await dialog.getByLabel("Counting up from").fill("2000-01-01");
    await dialog.locator('[data-action="save"]').click();
    await expect(card(page, "count-up").locator(".count-up__value").first()).toHaveText(/^26\.94\d{4}$/);
  });

  test("find a place for the weather", async ({ page }) => {
    await page.goto("./");
    await card(page, "weather").getByRole("button", { name: "Set it up" }).click();
    const dialog = page.locator("dialog[open]");
    await dialog.getByPlaceholder("Search for a city").fill("Copenhagen");
    await dialog.getByRole("button", { name: "Search" }).click();
    await dialog.getByRole("button", { name: /Copenhagen Capital Region, Denmark/ }).click();
    await dialog.locator('[data-action="save"]').click();

    const weather = card(page, "weather");
    await expect(weather.locator(".dg-card__title")).toHaveText("Copenhagen");
    await expect(weather.locator(".weather__temp")).toHaveText("6°");
    await expect(weather.locator(".weather__summary")).toHaveText("Partly cloudy");
    await expect(weather.locator(".weather__sun")).toHaveText("08:3015:307 h of daylight");
    await expect(weather.locator(".weather__hour--sun")).toContainText("15:30Sunset");
  });

  test("show GitHub pull requests once there's a token", async ({ page }) => {
    const calls = await fakeServices(page);
    await startWith(page, {
      widgets: [{ id: "gh", type: "github", x: 0, y: 0, w: 5, h: 6, settings: { show: "review" } }],
    });
    await page.goto("./");
    const github = card(page, "github");
    await expect(github).toContainText("Add a GitHub token");
    await github.getByRole("button", { name: "Connect GitHub" }).click();

    const dialog = page.locator("dialog[open]");
    await dialog.getByLabel("Token", { exact: true }).fill("ghp_test");
    await dialog.locator('[data-action="save-connections"]').click();

    await expect(github.locator(".gh__pull")).toHaveCount(3);
    await expect(github.locator(".gh__title").first()).toHaveText("Add a world clock widget");
    expect(calls.github.at(-1).headers().authorization).toBe("Bearer ghp_test");
    expect(calls.github.at(-1).postDataJSON().variables.search).toContain("review-requested:@me");
  });

  test("show the calendar once connected to Google", async ({ page }) => {
    const calls = await fakeServices(page);
    await startWith(
      page,
      { widgets: [{ id: "cal", type: "calendar", x: 0, y: 0, w: 4, h: 7, settings: { days: 2 } }] },
      { googleToken: "ya29.test" }
    );
    await page.goto("./");
    const calendar = card(page, "calendar");
    await expect(calendar.locator(".cal__heading")).toHaveText(["Today", "Tomorrow"]);
    await expect(calendar.locator(".cal__event--now .cal__title")).toHaveText("Design review");
    await expect(calendar.locator(".cal__event--now .cal__join")).toHaveAttribute(
      "href",
      "https://meet.google.com/abc-defg-hij"
    );
    await expect(calendar.locator(".cal__all-day")).toContainText("Julefrokost");
    expect(calls.calendar[0].headers().authorization).toBe("Bearer ya29.test");
  });

  test("ask to connect Google when there's no sign-in", async ({ page }) => {
    await startWith(page, {
      widgets: [{ id: "cal", type: "calendar", x: 0, y: 0, w: 4, h: 7, settings: {} }],
      connections: { google: { clientId: "" } },
    });
    await page.goto("./");
    await card(page, "calendar").getByRole("button", { name: "Connect Google" }).click();
    await expect(page.locator("dialog[open]")).toContainText("Google OAuth client ID");
  });

  test("can be removed, and brought back", async ({ page }) => {
    await page.goto("./");
    await expect(page.locator(".dg-card")).toHaveCount(5);
    await card(page, "palette").hover();
    await card(page, "palette").locator('[data-action="remove"]').click();
    await expect(page.locator(".dg-card")).toHaveCount(4);
    await page.locator(".dg-undo").click();
    await expect(page.locator(".dg-card")).toHaveCount(5);
  });
});

test.describe("arranging", () => {
  const two = {
    widgets: [
      { id: "a", type: "clock", x: 0, y: 0, w: 4, h: 3, settings: {} },
      { id: "b", type: "palette", x: 4, y: 0, w: 3, h: 4, settings: {} },
    ],
  };

  test("drags a card onto another, which moves out of the way", async ({ page }) => {
    await startWith(page, two);
    await page.goto("./");
    await page.locator('[data-action="edit"]').click();
    const head = card(page, "clock").locator(".dg-card__head");
    const box = await head.boundingBox();
    const target = await card(page, "palette").boundingBox();
    await page.mouse.move(box.x + 40, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(target.x + 40, box.y + 10, { steps: 12 });
    await expect(page.locator(".dg-placeholder")).toBeVisible();
    await page.mouse.up();

    const saved = await savedConfig(page);
    expect(saved.widgets.find((w) => w.id === "a")).toMatchObject({ x: 4, y: 0 });
    expect(saved.widgets.find((w) => w.id === "b")).toMatchObject({ x: 4, y: 3 });

    await page.reload();
    const clock = await card(page, "clock").boundingBox();
    const palette = await card(page, "palette").boundingBox();
    expect(palette.y).toBeGreaterThan(clock.y + clock.height - 1);
  });

  test("resizes a card from its corner", async ({ page }) => {
    await startWith(page, two);
    await page.goto("./");
    await page.locator('[data-action="edit"]').click();
    const handle = card(page, "clock").locator(".dg-card__resize");
    const box = await handle.boundingBox();
    const column = (await page.locator(".dg-board").boundingBox()).width / 12;
    await page.mouse.move(box.x + 10, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + 10 + column * 2, box.y + 10 + 95, { steps: 10 });
    await page.mouse.up();
    const saved = await savedConfig(page);
    expect(saved.widgets.find((w) => w.id === "a")).toMatchObject({ w: 6, h: 4 });
    // It now covers where the palette was, so that moved down
    expect(saved.widgets.find((w) => w.id === "b").y).toBeGreaterThanOrEqual(4);
  });

  test("can't drag when not editing", async ({ page }) => {
    await startWith(page, two);
    await page.goto("./");
    const box = await card(page, "clock").locator(".dg-card__head").boundingBox();
    await page.mouse.move(box.x + 40, box.y + 10);
    await page.mouse.down();
    await page.mouse.move(box.x + 600, box.y + 10, { steps: 5 });
    await page.mouse.up();
    expect((await savedConfig(page)).widgets[0]).toMatchObject({ x: 0, y: 0 });
  });

  test("stacks cards on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("./");
    const boxes = await page
      .locator(".dg-card")
      .evaluateAll((cards) => cards.map((c) => c.getBoundingClientRect().toJSON()));
    for (const box of boxes) expect(box.width).toBeGreaterThan(300);
  });
});

test.describe("settings", () => {
  test("switch between light and dark", async ({ page }) => {
    await page.goto("./");
    await expect(page.locator("html")).toHaveAttribute("data-mode", "dark");
    await page.locator('[data-action="settings"]').click();
    await page.locator("dialog[open]").getByText("Light", { exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-mode", "light");
  });

  test("say hello by name", async ({ page }) => {
    await page.goto("./");
    await page.locator('[data-action="settings"]').click();
    await page.locator("#dg-name").fill("Drue");
    await page.locator("#dg-name").blur();
    await expect(page.locator(".dg-hello")).toHaveText("Good afternoon, Drue");
  });

  test("export a dashboard and import it elsewhere, without tokens unless asked", async ({ page, browser }) => {
    await startWith(page, {
      widgets: [{ id: "gh", type: "github", x: 2, y: 1, w: 5, h: 6, settings: { show: "mine", title: "Mine" } }],
      connections: { github: { token: "ghp_secret" }, google: { clientId: "client.apps.googleusercontent.com" } },
    });
    await page.goto("./");
    await page.locator('[data-action="settings"]').click();
    await page.getByRole("tab", { name: "Backup" }).click();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.locator('[data-action="export"]').click(),
    ]);
    expect(download.suggestedFilename()).toBe("dayglow-2026-12-11.json");
    const file = await download.path();

    const other = await browser.newPage();
    await other.clock.install({ time: new Date("2026-12-11T14:20:00+01:00") });
    await fakeServices(other);
    await other.goto("./");
    await other.locator('[data-action="settings"]').click();
    await other.getByRole("tab", { name: "Backup" }).click();
    other.once("dialog", (dialog) => dialog.accept());
    await other.locator('input[type="file"]').setInputFiles(file);
    await expect(other.locator(".dg-card")).toHaveCount(1);
    await expect(other.locator(".dg-card__title")).toHaveText("Mine");
    const imported = await savedConfig(other);
    expect(imported.widgets[0]).toMatchObject({ x: 2, y: 1, settings: { title: "Mine" } });
    expect(imported.connections.github.token).toBe("");
    expect(imported.connections.google.clientId).toBe("");
    await other.close();
  });
});

test.describe("time", () => {
  test("changes to the new day's colors at midnight", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-11T23:59:40+01:00") });
    await page.goto("./");
    await expect(page.locator(".dg-swatch__hex")).toHaveText(getDailyColor(new Date(2026, 11, 11)));
    await page.clock.runFor(60 * 1000);
    const tomorrow = getDailyPalette(new Date(2026, 11, 12));
    await expect(page.locator(".dg-swatch__hex")).toHaveText(tomorrow.color);
    await expect(card(page, "palette").locator(".palette__swatch--big")).toContainText(tomorrow.color);
    await expect(page.locator(".dg-today")).toHaveText("Saturday 12 December · week 50");
  });

  test("refreshes cards on their own", async ({ page }) => {
    const calls = await fakeServices(page);
    await startWith(page, {
      widgets: [{ id: "gh", type: "github", x: 0, y: 0, w: 5, h: 6, settings: {} }],
      connections: { github: { token: "ghp_test" } },
    });
    await page.goto("./");
    await expect(card(page, "github").locator(".gh__pull")).toHaveCount(3);
    const before = calls.github.length;
    await page.clock.runFor(6 * 60 * 1000);
    await expect.poll(() => calls.github.length).toBeGreaterThan(before);
  });

  test("ticks the clock every second", async ({ page }) => {
    await page.goto("./");
    const seconds = card(page, "clock").locator(".clock__sec");
    await expect(seconds).toHaveText(":00");
    await page.clock.runFor(3000);
    await expect(seconds).toHaveText(":03");
  });
});

test("never sends anything to a server it doesn't need", async ({ page }) => {
  const hosts = new Set();
  page.on("request", (request) => hosts.add(new URL(request.url()).host));
  await startWith(page, {
    widgets: [
      {
        id: "w",
        type: "weather",
        x: 0,
        y: 0,
        w: 5,
        h: 4,
        settings: { location: { name: "Copenhagen", latitude: 55.67, longitude: 12.56 } },
      },
      { id: "c", type: "clock", x: 5, y: 0, w: 4, h: 4, settings: {} },
    ],
  });
  await page.goto("./");
  await expect(card(page, "weather").locator(".weather__temp")).toHaveText(
    `${Math.round(fixtures.forecast.current.temperature_2m)}°`
  );
  expect([...hosts].sort()).toEqual(["api.open-meteo.com", "localhost:4174"]);
});
