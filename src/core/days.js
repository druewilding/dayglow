// Days for the color calendar: which days a month has, where it starts in a
// week that begins on Monday, a random day for "Surprise me", and the day
// asked for in the address.

import { parseDate } from "./format.js";

/** The first and last days "Surprise me" picks from: this century. */
export const CENTURY = { from: new Date(2000, 0, 1), to: new Date(2099, 11, 31) };

export function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/**
 * A month for a calendar: `offset` is how many blank places come before the
 * 1st in a week that starts on Monday, and `days` is every day in it.
 */
export function monthGrid(year, month) {
  const first = new Date(year, month, 1);
  const count = new Date(year, month + 1, 0).getDate();
  return {
    offset: (first.getDay() + 6) % 7,
    days: Array.from({ length: count }, (_, index) => new Date(year, month, index + 1)),
  };
}

/** The month before or after (step -1 or 1) a { year, month }. */
export function stepMonth({ year, month }, step) {
  const date = new Date(year, month + step, 1);
  return { year: date.getFullYear(), month: date.getMonth() };
}

/**
 * Any day this century, each as likely as any other. `random` is a number
 * from 0 up to (not including) 1, like Math.random() gives.
 */
export function randomDay(random = Math.random(), { from, to } = CENTURY) {
  // Count in whole calendar days, so summer time doesn't tip it into the day before
  const start = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const end = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  const days = Math.round((end - start) / 86400000) + 1;
  return new Date(from.getFullYear(), from.getMonth(), from.getDate() + Math.floor(random * days));
}

const WORDS = {
  yesterday: (now) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1),
  today: () => null,
  tomorrow: (now) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1),
};

/**
 * The day asked for with ?date= in the address, as a function from now to
 * the day whose colors to show (null for today), or null if it's not a day.
 * Takes "2041-06-03", "yesterday", "today", "tomorrow" or "random". Words
 * stay true from day to day: "tomorrow" moves on at midnight. "random" is
 * picked once, so the page doesn't change color whenever it's drawn.
 */
export function dayFromAddress(value, random = Math.random) {
  const word = value?.trim().toLowerCase();
  if (!word) return null;
  if (Object.hasOwn(WORDS, word)) return WORDS[word];
  if (word === "random") {
    const day = randomDay(random());
    return () => day;
  }
  const day = parseDate(word);
  return day ? () => day : null;
}
