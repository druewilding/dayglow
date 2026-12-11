// Dates, times and numbers in words, in the dashboard's language (the
// browser's, unless Settings → Appearance says otherwise).

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "in 5 minutes", "2 hours ago", "yesterday" … */
export function relativeTime(date, now, locale) {
  const diff = date.getTime() - now.getTime();
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" });
  const size = Math.abs(diff);
  // Rounded the same way into the past as into the future (Math.round(-1.5) is -1)
  const count = (unit) => Math.sign(diff) * Math.round(size / unit) || 0;
  if (size < MINUTE) return format.format(0, "minute");
  if (size < HOUR) return format.format(count(MINUTE), "minute");
  if (size < DAY) return format.format(count(HOUR), "hour");
  if (size < 30 * DAY) return format.format(count(DAY), "day");
  if (size < 365 * DAY) return format.format(count(30.44 * DAY), "month");
  return format.format(count(365.25 * DAY), "year");
}

/** "14:30" or "2:30 PM", as the language does it. */
export function timeOfDay(date, locale, options = {}) {
  return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", ...options }).format(date);
}

/** Midnight at the start of the date's day, in local time. */
export function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, date.getHours(), date.getMinutes());
}

/** Whole calendar days from a to b, ignoring the time of day (and summer time). */
export function calendarDaysBetween(a, b) {
  const utc = (date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((utc(b) - utc(a)) / DAY);
}

/** "Today", "Tomorrow", or e.g. "Monday 14 December". */
export function dayHeading(date, now, locale) {
  const days = calendarDaysBetween(now, date);
  if (days === 0 || days === 1 || days === -1) {
    const word = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(days, "day");
    return word.charAt(0).toUpperCase() + word.slice(1);
  }
  return new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" }).format(date);
}

/** A date input's "2026-12-11", as midnight that day in local time. */
export function parseDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  return realDate(new Date(year, month - 1, day), year, month, day);
}

/** The date, if it's the day asked for: 2026-02-31 would roll over into March, so it's null. */
function realDate(date, year, month, day) {
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

/** A datetime input's "2026-12-31T23:59", in local time. */
export function parseDateTime(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value ?? "");
  if (!match) return parseDate(value);
  const [, year, month, day, hour, minute] = match.map(Number);
  if (hour > 23 || minute > 59) return null;
  return realDate(new Date(year, month - 1, day, hour, minute), year, month, day);
}

/** A local date as a datetime input's value. */
export function toDateTimeValue(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
