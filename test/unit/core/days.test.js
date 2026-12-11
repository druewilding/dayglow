import { describe, expect, it } from "vitest";

import { monthGrid, randomDay, sameDay, stepMonth } from "../../../src/core/days.js";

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
