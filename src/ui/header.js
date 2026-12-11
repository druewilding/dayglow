import { button, el, showToast } from "klods-js";

import { createDayPicker } from "./day-picker.js";

/** "Good morning", "Good afternoon" … by the hour. */
export function greeting(date, name = "") {
  const hour = date.getHours();
  const part = hour < 5 ? "Good night" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  return name ? `${part}, ${name}` : part;
}

/** The ISO week number: weeks start on Monday, and week 1 has the year's first Thursday. */
export function isoWeek(date) {
  const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const weekday = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - weekday);
  const yearStart = new Date(Date.UTC(day.getUTCFullYear(), 0, 1));
  return Math.ceil(((day - yearStart) / 86400000 + 1) / 7);
}

async function copy(hex) {
  try {
    await navigator.clipboard.writeText(hex);
    showToast({ variant: "success", duration: 2000 }, `Copied ${hex}`);
  } catch {
    // Copying isn't allowed here: nothing to do
  }
}

/** Can this browser show popovers? Safari before 17 and older Firefoxes can't. */
const canPopover = () => typeof HTMLElement !== "undefined" && "togglePopover" in HTMLElement.prototype;

export function createHeader({
  onEdit,
  onAdd,
  onTidy,
  onSettings,
  onPickDay = () => {},
  random,
  popovers = canPopover(),
}) {
  const hello = el("h1", { class: "dg-hello" }).render();
  const today = el("p", { class: "dg-today" }).render();
  const swatch = el("span", { class: "dg-swatch__dot", "aria-hidden": "true" }).render();
  const hex = el("span", { class: "dg-swatch__hex" }).render();
  const day = el("span", { class: "dg-swatch__day" }).render();
  const picker = createDayPicker({ onPick: (date) => onPickDay(date), onCopy: copy, random });
  const colorButton = el("button", { type: "button", class: "dg-swatch", "aria-haspopup": "dialog" }, [
    swatch,
    hex,
    day,
  ]).render();
  if (popovers) {
    // The browser opens and closes the calendar, and closes it on a click elsewhere or Escape
    colorButton.popoverTargetElement = picker.element;
    picker.element.addEventListener("beforetoggle", (event) => {
      if (event.newState === "open") picker.placeUnder(colorButton);
      colorButton.setAttribute("aria-expanded", String(event.newState === "open"));
    });
  } else {
    // No calendar without popovers: the color copies itself, as it always did
    colorButton.removeAttribute("aria-haspopup");
    colorButton.addEventListener("click", () => copy(hex.textContent));
  }

  const editButton = button({ class: "dg-pill", "data-action": "edit", onClick: () => onEdit() }, "Edit").render();
  const element = el("header", { class: "dg-top" }, [
    popovers ? picker.element : null,
    el("div", { class: "dg-top__hello" }, [hello, today]),
    el("nav", { class: "dg-top__actions", "aria-label": "Dashboard" }, [
      colorButton,
      button(
        { class: "dg-pill dg-only-editing", "data-action": "tidy", onClick: () => onTidy(), title: "Close the gaps" },
        "Tidy up"
      ),
      button({ class: "dg-pill dg-pill--accent", "data-action": "add", onClick: () => onAdd() }, "+ Add widget"),
      editButton,
      button(
        {
          class: "dg-pill dg-pill--round",
          "data-action": "settings",
          "aria-label": "Settings",
          title: "Settings",
          onClick: () => onSettings(),
        },
        "⚙︎"
      ),
    ]),
  ]).render();

  return {
    element,
    /** `colorDay` is the day whose colors are showing, when it isn't today. */
    update({ now, name, locale, color, colorDay = null }) {
      hello.textContent = greeting(now, name);
      const date = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" }).format(now);
      today.textContent = `${date} · week ${isoWeek(now)}`;
      swatch.style.background = color;
      hex.textContent = color;
      day.textContent = colorDay
        ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(colorDay)
        : "";
      day.hidden = !colorDay;
      const whose = colorDay ? `The colors of ${day.textContent}` : "Today's colors";
      colorButton.title = popovers ? `${whose}: pick another day` : `${whose}: click to copy`;
      picker.update({ selected: colorDay ?? now, today: now });
    },
    /** Is the color calendar open? */
    isPickerOpen: () => popovers && picker.isOpen(),
    setEditing(editing) {
      editButton.textContent = editing ? "Done" : "Edit";
      editButton.classList.toggle("dg-pill--accent", editing);
    },
  };
}
