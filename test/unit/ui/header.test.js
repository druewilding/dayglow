import { describe, expect, it, vi } from "vitest";

import { createHeader, greeting, isoWeek } from "../../../src/ui/header.js";

describe("greeting", () => {
  it.each([
    [3, "Good night"],
    [8, "Good morning"],
    [13, "Good afternoon"],
    [20, "Good evening"],
  ])("at %i o'clock says %s", (hour, words) => {
    expect(greeting(new Date(2026, 11, 11, hour))).toBe(words);
  });

  it("can say your name", () => {
    expect(greeting(new Date(2026, 11, 11, 9), "Drue")).toBe("Good morning, Drue");
  });
});

describe("isoWeek", () => {
  it.each([
    [new Date(2026, 11, 11), 50],
    [new Date(2026, 0, 1), 1],
    [new Date(2027, 0, 1), 53],
    [new Date(2024, 11, 30), 1],
  ])("%s is in week %i", (date, week) => {
    expect(isoWeek(date)).toBe(week);
  });
});

describe("the header", () => {
  it("greets, dates, and shows the day's color", () => {
    const header = createHeader({ onEdit() {}, onAdd() {}, onTidy() {}, onSettings() {} });
    header.update({ now: new Date(2026, 11, 11, 14), name: "Drue", locale: "en-GB", color: "#bce166" });
    expect(header.element.querySelector(".dg-hello").textContent).toBe("Good afternoon, Drue");
    expect(header.element.querySelector(".dg-today").textContent).toBe("Friday 11 December · week 50");
    expect(header.element.querySelector(".dg-swatch__hex").textContent).toBe("#bce166");
  });

  it("says which day's colors are showing, when it isn't today", () => {
    const header = createHeader({ onEdit() {}, onAdd() {}, onTidy() {}, onSettings() {} });
    const day = () => header.element.querySelector(".dg-swatch__day");
    header.update({ now: new Date(2026, 11, 11, 14), locale: "en-GB", color: "#bce166" });
    expect(day().hidden).toBe(true);
    header.update({
      now: new Date(2026, 11, 11, 14),
      locale: "en-GB",
      color: "#55dcce",
      colorDay: new Date(2026, 11, 3),
    });
    expect(day().hidden).toBe(false);
    expect(day().textContent).toBe("3 Dec 2026");
  });

  it("opens the color calendar from the color", () => {
    const onPickDay = vi.fn();
    const header = createHeader({ onEdit() {}, onAdd() {}, onTidy() {}, onSettings() {}, onPickDay, popovers: true });
    header.update({ now: new Date(2026, 11, 11, 14), locale: "en-GB", color: "#bce166" });
    expect(header.element.querySelector(".dg-swatch").popoverTargetElement).toBe(
      header.element.querySelector(".dg-days")
    );
    [...header.element.querySelectorAll(".dg-days__day")].find((day) => day.textContent === "3").click();
    expect(onPickDay).toHaveBeenCalledWith(new Date(2026, 11, 3));
  });

  it("copies the color instead, where the browser can't show the calendar", async () => {
    const writeText = vi.fn().mockResolvedValue();
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    const header = createHeader({ onEdit() {}, onAdd() {}, onTidy() {}, onSettings() {}, popovers: false });
    header.update({ now: new Date(2026, 11, 11, 14), locale: "en-GB", color: "#bce166" });
    expect(header.element.querySelector(".dg-days")).toBeNull();
    expect(header.isPickerOpen()).toBe(false);
    header.element.querySelector(".dg-swatch").click();
    expect(writeText).toHaveBeenCalledWith("#bce166");
    expect(header.element.querySelector(".dg-swatch").title).toBe("Today's colors: click to copy");
    vi.unstubAllGlobals();
  });

  it("has buttons for editing, adding, tidying and settings", () => {
    const handlers = { onEdit: vi.fn(), onAdd: vi.fn(), onTidy: vi.fn(), onSettings: vi.fn() };
    const header = createHeader(handlers);
    for (const action of ["edit", "add", "tidy", "settings"])
      header.element.querySelector(`[data-action="${action}"]`).click();
    Object.values(handlers).forEach((handler) => expect(handler).toHaveBeenCalledTimes(1));
    header.setEditing(true);
    expect(header.element.querySelector('[data-action="edit"]').textContent).toBe("Done");
  });
});
