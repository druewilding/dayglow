import { describe, expect, it, vi } from "vitest";

import { dayFromAddress, monthGrid, randomDay, sameDay, stepMonth } from "../../../src/core/days.js";

describe("monthGrid", () => {
  it("starts December 2026 on a Tuesday, one place in from Monday", () => {
    const { offset, days } = monthGrid(2026, 11);
    expect(offset).toBe(1);
    expect(days).toHaveLength(31);
    expect(days[0]).toEqual(new Date(2026, 11, 1));
    expect(days.at(-1)).toEqual(new Date(2026, 11, 31));
  });

  it("puts a month that starts on a Sunday at the end of the week", () => {
    expect(monthGrid(2026, 2).offset).toBe(6);
  });

  it("knows about leap years", () => {
    expect(monthGrid(2028, 1).days).toHaveLength(29);
    expect(monthGrid(2027, 1).days).toHaveLength(28);
  });
});

describe("stepMonth", () => {
  it("goes over the end of the year both ways", () => {
    expect(stepMonth({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 });
    expect(stepMonth({ year: 2027, month: 0 }, -1)).toEqual({ year: 2026, month: 11 });
  });
});

describe("randomDay", () => {
  it("picks from the whole of this century, first day to last", () => {
    expect(randomDay(0)).toEqual(new Date(2000, 0, 1));
    expect(randomDay(0.999999999)).toEqual(new Date(2099, 11, 31));
  });

  it("lands on midnight, even across summer time", () => {
    for (let i = 0; i < 200; i++) {
      const day = randomDay(i / 200);
      expect([day.getHours(), day.getMinutes()]).toEqual([0, 0]);
    }
  });
});

describe("sameDay", () => {
  it("ignores the time of day", () => {
    expect(sameDay(new Date(2026, 11, 11, 1), new Date(2026, 11, 11, 23))).toBe(true);
    expect(sameDay(new Date(2026, 11, 11), new Date(2026, 11, 12))).toBe(false);
  });
});

describe("dayFromAddress", () => {
  const now = new Date(2026, 11, 11, 14);

  it("takes a date", () => {
    expect(dayFromAddress("2041-06-03")(now)).toEqual(new Date(2041, 5, 3));
  });

  it("takes yesterday, today and tomorrow, which move on with the days", () => {
    expect(dayFromAddress("yesterday")(now)).toEqual(new Date(2026, 11, 10));
    expect(dayFromAddress("today")(now)).toBeNull();
    expect(dayFromAddress("tomorrow")(now)).toEqual(new Date(2026, 11, 12));
    expect(dayFromAddress("Tomorrow")(new Date(2026, 11, 31, 23))).toEqual(new Date(2027, 0, 1));
  });

  it("picks a random day this century once, and keeps it", () => {
    const random = vi.fn(() => 0.5);
    const day = dayFromAddress("random", random);
    expect(day(now)).toEqual(randomDay(0.5));
    expect(day(new Date(2026, 11, 12))).toEqual(randomDay(0.5));
    expect(random).toHaveBeenCalledTimes(1);
  });

  it("ignores anything else", () => {
    for (const value of [null, "", "someday", "constructor", "2026-13", "2026-02-31"]) {
      expect(dayFromAddress(value)).toBeNull();
    }
  });
});
