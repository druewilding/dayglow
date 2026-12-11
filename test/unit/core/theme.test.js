import { contrastRatio, getDailyColor } from "daily-color";
import { describe, expect, it } from "vitest";

import { buildTheme, faviconSvg, mix, resolveMode, rgba, themeVariables } from "../../../src/core/theme.js";

// A year and a half of days, so every kind of color gets a turn
const days = Array.from({ length: 550 }, (_, index) => new Date(2026, 0, 1 + index));

describe.each(["dark", "light"])("the %s theme", (mode) => {
  it("is made from the day's color", () => {
    const date = new Date(2026, 11, 11);
    const theme = buildTheme(date, mode);
    expect(theme.palette.color).toBe(getDailyColor(date));
    expect(theme.fill).toBe(getDailyColor(date));
    expect(theme.mode).toBe(mode);
  });

  it("has text that reads easily on cards, whatever the day's color", () => {
    for (const date of days) {
      const theme = buildTheme(date, mode);
      const where = `${date.toDateString()} (${theme.palette.color})`;
      expect(contrastRatio(theme.text, theme.backdrop), where).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(theme.muted, theme.backdrop), where).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("has accent and status colors that read on cards", () => {
    for (const date of days) {
      const theme = buildTheme(date, mode);
      for (const color of [...theme.accents, theme.success, theme.warning, theme.danger]) {
        expect(contrastRatio(color, theme.backdrop), `${date.toDateString()} ${color}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("checks against the hardest place a card can be", () => {
    const theme = buildTheme(new Date(2026, 5, 21), mode);
    const backdrops = [theme.background, ...theme.aurora].map((backdrop) =>
      mix(theme.glass, backdrop, theme.glassAlpha)
    );
    for (const backdrop of backdrops) {
      expect(contrastRatio(theme.text, backdrop)).toBeGreaterThanOrEqual(
        contrastRatio(theme.text, theme.backdrop) - 0.001
      );
    }
  });

  it("has headings that stand out from the aurora behind them", () => {
    for (const date of days) {
      const theme = buildTheme(date, mode);
      // The greeting is big, so large text's 3:1 is enough
      for (const blob of theme.aurora) expect(contrastRatio(theme.text, blob)).toBeGreaterThanOrEqual(3);
    }
  });

  it("has readable text on the day's color itself", () => {
    for (const date of days) {
      const theme = buildTheme(date, mode);
      expect(contrastRatio(theme.onFill, theme.fill)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("themeVariables", () => {
  it("sets dayglow's colors and klods' to match", () => {
    const variables = themeVariables(buildTheme(new Date(2026, 11, 11), "dark"));
    expect(variables["--dg-text"]).toMatch(/^#[0-9a-f]{6}$/);
    expect(variables["--dg-accent-6"]).toMatch(/^#[0-9a-f]{6}$/);
    expect(variables["--klods-color-accent"]).toBe(variables["--dg-accent"]);
    expect(variables["--dg-glass"]).toMatch(/^rgb\(\d+ \d+ \d+ \/ 0\.\d+\)$/);
  });
});

describe("helpers", () => {
  it("mixes colors", () => {
    expect(mix("#ffffff", "#000000", 0.5)).toBe("#808080");
    expect(mix("#ff0000", "#0000ff", 1)).toBe("#ff0000");
  });

  it("writes rgba colors", () => {
    expect(rgba("#ff8000", 0.5)).toBe("rgb(255 128 0 / 0.5)");
  });

  it("follows the computer's setting in auto mode", () => {
    expect(resolveMode("auto", true)).toBe("dark");
    expect(resolveMode("auto", false)).toBe("light");
    expect(resolveMode("light", true)).toBe("light");
    expect(resolveMode("dark", false)).toBe("dark");
  });

  it("draws a favicon in the day's colors", () => {
    const theme = buildTheme(new Date(2026, 11, 11), "dark");
    expect(faviconSvg(theme)).toContain(theme.palette.color);
  });
});
