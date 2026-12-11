import "./weather.css";

import { el, raw } from "klods-js";

import { defineWidget, NeedsSetup } from "../../core/widget.js";
import { currentPosition, daylight, forecastUrl, parseForecast, sunEvents, weatherFor } from "./forecast.js";
import { sunIcon, weatherIcon } from "./icons.js";

const degrees = (value) => `${Math.round(value)}°`;

/** "14" for 14:00, in the place's own time. */
function hourLabel(time, locale) {
  const [hours] = time.slice(11, 16).split(":").map(Number);
  return new Intl.DateTimeFormat(locale, { hour: "numeric" }).format(new Date(2000, 0, 1, hours));
}

/** "08:31" from "2026-12-11T08:31", in the place's own time. */
export function clockTime(time, locale) {
  const [hours, minutes] = time.slice(11, 16).split(":").map(Number);
  return new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(
    new Date(2000, 0, 1, hours, minutes)
  );
}

/** "7 h 6 min" */
export function duration(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours} h`, rest && `${rest} min`].filter(Boolean).join(" ") || "0 min";
}

const SUN_WORDS = { sunrise: "Sunrise", sunset: "Sunset" };

/** Today's sunrise and sunset, and how long the day is. */
function sunLine(today, locale) {
  const length = daylight(today);
  if (!length) return null;
  const part = (kind) =>
    el("span", { class: "weather__sun-time", title: SUN_WORDS[kind] }, [
      raw(sunIcon(kind, SUN_WORDS[kind])),
      clockTime(today[kind], locale),
    ]);
  return el("div", { class: "weather__sun" }, [
    part("sunrise"),
    part("sunset"),
    el("span", { class: "weather__daylight" }, `${duration(length)} of daylight`),
  ]);
}

/** A sunrise or sunset, slotted in among the hours. */
function sunHour({ kind, time }, locale) {
  return el("li", { class: ["weather__hour", "weather__hour--sun"] }, [
    el("span", { class: "weather__when" }, clockTime(time, locale)),
    el("span", { class: "weather__mini" }, raw(sunIcon(kind, SUN_WORDS[kind]))),
    el("span", { class: "weather__hour-temp" }, SUN_WORDS[kind]),
  ]);
}

function weekdayLabel(date, index, locale) {
  if (index === 0) return "Today";
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, { weekday: "short" }).format(new Date(year, month - 1, day));
}

export default defineWidget({
  type: "weather",
  name: "Weather",
  description:
    "Now, the next hours, sunrise and sunset, and the week ahead, from Open-Meteo. Make it bigger to see more.",
  icon: "⛅",
  size: { w: 5, h: 4, minW: 3, minH: 2 },
  refreshEvery: 15 * 60 * 1000,
  settings: [
    { key: "location", label: "Place", type: "location", required: true },
    {
      key: "units",
      label: "Units",
      type: "select",
      default: "celsius",
      options: [
        { value: "celsius", label: "°C and km/h" },
        { value: "fahrenheit", label: "°F and mph" },
      ],
    },
  ],
  title: (settings) => settings.location?.name || "Weather",
  async load({ settings, fetchJson, signal }) {
    const place = settings.location;
    if (!place) throw new NeedsSetup("Choose a place for the weather.");
    const where = place.current ? await currentPosition() : place;
    return parseForecast(await fetchJson(forecastUrl(where, settings.units), { signal }));
  },
  render(root, { data, locale }) {
    if (!data) return;
    const { current, hours, days, units } = data;
    const now = weatherFor(current.code);
    const today = days[0];
    const coldest = Math.min(...days.map((day) => day.min));
    const warmest = Math.max(...days.map((day) => day.max));
    const suns = sunEvents(hours, days, current.time);
    const along = (value) => `${(((value - coldest) / (warmest - coldest || 1)) * 100).toFixed(1)}%`;

    root.replaceChildren(
      el("div", { class: "weather" }, [
        el("div", { class: "weather__now" }, [
          el("div", { class: "weather__icon" }, raw(weatherIcon(now.kind, current.day, now.label))),
          el("div", { class: "weather__reading" }, [
            el("div", { class: "weather__temp" }, degrees(current.temperature)),
            el("div", { class: "weather__summary" }, now.label),
            el("div", { class: "weather__detail" }, [
              `Feels ${degrees(current.feelsLike)}`,
              today ? ` · ↑${degrees(today.max)} ↓${degrees(today.min)}` : "",
              ` · ${Math.round(current.wind)} ${units.wind}`,
            ]),
          ]),
          sunLine(today, locale),
        ]),
        el(
          "ol",
          { class: "weather__hours", "aria-label": "Next hours" },
          hours.flatMap((hour, index) => {
            const kind = weatherFor(hour.code);
            return [
              el("li", { class: "weather__hour" }, [
                el("span", { class: "weather__when" }, index === 0 ? "Now" : hourLabel(hour.time, locale)),
                el("span", { class: "weather__mini" }, raw(weatherIcon(kind.kind, hour.day, kind.label))),
                el("span", { class: "weather__hour-temp" }, degrees(hour.temperature)),
                hour.rain ? el("span", { class: "weather__rain" }, `${hour.rain}%`) : null,
              ]),
              ...suns.filter((sun) => sun.after === index).map((sun) => sunHour(sun, locale)),
            ];
          })
        ),
        el(
          "ol",
          { class: "weather__days", "aria-label": "This week" },
          days.map((day, index) => {
            const kind = weatherFor(day.code);
            return el("li", { class: "weather__day" }, [
              el("span", { class: "weather__when" }, weekdayLabel(day.date, index, locale)),
              el("span", { class: "weather__mini" }, raw(weatherIcon(kind.kind, true, kind.label))),
              el("span", { class: "weather__range" }, [
                el("span", { class: "weather__min" }, degrees(day.min)),
                el("span", { class: "weather__bar", style: `--from: ${along(day.min)}; --to: ${along(day.max)}` }),
                el("span", { class: "weather__max" }, degrees(day.max)),
              ]),
            ]);
          })
        ),
      ]).render()
    );
  },
});
