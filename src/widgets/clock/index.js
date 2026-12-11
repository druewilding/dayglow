import "./clock.css";

import { el } from "klods-js";

import { defineWidget } from "../../core/widget.js";

/** The time in a time zone (or here, when it's ""), in pieces. */
export function clockParts(now, { timezone = "", hour12 = "auto", locale } = {}) {
  const zone = timezone || undefined;
  const hourCycle = hour12 === "12h" ? "h12" : hour12 === "24h" ? "h23" : undefined;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat(locale, {
      timeZone: zone,
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      hourCycle,
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value])
  );
  const clock24 = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((part) => [part.type, Number(part.value)])
  );
  return {
    hours: parts.hour,
    minutes: parts.minute,
    seconds: parts.second,
    period: parts.dayPeriod ?? "",
    date: new Intl.DateTimeFormat(locale, { timeZone: zone, weekday: "long", day: "numeric", month: "long" }).format(
      now
    ),
    // For the hands
    hour24: clock24.hour,
    minute: clock24.minute,
    second: clock24.second,
  };
}

/** Where the hands point, in degrees from 12. */
export function handAngles({ hour24, minute, second }) {
  const round = (degrees) => Math.round(degrees * 100) / 100;
  return {
    hour: round(((hour24 % 12) + minute / 60) * 30),
    minute: round((minute + second / 60) * 6),
    second: second * 6,
  };
}

function zoneName(timezone) {
  return timezone.split("/").pop().replaceAll("_", " ");
}

const views = new WeakMap();

function buildDigital(root) {
  const hm = el("span", { class: "clock__hm" }).render();
  const sec = el("span", { class: "clock__sec" }).render();
  const period = el("span", { class: "clock__period" }).render();
  const date = el("div", { class: "clock__date" }).render();
  root.append(
    el("div", { class: "clock clock--digital" }, [
      el("div", { class: "clock__time" }, [hm, sec, period]),
      date,
    ]).render()
  );
  return { hm, sec, period, date };
}

function buildAnalog(root) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("class", "clock__face");
  svg.setAttribute("role", "img");
  const ticks = Array.from({ length: 60 }, (_, index) => {
    const major = index % 5 === 0;
    return `<line x1="50" y1="${major ? 7 : 6}" x2="50" y2="${major ? 13 : 9}" class="clock__tick${major ? " clock__tick--major" : ""}" transform="rotate(${index * 6} 50 50)"/>`;
  }).join("");
  svg.innerHTML = `
    <circle cx="50" cy="50" r="47" class="clock__rim"/>
    ${ticks}
    <line x1="50" y1="54" x2="50" y2="27" class="clock__hand clock__hand--hour"/>
    <line x1="50" y1="56" x2="50" y2="15" class="clock__hand clock__hand--minute"/>
    <g class="clock__hand--second"><line x1="50" y1="60" x2="50" y2="11"/><circle cx="50" cy="11" r="2.2"/></g>
    <circle cx="50" cy="50" r="2.8" class="clock__pin"/>`;
  const date = el("div", { class: "clock__date" }).render();
  root.append(el("div", { class: "clock clock--analog" }, [svg, date]).render());
  const [hour, minute, second] = svg.querySelectorAll(".clock__hand--hour, .clock__hand--minute, .clock__hand--second");
  return { svg, hour, minute, second, date };
}

export default defineWidget({
  type: "clock",
  name: "Clock",
  description: "The time, here or anywhere. Add a few for a world clock.",
  icon: "🕰️",
  size: { w: 4, h: 4, minW: 2, minH: 2 },
  tickEvery: 1000,
  settings: [
    {
      key: "title",
      label: "Name",
      type: "text",
      help: "The card's name. Leave it empty to name it after the time zone.",
    },
    { key: "timezone", label: "Time zone", type: "timezone", default: "" },
    {
      key: "style",
      label: "Style",
      type: "select",
      default: "digital",
      options: [
        { value: "digital", label: "Digital" },
        { value: "analog", label: "Hands" },
      ],
    },
    {
      key: "hour12",
      label: "Hours",
      type: "select",
      default: "auto",
      options: [
        { value: "auto", label: "As my language does it" },
        { value: "24h", label: "24 hours" },
        { value: "12h", label: "12 hours" },
      ],
      showIf: (settings) => settings.style === "digital",
    },
    { key: "seconds", label: "Show seconds", type: "toggle", default: true },
  ],
  title: (settings) => settings.title || (settings.timezone ? zoneName(settings.timezone) : "Clock"),
  render(root, { settings, now, locale }) {
    const key = `${settings.style}`;
    let view = views.get(root);
    if (!view || view.key !== key) {
      root.replaceChildren();
      view = { key, ...(settings.style === "analog" ? buildAnalog(root) : buildDigital(root)) };
      views.set(root, view);
    }
    const parts = clockParts(now, { ...settings, locale });
    view.date.textContent = parts.date;

    if (settings.style === "analog") {
      const angles = handAngles(parts);
      view.hour.setAttribute("transform", `rotate(${angles.hour} 50 50)`);
      view.minute.setAttribute("transform", `rotate(${angles.minute} 50 50)`);
      view.second.setAttribute("transform", `rotate(${angles.second} 50 50)`);
      view.second.style.display = settings.seconds ? "" : "none";
      view.svg.setAttribute("aria-label", `${parts.hours}:${parts.minutes}`);
    } else {
      view.hm.textContent = `${parts.hours}:${parts.minutes}`;
      view.sec.textContent = settings.seconds ? `:${parts.seconds}` : "";
      view.period.textContent = parts.period;
    }
  },
});
