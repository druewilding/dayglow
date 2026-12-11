// The color calendar: every day of a month as a square in its own daily
// color, like the one on druewilding.com. Picking a day turns the whole
// dashboard that day's colors at once, and the calendar stays open so you can
// try another. "Surprise me" picks any day this century.

import { contrastColor, getDailyColor } from "daily-color";
import { button, el } from "klods-js";

import { monthGrid, randomDay, sameDay, stepMonth } from "../core/days.js";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

/**
 * @param {object} options
 * @param {(date: Date | null) => void} options.onPick - A day was picked, or null to follow today again
 * @param {(hex: string) => void} options.onCopy
 * @param {() => number} [options.random] - For "Surprise me": 0 up to 1, like Math.random
 */
export function createDayPicker({ onPick, onCopy, random = Math.random }) {
  const title = el("h2", { class: "dg-days__title", "aria-live": "polite" }).render();
  const grid = el("ol", { class: "dg-days__grid" }).render();
  const copyButton = button({ class: "dg-days__copy", onClick: () => onCopy(colorOf(state.selected)) }).render();
  const todayButton = button(
    {
      class: "dg-days__today",
      onClick: () => todayButton.getAttribute("aria-disabled") !== "true" && pick(null),
    },
    "Today"
  ).render();

  const element = el(
    "div",
    { class: "dg-days", id: "dg-days", popover: "auto", role: "dialog", "aria-label": "Pick a day's colors" },
    [
      el("div", { class: "dg-days__bar" }, [
        button({ class: "dg-days__step", "aria-label": "Previous month", onClick: () => step(-1) }, "‹"),
        title,
        button({ class: "dg-days__step", "aria-label": "Next month", onClick: () => step(1) }, "›"),
      ]),
      grid,
      el("div", { class: "dg-days__foot" }, [
        button({ class: "dg-days__surprise", onClick: () => pick(randomDay(random())) }, "🎲 Surprise me"),
        todayButton,
        copyButton,
      ]),
    ]
  ).render();

  const state = { selected: new Date(), today: new Date(), shown: null, drawn: null };
  const colorOf = (date) => getDailyColor(date);
  const keyOf = (date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  const monthKey = ({ year, month }) => `${year}-${month}`;

  /** Builds the month's days. Only when the month changes, so a focused day keeps its focus. */
  function build() {
    const { year, month } = state.shown;
    title.textContent = new Date(year, month, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    const { offset, days } = monthGrid(year, month);
    const weekdays = WEEKDAYS.map((letter) =>
      el("li", { class: "dg-days__weekday", "aria-hidden": "true" }, letter).render()
    );
    const cells = days.map((date, index) => {
      const hex = colorOf(date);
      const day = el(
        "button",
        {
          type: "button",
          class: "dg-days__day",
          "data-day": keyOf(date),
          style: { "--day": hex, "--day-ink": contrastColor(hex) },
          title: hex,
          "aria-label": `${date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}, ${hex}`,
        },
        String(date.getDate())
      ).render();
      day.addEventListener("click", () => pick(date));
      const cell = el("li", {}, [day]).render();
      if (index === 0) cell.style.gridColumnStart = offset + 1;
      return cell;
    });
    grid.replaceChildren(...weekdays, ...cells);
    state.drawn = monthKey(state.shown);
  }

  /** Marks today and the day showing on the buttons that are there, and updates the buttons below. */
  function draw() {
    if (state.drawn !== monthKey(state.shown)) build();
    const selected = keyOf(state.selected);
    const today = keyOf(state.today);
    for (const day of grid.querySelectorAll(".dg-days__day")) {
      day.classList.toggle("is-selected", day.dataset.day === selected);
      day.classList.toggle("is-today", day.dataset.day === today);
      day.setAttribute("aria-pressed", String(day.dataset.day === selected));
    }
    const hex = colorOf(state.selected);
    copyButton.textContent = `Copy ${hex}`;
    copyButton.title = `Copy ${hex}`;
    // aria-disabled rather than disabled, so a focused Today button keeps its focus
    todayButton.setAttribute("aria-disabled", String(sameDay(state.selected, state.today)));
  }

  function show(date) {
    state.shown = { year: date.getFullYear(), month: date.getMonth() };
    draw();
  }

  function step(by) {
    state.shown = stepMonth(state.shown, by);
    draw();
  }

  function pick(date) {
    state.selected = date ?? state.today;
    show(state.selected);
    onPick(date && !sameDay(date, state.today) ? date : null);
  }

  /** Is it open? False where the browser doesn't know about popovers. */
  function isOpen() {
    try {
      return element.matches(":popover-open");
    } catch {
      return false;
    }
  }

  return {
    element,
    isOpen,
    /** Which day's colors are showing, and what today is. Opens on the selected day's month. */
    update({ selected, today }) {
      const same = state.shown && sameDay(selected, state.selected) && sameDay(today, state.today);
      state.selected = selected;
      state.today = today;
      if (same) return;
      // While it's open, stay on the month being looked at
      if (state.shown && isOpen()) draw();
      else show(selected);
    },
    /** Puts it just under `anchor`, lined up with its right edge. */
    placeUnder(anchor) {
      const rect = anchor.getBoundingClientRect();
      element.style.top = `${rect.bottom + 10}px`;
      element.style.right = `${Math.max(document.documentElement.clientWidth - rect.right, 8)}px`;
    },
  };
}
