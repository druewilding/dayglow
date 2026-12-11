import "./calendar.css";

import { el } from "klods-js";

import { dayHeading, relativeTime, timeOfDay } from "../../core/format.js";
import { defineWidget } from "../../core/widget.js";
import { groupByDay, listCalendars, loadEvents } from "./events.js";

const MINUTE = 60 * 1000;

/** What's happening with an event right now: on, soon, or neither. */
export function eventState(event, now) {
  if (event.start <= now && event.end > now) {
    return { state: "now", progress: (now - event.start) / (event.end - event.start) };
  }
  if (event.start > now && event.start - now <= 60 * MINUTE) return { state: "soon" };
  return { state: "later" };
}

function eventRow(event, now, locale) {
  const { state, progress } = eventState(event, now);
  const accent = `var(--dg-accent-${(event.calendarIndex % 6) + 1})`;
  const when =
    state === "now"
      ? `Now · ${relativeTime(event.end, now, locale).replace(/^in /, "")} left`
      : state === "soon"
        ? relativeTime(event.start, now, locale)
        : event.location;
  return el("li", { class: ["cal__event", `cal__event--${state}`], style: `--event-color: ${accent}` }, [
    el("time", { class: "cal__time", datetime: event.start.toISOString() }, [
      el("span", {}, timeOfDay(event.start, locale)),
      el("span", { class: "cal__until" }, timeOfDay(event.end, locale)),
    ]),
    el("div", { class: "cal__what" }, [
      el("a", { class: "cal__title", href: event.link || undefined, target: "_blank", rel: "noreferrer" }, event.title),
      when ? el("div", { class: "cal__when" }, when) : null,
      state === "now"
        ? el("div", { class: "cal__progress", style: `--progress: ${(progress * 100).toFixed(1)}%` })
        : null,
    ]),
    event.meeting && state !== "later"
      ? el("a", { class: "cal__join", href: event.meeting, target: "_blank", rel: "noreferrer" }, "Join")
      : null,
  ]);
}

export default defineWidget({
  type: "calendar",
  name: "Google Calendar",
  description: "What's on today and the next few days, from one or more of your Google calendars.",
  icon: "📅",
  size: { w: 4, h: 6, minW: 3, minH: 3 },
  needs: ["google"],
  refreshEvery: 5 * MINUTE,
  tickEvery: 30 * 1000,
  settings: [
    { key: "title", label: "Name", type: "text", default: "Calendar" },
    {
      key: "calendars",
      label: "Calendars",
      type: "multiselect",
      help: "None chosen means your main calendar.",
      options: (context) => listCalendars(context),
    },
    { key: "days", label: "Days to show", type: "number", default: 3, min: 1, max: 14 },
    { key: "showDeclined", label: "Show events I've declined", type: "toggle", default: false },
  ],
  async load({ settings, google, fetchJson, signal }) {
    const events = await loadEvents({ ...settings, now: new Date() }, { google, fetchJson, signal });
    return { events };
  },
  render(root, { settings, data, now, locale }) {
    if (!data) return;
    const days = groupByDay(data.events, now, settings.days || 3);
    root.replaceChildren(
      el(
        "div",
        { class: "cal" },
        days.map((day, index) =>
          el("section", { class: "cal__day" }, [
            el("h3", { class: "cal__heading" }, dayHeading(day.date, now, locale)),
            day.allDay.length
              ? el(
                  "ul",
                  { class: "cal__all-day" },
                  day.allDay.map((event) =>
                    el("li", { style: `--event-color: var(--dg-accent-${(event.calendarIndex % 6) + 1})` }, event.title)
                  )
                )
              : null,
            day.timed.length
              ? el(
                  "ol",
                  { class: "cal__events" },
                  day.timed.map((event) => eventRow(event, now, locale))
                )
              : day.allDay.length
                ? null
                : el("p", { class: "cal__empty" }, index === 0 ? "Nothing else today ✨" : "Nothing planned"),
          ])
        )
      ).render()
    );
  },
});
