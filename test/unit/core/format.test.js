import { describe, expect, it } from "vitest";

import {
  addDays,
  calendarDaysBetween,
  dayHeading,
  parseDate,
  parseDateTime,
  relativeTime,
  startOfDay,
  timeOfDay,
  toDateTimeValue,
} from "../../../src/core/format.js";

const now = new Date(2026, 11, 11, 14, 0);
const minutes = (count) => new Date(now.getTime() + count * 60 * 1000);

describe("relativeTime", () => {
  it.each([
    [minutes(0.2), "this minute"],
    [minutes(5), "in 5 min."],
    [minutes(-90), "2 hr. ago"],
    [minutes(-60 * 24 * 3), "3 days ago"],
    [minutes(60 * 24 * 60), "in 2 mo."],
    [minutes(-60 * 24 * 800), "2 yr. ago"],
  ])("says how far off %s is", (date, words) => {
    expect(relativeTime(date, now, "en-US")).toBe(words);
  });
});

describe("dates", () => {
  it("names nearby days in words", () => {
    expect(dayHeading(now, now, "en-GB")).toBe("Today");
    expect(dayHeading(addDays(now, 1), now, "en-GB")).toBe("Tomorrow");
    expect(dayHeading(addDays(now, 3), now, "en-GB")).toBe("Monday 14 December");
  });

  it("counts calendar days, ignoring the time and summer time", () => {
    expect(calendarDaysBetween(new Date(2026, 2, 28, 23, 0), new Date(2026, 2, 30, 1, 0))).toBe(2);
    expect(calendarDaysBetween(new Date(2026, 11, 11, 23, 59), new Date(2026, 11, 12, 0, 1))).toBe(1);
  });

  it("finds the start of the day", () => {
    expect(startOfDay(now)).toEqual(new Date(2026, 11, 11));
  });

  it("reads date and datetime inputs as local time", () => {
    expect(parseDate("2026-12-11")).toEqual(new Date(2026, 11, 11));
    expect(parseDateTime("2026-12-31T23:59")).toEqual(new Date(2026, 11, 31, 23, 59));
    expect(parseDateTime("2027-01-01")).toEqual(new Date(2027, 0, 1));
    expect(parseDate("")).toBeNull();
    expect(parseDate("soon")).toBeNull();
    expect(parseDateTime(undefined)).toBeNull();
  });

  it("turns away days that don't exist, instead of rolling over", () => {
    expect(parseDate("2026-02-31")).toBeNull();
    expect(parseDate("2026-13-01")).toBeNull();
    expect(parseDate("2026-00-10")).toBeNull();
    expect(parseDate("2028-02-29")).toEqual(new Date(2028, 1, 29));
    expect(parseDateTime("2026-02-31T10:00")).toBeNull();
    expect(parseDateTime("2026-12-11T24:00")).toBeNull();
    expect(parseDateTime("2026-12-11T10:60")).toBeNull();
  });

  it("writes datetime inputs' values", () => {
    expect(toDateTimeValue(new Date(2027, 0, 1, 9, 5))).toBe("2027-01-01T09:05");
  });

  it("writes the time of day as the language does", () => {
    expect(timeOfDay(new Date(2026, 0, 1, 14, 30), "en-GB")).toBe("14:30");
    expect(timeOfDay(new Date(2026, 0, 1, 14, 30), "en-US")).toBe("2:30 PM");
  });
});
