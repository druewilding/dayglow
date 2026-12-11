import { getDailyPalette } from "daily-color";
import { expect, it } from "vitest";

import palette, { swatches } from "../../../../src/widgets/palette/index.js";

it("starts with the day's color, then the ones that go with it", () => {
  const colors = getDailyPalette(new Date(2026, 11, 11));
  const list = swatches(colors);
  expect(list[0]).toEqual({ name: "Today", hex: colors.color });
  expect(list.map((swatch) => swatch.hex)).toContain(colors.complementary);
  expect(new Set(list.map((swatch) => swatch.hex)).size).toBe(list.length);
});

it("draws a swatch for each, which says its hex", () => {
  const root = document.createElement("div");
  const colors = getDailyPalette(new Date(2026, 11, 11));
  palette.render(root, { theme: { palette: colors } });
  const buttons = root.querySelectorAll("button.palette__swatch");
  expect(buttons).toHaveLength(swatches(colors).length);
  expect(buttons[0].textContent).toContain(colors.color);
});

it("names the big swatch after the day, when it isn't today", () => {
  const root = document.createElement("div");
  const now = new Date(2026, 11, 11, 14);
  const name = () => root.querySelector(".palette__swatch--big .palette__name").textContent;
  palette.render(root, { theme: { date: new Date(2026, 11, 11), palette: getDailyPalette(now) }, now });
  expect(name()).toBe("Today");
  const other = new Date(2026, 11, 3);
  palette.render(root, { theme: { date: other, palette: getDailyPalette(other) }, now });
  // In the browser's own language, like the rest of the dashboard
  expect(name()).toBe(other.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }));
});
