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
