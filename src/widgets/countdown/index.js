import "./countdown.css";

import { el } from "klods-js";

import { calendarDaysBetween, parseDateTime, relativeTime, toDateTimeValue } from "../../core/format.js";
import { defineWidget, NeedsSetup } from "../../core/widget.js";

/** How long until the target: whole days, hours, minutes and seconds, and whether it has passed. */
export function timeUntil(target, now) {
  const total = target.getTime() - now.getTime();
  const left = Math.max(0, Math.floor(total / 1000));
  return {
    past: total <= 0,
    total,
    days: Math.floor(left / 86400),
    hours: Math.floor((left % 86400) / 3600),
    minutes: Math.floor((left % 3600) / 60),
    seconds: left % 60,
    // Nights between now and then, the way children count them
    sleeps: Math.max(0, calendarDaysBetween(now, target)),
  };
}

/** Midnight at the start of next year: the default thing to count down to. */
export function nextNewYear(now = new Date()) {
  return new Date(now.getFullYear() + 1, 0, 1);
}

const NEW_YEAR = "New Year";
const DAY = 24 * 60 * 60 * 1000;

/**
 * When to count down to. The date is saved when the card is added, so a New
 * Year countdown moves on to the next one, after a day of celebrating.
 */
export function countdownTarget({ title, target }, now) {
  const date = parseDateTime(target);
  if (!date || title !== NEW_YEAR || now - date < DAY) return date;
  const isNewYear = date.getTime() === new Date(date.getFullYear(), 0, 1).getTime();
  return isNewYear ? nextNewYear(now) : date;
}

const pad = (value) => String(value).padStart(2, "0");

function unit(value, label) {
  return el("div", { class: "countdown__unit" }, [
    el("span", { class: "countdown__value" }, value),
    el("span", { class: "countdown__label" }, label),
  ]);
}

export default defineWidget({
  type: "countdown",
  name: "Countdown",
  description: "Days, hours, minutes and seconds until something you're looking forward to.",
  icon: "⏳",
  size: { w: 4, h: 3, minW: 2, minH: 2 },
  tickEvery: 1000,
  settings: [
    { key: "title", label: "Counting down to", type: "text", default: NEW_YEAR, required: true },
    { key: "target", label: "When", type: "datetime", default: () => toDateTimeValue(nextNewYear()), required: true },
    { key: "emoji", label: "Emoji", type: "text", default: "🎆" },
    {
      key: "style",
      label: "Show",
      type: "select",
      default: "full",
      options: [
        { value: "full", label: "Days, hours, minutes and seconds" },
        { value: "sleeps", label: "Sleeps to go" },
      ],
    },
  ],
  title: (settings) => settings.title || "Countdown",
  render(root, { settings, now, locale }) {
    const target = countdownTarget(settings, now);
    if (!target) throw new NeedsSetup("When is it? Choose a date to count down to.");
    const left = timeUntil(target, now);
    const name = settings.title || "it";
    const emoji = settings.emoji
      ? el("span", { class: "countdown__emoji", "aria-hidden": "true" }, settings.emoji)
      : null;

    let content;
    if (left.past) {
      const justNow = now.getTime() - target.getTime() < DAY;
      content = el("div", { class: "countdown countdown--done" }, [
        emoji,
        el("p", { class: "countdown__headline" }, justNow ? `It's ${name}!` : name),
        justNow ? null : el("p", { class: "countdown__note" }, relativeTime(target, now, locale)),
      ]);
    } else if (settings.style === "sleeps") {
      content = el("div", { class: "countdown countdown--sleeps" }, [
        el("div", { class: "countdown__big" }, [emoji, el("span", { class: "countdown__value" }, left.sleeps)]),
        el(
          "p",
          { class: "countdown__note" },
          left.sleeps === 0 ? `${name} is today!` : `${left.sleeps === 1 ? "sleep" : "sleeps"} until ${name}`
        ),
      ]);
    } else {
      content = el("div", { class: "countdown countdown--full" }, [
        el("div", { class: "countdown__units" }, [
          unit(left.days, left.days === 1 ? "day" : "days"),
          unit(pad(left.hours), "hrs"),
          unit(pad(left.minutes), "min"),
          unit(pad(left.seconds), "sec"),
        ]),
        el("p", { class: "countdown__note" }, [emoji, " until ", name]),
      ]);
    }
    root.replaceChildren(content.render());
  },
});
