import { describe, expect, it } from "vitest";

import { NeedsSetup } from "../../../../src/core/widget.js";
import countdown, { countdownTarget, nextNewYear, timeUntil } from "../../../../src/widgets/countdown/index.js";

describe("timeUntil", () => {
  it("counts down in days, hours, minutes and seconds", () => {
    const left = timeUntil(new Date(2027, 0, 1), new Date(2026, 11, 11, 14, 23, 30));
    expect(left).toMatchObject({ past: false, days: 20, hours: 9, minutes: 36, seconds: 30, sleeps: 21 });
  });

  it("knows when it's passed", () => {
    expect(timeUntil(new Date(2026, 0, 1), new Date(2026, 0, 2))).toMatchObject({ past: true, days: 0, sleeps: 0 });
  });

  it("counts sleeps, not 24 hours", () => {
    expect(timeUntil(new Date(2026, 11, 12, 9, 0), new Date(2026, 11, 11, 22, 0)).sleeps).toBe(1);
  });
});

it("counts down to New Year to begin with", () => {
  expect(nextNewYear(new Date(2026, 11, 11))).toEqual(new Date(2027, 0, 1));
});

describe("countdownTarget", () => {
  const newYear = { title: "New Year", target: "2027-01-01T00:00" };

  it("celebrates New Year for a day, then moves on to the next one", () => {
    expect(countdownTarget(newYear, new Date(2026, 11, 31, 23, 59))).toEqual(new Date(2027, 0, 1));
    expect(countdownTarget(newYear, new Date(2027, 0, 1, 23, 59))).toEqual(new Date(2027, 0, 1));
    expect(countdownTarget(newYear, new Date(2027, 0, 2))).toEqual(new Date(2028, 0, 1));
    expect(countdownTarget(newYear, new Date(2029, 5, 1))).toEqual(new Date(2030, 0, 1));
  });

  it("leaves every other countdown where it is", () => {
    const now = new Date(2027, 0, 2);
    expect(countdownTarget({ ...newYear, title: "Moving day" }, now)).toEqual(new Date(2027, 0, 1));
    expect(countdownTarget({ ...newYear, target: "2026-12-31T18:00" }, now)).toEqual(new Date(2026, 11, 31, 18));
  });
});

const draw = (settings, now) => {
  const root = document.createElement("div");
  countdown.render(root, {
    settings: { title: "Holiday", emoji: "🌴", style: "full", ...settings },
    now,
    locale: "en-GB",
  });
  return root;
};

describe("the countdown", () => {
  it("shows the time left", () => {
    const root = draw({ target: "2026-12-24T17:00" }, new Date(2026, 11, 11, 14, 0, 0));
    const values = [...root.querySelectorAll(".countdown__value")].map((value) => value.textContent);
    expect(values).toEqual(["13", "03", "00", "00"]);
    expect(root.textContent).toContain("until Holiday");
  });

  it("counts sleeps", () => {
    const root = draw({ target: "2026-12-24T17:00", style: "sleeps" }, new Date(2026, 11, 22, 20, 0));
    expect(root.querySelector(".countdown__value").textContent).toBe("2");
    expect(root.textContent).toContain("sleeps until Holiday");
  });

  it("celebrates on the day", () => {
    const root = draw({ target: "2026-12-24T17:00" }, new Date(2026, 11, 24, 18, 0));
    expect(root.textContent).toContain("It's Holiday!");
  });

  it("says how long ago it was, after that", () => {
    const root = draw({ target: "2026-12-24T17:00" }, new Date(2026, 11, 30, 18, 0));
    expect(root.textContent).toContain("6 days ago");
  });

  it("asks for a date when it has none", () => {
    expect(() => draw({ target: "" }, new Date())).toThrow(NeedsSetup);
  });
});
