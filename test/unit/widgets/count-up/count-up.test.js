import { describe, expect, it } from "vitest";

import { NeedsSetup } from "../../../../src/core/widget.js";
import countUp, { elapsed } from "../../../../src/widgets/count-up/index.js";

describe("elapsed", () => {
  it("counts whole years on the anniversary", () => {
    const { years } = elapsed(new Date(1990, 5, 15), new Date(2026, 5, 15));
    expect(years).toBe(36);
  });

  it("counts part years before the anniversary", () => {
    const { years } = elapsed(new Date(1990, 5, 15), new Date(2026, 5, 14));
    expect(years).toBeCloseTo(36 - 1 / 365.25, 6);
  });

  it("counts days, weeks and months like howoldami", () => {
    const { days, weeks, months } = elapsed(new Date(2026, 0, 1), new Date(2026, 0, 15, 12));
    expect(days).toBe(14.5);
    expect(weeks).toBeCloseTo(14.5 / 7, 10);
    expect(months).toBeCloseTo(14.5 / 30.44, 10);
  });
});

const draw = (root, settings, now) =>
  countUp.render(root, {
    settings: { title: "Me", start: "2000-01-01", units: ["years", "days"], flip: true, ...settings },
    now,
  });

describe("the count up", () => {
  it("shows each unit with as many decimals as howoldami", () => {
    const root = document.createElement("div");
    draw(root, {}, new Date(2026, 0, 1));
    const values = [...root.querySelectorAll(".count-up__value")].map((value) => value.textContent);
    expect(values).toEqual(["26.0000000", "9497.000"]);
    expect([...root.querySelectorAll(".count-up__unit")].map((unit) => unit.textContent)).toEqual(["years", "days"]);
  });

  it("flips only the digits that changed", () => {
    const root = document.createElement("div");
    draw(root, { units: ["days"] }, new Date(2026, 0, 1));
    const before = [...root.querySelectorAll(".count-up__char")];
    draw(root, { units: ["days"] }, new Date(2026, 0, 1, 0, 1, 30));
    const after = [...root.querySelectorAll(".count-up__char")];
    expect(after.map((char) => char.textContent).join("")).toBe("9497.001");
    const flipped = after.filter((char) => char.classList.contains("count-up__flip"));
    expect(flipped.map((char) => char.textContent)).toEqual(["1"]);
    expect(after[0]).toBe(before[0]);
  });

  it("doesn't flip if you'd rather it didn't", () => {
    const root = document.createElement("div");
    draw(root, { units: ["days"], flip: false }, new Date(2026, 0, 1));
    draw(root, { units: ["days"], flip: false }, new Date(2026, 0, 1, 0, 1, 30));
    expect(root.querySelector(".count-up__flip")).toBeNull();
  });

  it("asks for a date when it has none", () => {
    expect(() => draw(document.createElement("div"), { start: "" }, new Date())).toThrow(NeedsSetup);
  });
});
