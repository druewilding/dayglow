import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApp } from "../../src/app.js";
import { dayFromAddress } from "../../src/core/days.js";
import { normalizeConfig, saveConfig, STORAGE_KEY } from "../../src/core/store.js";
import { buildTheme } from "../../src/core/theme.js";
import { widgets } from "../../src/widgets/index.js";

function start(config, { themeDay } = {}) {
  localStorage.clear();
  if (config) saveConfig(localStorage, normalizeConfig(config));
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  const google = { getToken: () => null, hasConnected: () => false, connect: vi.fn(), onChange: () => {} };
  const fetchJson = vi.fn().mockRejectedValue(new Error("No network in tests"));
  const app = createApp({
    root,
    storage: localStorage,
    registry: widgets,
    google,
    fetchJson,
    window,
    themeDay,
  });
  return { app, root };
}

beforeEach(() => {
  // happy-dom has no popovers, which the color calendar needs: pretend it does
  HTMLElement.prototype.togglePopover = () => {};
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 11, 14, 0));
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  delete HTMLElement.prototype.togglePopover;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the app", () => {
  it("starts with the starter dashboard, in the day's colors", () => {
    const { root } = start();
    expect(root.querySelectorAll(".dg-card").length).toBeGreaterThan(3);
    const theme = buildTheme(new Date(2026, 11, 11), document.documentElement.dataset.mode);
    expect(document.documentElement.style.getPropertyValue("--dg-fill")).toBe(theme.fill);
    expect(root.querySelector(".dg-swatch__hex").textContent).toBe(theme.palette.color);
  });

  it("shows the colors of a picked day, keeps them, and goes back to today", () => {
    const { root } = start();
    const fill = () => document.documentElement.style.getPropertyValue("--dg-fill");
    const other = new Date(2026, 11, 3);
    [...root.querySelectorAll(".dg-days__day")].find((day) => day.textContent === "3").click();
    expect(fill()).toBe(buildTheme(other, document.documentElement.dataset.mode).fill);
    expect(root.querySelector(".dg-swatch__hex").textContent).toBe(buildTheme(other, "dark").palette.color);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).appearance.colorDay).toBe("2026-12-03");
    [...root.querySelectorAll(".dg-days button")].find((button) => button.textContent === "Today").click();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).appearance.colorDay).toBe("");
    expect(fill()).toBe(buildTheme(new Date(2026, 11, 11), document.documentElement.dataset.mode).fill);
  });

  it("goes back to today's colors at midnight", async () => {
    vi.setSystemTime(new Date(2026, 11, 11, 23, 59, 50));
    const { root } = start();
    [...root.querySelectorAll(".dg-days__day")].find((day) => day.textContent === "3").click();
    expect(root.querySelector(".dg-swatch__hex").textContent).toBe(
      buildTheme(new Date(2026, 11, 3), "dark").palette.color
    );
    await vi.advanceTimersByTimeAsync(60 * 1000);
    expect(root.querySelector(".dg-swatch__hex").textContent).toBe(
      buildTheme(new Date(2026, 11, 12), "dark").palette.color
    );
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).appearance.colorDay).toBe("");
  });

  it("forgets a day picked on another day, say if the browser was closed overnight", () => {
    start({ appearance: { colorDay: "2026-12-03", colorDayPickedOn: "2026-12-10" } });
    expect(document.querySelector(".dg-swatch__hex").textContent).toBe(
      buildTheme(new Date(2026, 11, 11), "dark").palette.color
    );
  });

  it("shows the day in the address, which moves on at midnight if it's a word", async () => {
    vi.setSystemTime(new Date(2026, 11, 11, 23, 59, 50));
    const { root } = start(undefined, { themeDay: dayFromAddress("tomorrow") });
    const hex = () => root.querySelector(".dg-swatch__hex").textContent;
    expect(hex()).toBe(buildTheme(new Date(2026, 11, 12), "dark").palette.color);
    await vi.advanceTimersByTimeAsync(60 * 1000);
    expect(hex()).toBe(buildTheme(new Date(2026, 11, 13), "dark").palette.color);
  });

  it("takes ?date= out of the address once a day is picked, so a reload keeps the pick", () => {
    history.replaceState(null, "", "/?date=tomorrow&other=1");
    const { root } = start(undefined, { themeDay: dayFromAddress("tomorrow") });
    [...root.querySelectorAll(".dg-days__day")].find((day) => day.textContent === "3").click();
    expect(location.search).toBe("?other=1");
    expect(root.querySelector(".dg-swatch__hex").textContent).toBe(
      buildTheme(new Date(2026, 11, 3), "dark").palette.color
    );
    history.replaceState(null, "", "/");
  });

  it("closes the color calendar on Escape without leaving edit mode, and counts it as busy", () => {
    const { app, root } = start();
    app.setEditing(true);
    const calendar = root.querySelector(".dg-days");
    calendar.matches = (selector) => selector === ":popover-open";
    expect(app.isBusy()).toBe(true);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(document.body.classList.contains("is-editing")).toBe(true);
    calendar.matches = () => false;
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(document.body.classList.contains("is-editing")).toBe(false);
    expect(app.isBusy()).toBe(false);
  });

  it("names the day whose colors are showing, even if the header is drawn before the colors catch up with midnight", () => {
    vi.setSystemTime(new Date(2026, 11, 11, 23, 59, 50));
    const { app, root } = start();
    [...root.querySelectorAll(".dg-days__day")].find((day) => day.textContent === "3").click();
    // Just past midnight, before the day watcher notices, something else redraws the header
    vi.setSystemTime(new Date(2026, 11, 12, 0, 0, 5));
    app.store.update((config) => {
      config.appearance.name = "Drue";
    }, "change");
    expect(root.querySelector(".dg-swatch__hex").textContent).toBe(
      buildTheme(new Date(2026, 11, 3), "dark").palette.color
    );
    expect(root.querySelector(".dg-swatch__day").hidden).toBe(false);
  });

  it("saves defaults for new cards, so 'now' stays the moment they were added", () => {
    start({ widgets: [{ id: "a", type: "countdown", x: 0, y: 0, w: 4, h: 3 }] });
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    expect(saved.widgets[0].settings).toMatchObject({ title: "New Year", target: "2027-01-01T00:00" });
  });

  it("shows an empty dashboard as an invitation", () => {
    const { root } = start({ widgets: [] });
    expect(root.querySelector(".dg-board").classList.contains("is-empty")).toBe(true);
    expect(root.querySelector(".dg-empty").textContent).toContain("Add a widget");
  });

  it("follows changes to the setup", () => {
    const { app, root } = start({ widgets: [{ id: "a", type: "clock", x: 0, y: 0, w: 4, h: 3 }] });
    app.store.update((config) => {
      config.widgets.push({ id: "b", type: "palette", x: 4, y: 0, w: 3, h: 4, settings: {} });
    });
    expect([...root.querySelectorAll(".dg-card")].map((card) => card.dataset.type)).toEqual(["clock", "palette"]);
    app.store.update((config) => {
      config.appearance.mode = "light";
    }, "appearance");
    expect(document.documentElement.dataset.mode).toBe("light");
  });

  it("goes into edit mode and out again with Escape", () => {
    const { app, root } = start();
    root.querySelector('[data-action="edit"]').click();
    expect(document.body.classList.contains("is-editing")).toBe(true);
    expect(app.isBusy()).toBe(true);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(document.body.classList.contains("is-editing")).toBe(false);
  });

  it("moves cards with the arrow keys while editing", () => {
    const { app, root } = start({ widgets: [{ id: "a", type: "clock", x: 0, y: 0, w: 4, h: 3 }] });
    app.setEditing(true);
    const card = root.querySelector(".dg-card");
    card.focus();
    card.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    card.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    card.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", shiftKey: true, bubbles: true }));
    expect(app.store.get().widgets[0]).toMatchObject({ x: 1, y: 1, w: 5, h: 3 });
  });

  it("doesn't move cards when not editing", () => {
    const { app, root } = start({ widgets: [{ id: "a", type: "clock", x: 0, y: 0, w: 4, h: 3 }] });
    root.querySelector(".dg-card").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(app.store.get().widgets[0].x).toBe(0);
  });

  it("tidies up", () => {
    const { app, root } = start({ widgets: [{ id: "a", type: "clock", x: 0, y: 5, w: 4, h: 3 }] });
    root.querySelector('[data-action="tidy"]').click();
    expect(app.store.get().widgets[0].y).toBe(0);
  });

  it("removes a card, with a way to undo it", () => {
    const { app, root } = start({ widgets: [{ id: "a", type: "clock", x: 0, y: 0, w: 4, h: 3 }] });
    root.querySelector('[data-action="remove"]').click();
    expect(app.store.get().widgets).toHaveLength(0);
    document.querySelector(".dg-undo").click();
    expect(app.store.get().widgets.map((w) => w.id)).toEqual(["a"]);
  });

  it("stacks the cards on small screens", () => {
    const { root } = start();
    expect(root.querySelector(".dg-board").classList.contains("is-stacked")).toBe(
      window.matchMedia("(max-width: 760px)").matches
    );
  });
});
