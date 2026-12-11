import "./palette.css";

import { contrastColor } from "daily-color";
import { el, showToast } from "klods-js";

import { sameDay } from "../../core/days.js";
import { defineWidget } from "../../core/widget.js";

/** The day's palette as named swatches, the day's color first, named `day`. */
export function swatches(palette, day = "Today") {
  return [
    { name: day, hex: palette.color },
    { name: "Complementary", hex: palette.complementary },
    { name: "Analogous", hex: palette.analogous[0] },
    { name: "Analogous", hex: palette.analogous[1] },
    { name: "Triadic", hex: palette.triadic[0] },
    { name: "Triadic", hex: palette.triadic[1] },
    { name: "Tetradic", hex: palette.tetradic[0] },
  ];
}

async function copy(hex) {
  try {
    await navigator.clipboard.writeText(hex);
    showToast({ variant: "success", duration: 2000 }, `Copied ${hex}`);
  } catch {
    showToast({ variant: "warning" }, `Couldn't copy ${hex}`);
  }
}

function swatch({ name, hex }, big = false) {
  return el(
    "button",
    {
      type: "button",
      class: ["palette__swatch", big && "palette__swatch--big"],
      style: { background: hex, color: contrastColor(hex) },
      title: `${name}: ${hex} (click to copy)`,
      onClick: () => copy(hex),
    },
    [el("span", { class: "palette__name" }, name), el("span", { class: "palette__hex" }, hex)]
  );
}

export default defineWidget({
  type: "palette",
  name: "Colors of the day",
  description: "Today's color from daily-color, and the colors that go with it. Click one to copy it.",
  icon: "🎨",
  size: { w: 3, h: 4, minW: 2, minH: 2 },
  settings: [{ key: "title", label: "Name", type: "text", default: "" }],
  title: (settings) => settings.title || "Colors of the day",
  render(root, { theme, now }) {
    const day =
      !theme.date || sameDay(theme.date, now)
        ? "Today"
        : theme.date.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
    const [today, ...rest] = swatches(theme.palette, day);
    root.replaceChildren(
      el("div", { class: "palette" }, [
        swatch(today, true),
        el(
          "div",
          { class: "palette__rest" },
          rest.map((s) => swatch(s))
        ),
      ]).render()
    );
  },
});
