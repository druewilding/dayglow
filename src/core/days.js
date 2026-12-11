// Days for the color calendar: which days a month has, where it starts in a
// week that begins on Monday, and a random day for "Surprise me".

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
