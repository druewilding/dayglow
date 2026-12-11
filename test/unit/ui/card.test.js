import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildTheme } from "../../../src/core/theme.js";
import { defineWidget, NeedsConnection, NeedsSetup } from "../../../src/core/widget.js";
import { createCard } from "../../../src/ui/card.js";

const theme = buildTheme(new Date(2026, 11, 11), "dark");

function setup(definition, item = {}) {
  const actions = { configure: vi.fn(), remove: vi.fn(), connect: vi.fn() };
  const services = {
    connections: () => ({ github: { token: "" }, google: { clientId: "" } }),
    google: {},
    theme: () => theme,
    locale: () => "en-GB",
    fetchJson: vi.fn(),
  };
  const card = createCard({
    item: { id: "c1", type: definition?.type ?? "gone", x: 0, y: 0, w: 4, h: 3, settings: {}, ...item },
    definition,
    services,
    actions,
  });
  document.body.append(card.element);
  return { card, actions, services, element: card.element };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe("a card", () => {
  it("draws a widget that doesn't load anything straight away", () => {
    const render = vi.fn((root, { settings }) => (root.textContent = `Hello ${settings.who}`));
    const { element } = setup(
      defineWidget({
        type: "hello",
        name: "Hello",
        icon: "👋",
        render,
        settings: [{ key: "who", label: "Who", type: "text", default: "you" }],
      })
    );
    expect(element.querySelector(".dg-card__title").textContent).toBe("Hello");
    expect(element.querySelector(".dg-card__icon").textContent).toBe("👋");
    expect(element.querySelector(".dg-card__body").textContent).toBe("Hello you");
    expect(render.mock.calls[0][1]).toMatchObject({
      size: { w: 4, h: 3 },
      theme,
      palette: theme.palette,
      locale: "en-GB",
    });
  });

  it("ticks, for clocks and the like", async () => {
    const render = vi.fn();
    setup(defineWidget({ type: "tick", name: "Tick", render, tickEvery: 1000 }));
    await vi.advanceTimersByTimeAsync(3000);
    expect(render).toHaveBeenCalledTimes(4);
  });

  it("shimmers while loading, then draws what loaded", async () => {
    let finish;
    const load = vi.fn(() => new Promise((resolve) => (finish = resolve)));
    const render = vi.fn((root, { data }) => (root.textContent = data));
    const { element } = setup(defineWidget({ type: "loader", name: "Loader", render, load }));
    expect(element.classList.contains("is-waiting")).toBe(true);
    expect(element.classList.contains("is-loading")).toBe(true);
    expect(render).not.toHaveBeenCalled();
    finish("Loaded!");
    await vi.advanceTimersByTimeAsync(0);
    expect(element.classList.contains("is-waiting")).toBe(false);
    expect(element.querySelector(".dg-card__body").textContent).toBe("Loaded!");
  });

  it("loads again on its timer", async () => {
    const load = vi.fn().mockResolvedValue("x");
    setup(defineWidget({ type: "loader", name: "Loader", render() {}, load, refreshEvery: 60000 }));
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(120000);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("gives load what it needs, with requests it can cancel", async () => {
    const load = vi.fn().mockResolvedValue("x");
    const { services } = setup(
      defineWidget({
        type: "loader",
        name: "Loader",
        render() {},
        load,
        settings: [{ key: "a", label: "A", type: "text", default: "1" }],
      })
    );
    await vi.advanceTimersByTimeAsync(0);
    const context = load.mock.calls[0][0];
    expect(context.settings).toEqual({ a: "1" });
    expect(context.connections.github).toBeDefined();
    expect(context.signal).toBeInstanceOf(AbortSignal);
    await context.fetchJson("https://example.com");
    expect(services.fetchJson).toHaveBeenCalledWith("https://example.com", { signal: context.signal });
  });

  it("offers to set itself up", () => {
    const { element, actions } = setup(
      defineWidget({
        type: "needy",
        name: "Needy",
        render() {
          throw new NeedsSetup("Pick something");
        },
      })
    );
    expect(element.classList.contains("has-overlay")).toBe(true);
    expect(element.querySelector(".dg-card__notice").textContent).toContain("Pick something");
    element.querySelector(".dg-card__notice button").click();
    expect(actions.configure).toHaveBeenCalledWith("c1");
  });

  it("offers to connect", async () => {
    const load = vi.fn().mockRejectedValue(new NeedsConnection("github", "Add a token"));
    const { element, actions } = setup(defineWidget({ type: "gh", name: "GH", render() {}, load }));
    await vi.advanceTimersByTimeAsync(0);
    const button = element.querySelector(".dg-card__notice button");
    expect(button.textContent).toBe("Connect GitHub");
    button.click();
    expect(actions.connect).toHaveBeenCalledWith("github");
  });

  it("offers to try again when loading fails", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("Server's down")).mockResolvedValue("Back!");
    const render = vi.fn((root, { data }) => (root.textContent = data));
    const { element } = setup(defineWidget({ type: "flaky", name: "Flaky", render, load }));
    await vi.advanceTimersByTimeAsync(0);
    expect(element.textContent).toContain("Server's down");
    element.querySelector(".dg-card__notice button").click();
    await vi.advanceTimersByTimeAsync(0);
    expect(element.classList.contains("has-notice")).toBe(false);
    expect(element.querySelector(".dg-card__body").textContent).toBe("Back!");
  });

  it("keeps what it had when a refresh fails, and says so quietly", async () => {
    const load = vi.fn().mockResolvedValueOnce("First").mockRejectedValue(new Error("Offline"));
    const render = vi.fn((root, { data }) => (root.textContent = data));
    const { card, element } = setup(defineWidget({ type: "flaky", name: "Flaky", render, load }));
    await vi.advanceTimersByTimeAsync(0);
    await card.refresh();
    expect(element.querySelector(".dg-card__body").textContent).toBe("First");
    expect(element.classList.contains("has-chip")).toBe(true);
    expect(element.classList.contains("has-overlay")).toBe(false);
  });

  it("starts afresh when its settings change, and just redraws when resized", async () => {
    const load = vi.fn().mockResolvedValue("x");
    const render = vi.fn();
    const { card } = setup(
      defineWidget({ type: "loader", name: "Loader", render, load, settings: [{ key: "a", label: "A", type: "text" }] })
    );
    await vi.advanceTimersByTimeAsync(0);
    card.update({ id: "c1", type: "loader", x: 0, y: 0, w: 6, h: 3, settings: {} });
    expect(load).toHaveBeenCalledTimes(1);
    expect(render).toHaveBeenCalledTimes(2);
    card.update({ id: "c1", type: "loader", x: 0, y: 0, w: 6, h: 3, settings: { a: "new" } });
    await vi.advanceTimersByTimeAsync(0);
    expect(load).toHaveBeenCalledTimes(2);
    expect(load.mock.calls[1][0].settings).toEqual({ a: "new" });
  });

  it("stops everything when it's removed", async () => {
    const render = vi.fn();
    const destroy = vi.fn();
    const { card } = setup(defineWidget({ type: "tick", name: "Tick", render, destroy, tickEvery: 1000 }));
    card.destroy();
    await vi.advanceTimersByTimeAsync(5000);
    expect(render).toHaveBeenCalledTimes(1);
    expect(destroy).toHaveBeenCalled();
    expect(document.querySelector(".dg-card")).toBeNull();
  });

  it("says when its widget isn't in this version", () => {
    const { element } = setup(undefined, { type: "hologram" });
    expect(element.querySelector(".dg-card__title").textContent).toBe("Unknown widget");
    expect(element.textContent).toContain('"hologram"');
  });

  it("has buttons for its settings and for removing it", () => {
    const { element, actions } = setup(defineWidget({ type: "x", name: "X", render() {} }));
    element.querySelector('[data-action="configure"]').click();
    element.querySelector('[data-action="remove"]').click();
    expect(actions.configure).toHaveBeenCalledWith("c1");
    expect(actions.remove).toHaveBeenCalledWith("c1");
  });
});
