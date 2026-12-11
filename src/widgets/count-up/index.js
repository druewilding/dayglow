import "./count-up.css";

import { el } from "klods-js";

import { parseDate } from "../../core/format.js";
import { defineWidget, NeedsSetup } from "../../core/widget.js";

const DAY = 1000 * 60 * 60 * 24;

export const UNITS = [
  { key: "years", label: "years" },
  { key: "months", label: "months" },
  { key: "weeks", label: "weeks" },
  { key: "days", label: "days" },
];

/** How many digits every row shows, so the rows line up. Plenty for something to always be moving. */
export const DIGITS = 8;

/**
 * `value` with `digits` digits in all: the whole part, then as many decimals
 * as fit. So 46.2755962 becomes "46.275596" and 16901.6621 becomes "16901.662".
 */
export function toDigits(value, digits = DIGITS) {
  const whole = String(Math.trunc(Math.abs(value))).length;
  let decimals = Math.max(0, digits - whole);
  let text = value.toFixed(decimals);
  // Rounding up can add a digit in front (9.9999999 to 10.000000), so take one off the end.
  while (decimals > 0 && text.replace(/\D/g, "").length > digits) text = value.toFixed(--decimals);
  return text;
}

/**
 * How long it's been since `start`, in years, months, weeks and days, all
 * with fractions. Worked out the same way as howoldami, so they agree.
 */
export function elapsed(start, now) {
  const age = now.getFullYear() - start.getFullYear();
  const thisYears = new Date(now.getFullYear(), start.getMonth(), start.getDate());
  const days = (now - start) / DAY;
  return {
    years: age + (now - thisYears) / (DAY * 365.25),
    months: days / 30.44,
    weeks: days / 7,
    days,
  };
}

const views = new WeakMap();

/** Shows a number one character at a time, flipping the ones that changed, like howoldami. */
function flipTo(container, text, previous, flip) {
  if (container.childElementCount !== text.length) {
    container.replaceChildren(
      ...[...text].map((char) =>
        el("span", { class: ["count-up__char", /\d/.test(char) && "count-up__digit"] }, char).render()
      )
    );
    return;
  }
  [...text].forEach((char, index) => {
    if (previous[index] === char) return;
    const old = container.children[index];
    const next = el(
      "span",
      { class: ["count-up__char", /\d/.test(char) && "count-up__digit", flip && "count-up__flip"] },
      char
    ).render();
    if (flip) next.style.animationDuration = `${(Math.random() * 0.45 + 0.05).toFixed(2)}s`;
    old.replaceWith(next);
  });
}

export default defineWidget({
  type: "count-up",
  name: "Count up",
  description:
    "How long since a date, in years, months, weeks and days, to far too many decimal places. Like howoldami.",
  icon: "🎂",
  size: { w: 5, h: 3, minW: 3, minH: 2 },
  tickEvery: 1000,
  settings: [
    { key: "title", label: "Name", type: "text", default: "How old am I?" },
    {
      key: "start",
      label: "Counting up from",
      type: "date",
      required: true,
      help: "A birthday, an anniversary, a first day …",
    },
    {
      key: "units",
      label: "Show",
      type: "multiselect",
      default: ["years", "months", "weeks", "days"],
      options: UNITS.map(({ key, label }) => ({ value: key, label })),
    },
    { key: "flip", label: "Flip the digits", type: "toggle", default: true },
  ],
  title: (settings) => settings.title || "Count up",
  render(root, { settings, now }) {
    const start = parseDate(settings.start);
    if (!start) throw new NeedsSetup("Choose a date to count up from.");
    const units = UNITS.filter(({ key }) => (settings.units?.length ? settings.units : ["years"]).includes(key));
    const key = units.map((u) => u.key).join();

    let view = views.get(root);
    if (!view || view.key !== key) {
      root.replaceChildren();
      const rows = units.map((unit) => {
        const value = el("span", { class: "count-up__value" }).render();
        return {
          unit,
          value,
          previous: "",
          row: el("div", { class: "count-up__row" }, [value, el("span", { class: "count-up__unit" }, unit.label)]),
        };
      });
      root.append(
        el(
          "div",
          { class: ["count-up", `count-up--${rows.length}`] },
          rows.map((r) => r.row)
        ).render()
      );
      view = { key, rows };
      views.set(root, view);
    }

    const values = elapsed(start, now);
    for (const row of view.rows) {
      const text = toDigits(values[row.unit.key]);
      flipTo(row.value, text, row.previous, settings.flip !== false);
      row.previous = text;
    }
  },
});
