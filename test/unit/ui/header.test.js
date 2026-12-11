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
