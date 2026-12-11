// Every widget, checked the same way. A new widget gets these tests for free
// as soon as its folder exists.

import { describe, expect, it } from "vitest";

import { buildTheme } from "../../../src/core/theme.js";
import { defaultSettings, NeedsConnection, NeedsSetup } from "../../../src/core/widget.js";
import { widgets } from "../../../src/widgets/index.js";

const theme = buildTheme(new Date(2026, 11, 11), "dark");
const all = widgets.list();

describe("the widgets", () => {
  it("are all found", () => {
    expect(all.map((widget) => widget.type).sort()).toEqual(
      expect.arrayContaining(["calendar", "clock", "count-up", "countdown", "github", "palette", "weather"])
    );
  });
});

describe.each(all.map((widget) => [widget.type, widget]))("%s", (_, widget) => {
  it("describes itself for the gallery", () => {
    expect(widget.name.length).toBeGreaterThan(2);
    expect(widget.description.length).toBeGreaterThan(10);
    expect(widget.icon).toBeTruthy();
  });

  it("fits the grid", () => {
    expect(widget.size.w).toBeLessThanOrEqual(12);
    expect(widget.size.minW).toBeGreaterThanOrEqual(1);
    expect(widget.size.minH).toBeGreaterThanOrEqual(1);
  });

  it("has defaults that are among its options", () => {
    for (const field of widget.settings.filter((f) => f.type === "select")) {
      const values = field.options.map((option) => (typeof option === "string" ? option : option.value));
      expect(values, field.key).toContain(defaultSettings(widget)[field.key]);
    }
  });

  it("has a title with its default settings", () => {
    expect(widget.title(defaultSettings(widget))).toMatch(/\S/);
  });

  it("draws with its default settings, or says what it needs", () => {
    const root = document.createElement("div");
    const draw = () =>
      widget.render(root, {
        settings: defaultSettings(widget),
        data: undefined,
        now: new Date(2026, 11, 11, 14, 0),
        size: widget.size,
        theme,
        palette: theme.palette,
      });
    try {
      draw();
    } catch (error) {
      expect(error).toSatisfy((e) => e instanceof NeedsSetup || e instanceof NeedsConnection);
    }
  });

  it("refreshes a sensible amount: not hammering any service", () => {
    if (widget.load) expect(widget.refreshEvery).toBeGreaterThanOrEqual(60 * 1000);
    if (widget.tickEvery) expect(widget.tickEvery).toBeGreaterThanOrEqual(1000);
  });
});
