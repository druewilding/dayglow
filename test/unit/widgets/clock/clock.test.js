import { describe, expect, it } from "vitest";

import clock, { clockParts, handAngles } from "../../../../src/widgets/clock/index.js";

const noon = new Date("2026-12-11T12:34:56Z");

describe("clockParts", () => {
  it("tells the time in any time zone", () => {
    const tokyo = clockParts(noon, { timezone: "Asia/Tokyo", hour12: "24h", locale: "en-GB" });
    expect(tokyo).toMatchObject({ hours: "21", minutes: "34", seconds: "56", hour24: 21, minute: 34, second: 56 });
    expect(tokyo.date).toBe("Friday 11 December");
  });

  it("does 12 hours with AM and PM", () => {
    const parts = clockParts(noon, { timezone: "America/New_York", hour12: "12h", locale: "en-US" });
    expect(parts).toMatchObject({ hours: "7", minutes: "34", period: "AM" });
  });
});

describe("handAngles", () => {
  it("points the hands", () => {
    expect(handAngles({ hour24: 15, minute: 0, second: 0 })).toEqual({ hour: 90, minute: 0, second: 0 });
    expect(handAngles({ hour24: 6, minute: 30, second: 30 })).toEqual({ hour: 195, minute: 183, second: 180 });
  });
});

const draw = (root, settings, now = noon) =>
  clock.render(root, {
    settings: { title: "", timezone: "UTC", style: "digital", hour12: "24h", seconds: true, ...settings },
    now,
    locale: "en-GB",
  });

describe("the clock", () => {
  it("shows the time and date", () => {
    const root = document.createElement("div");
    draw(root);
    expect(root.querySelector(".clock__hm").textContent).toBe("12:34");
    expect(root.querySelector(".clock__sec").textContent).toBe(":56");
    expect(root.querySelector(".clock__date").textContent).toBe("Friday 11 December");
  });

  it("updates in place every second, rather than drawing itself again", () => {
    const root = document.createElement("div");
    draw(root);
    const time = root.querySelector(".clock__hm");
    draw(root, {}, new Date("2026-12-11T12:35:00Z"));
    expect(root.querySelector(".clock__hm")).toBe(time);
    expect(time.textContent).toBe("12:35");
  });

  it("can leave out the seconds", () => {
    const root = document.createElement("div");
    draw(root, { seconds: false });
    expect(root.querySelector(".clock__sec").textContent).toBe("");
  });

  it("has hands, if you like", () => {
    const root = document.createElement("div");
    draw(root, { style: "analog" });
    expect(root.querySelector(".clock__hand--minute").getAttribute("transform")).toBe("rotate(209.6 50 50)");
    expect(root.querySelector("svg").getAttribute("aria-label")).toBe("12:34");
  });

  it("is named after its place", () => {
    expect(clock.title({ timezone: "America/Los_Angeles" })).toBe("Los Angeles");
    expect(clock.title({ title: "Home", timezone: "Europe/Copenhagen" })).toBe("Home");
    expect(clock.title({ timezone: "" })).toBe("Clock");
  });
});
