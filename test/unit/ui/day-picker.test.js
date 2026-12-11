import { getDailyColor } from "daily-color";
import { describe, expect, it, vi } from "vitest";

import { createDayPicker } from "../../../src/ui/day-picker.js";

const today = new Date(2026, 11, 11, 14);

function setup({ selected = today, random } = {}) {
  const onPick = vi.fn();
  const onCopy = vi.fn();
  const picker = createDayPicker({ onPick, onCopy, random });
  picker.update({ selected, today });
  const $ = (selector) => picker.element.querySelector(selector);
  const $$ = (selector) => [...picker.element.querySelectorAll(selector)];
  const day = (n) => $$(".dg-days__day").find((button) => button.textContent === String(n));
  const buttonCalled = (text) => $$("button").find((button) => button.textContent.includes(text));
  return { picker, onPick, onCopy, $, $$, day, buttonCalled };
}

describe("the color calendar", () => {
  it("shows the month, every day in its own color, starting on the right weekday", () => {
    const { $, $$, day } = setup();
    expect($(".dg-days__title").textContent).toBe("December 2026");
    expect($$(".dg-days__day")).toHaveLength(31);
    expect(day(3).style.getPropertyValue("--day")).toBe(getDailyColor(new Date(2026, 11, 3)));
    expect(day(1).parentElement.style.gridColumnStart).toBe("2");
  });

  it("marks today, and the day that's showing", () => {
    const { day } = setup({ selected: new Date(2026, 11, 3) });
    expect(day(11).classList.contains("is-today")).toBe(true);
    expect(day(3).classList.contains("is-selected")).toBe(true);
    expect(day(3).getAttribute("aria-pressed")).toBe("true");
    expect(day(11).classList.contains("is-selected")).toBe(false);
  });

  it("picks a day", () => {
    const { day, onPick } = setup();
    day(3).click();
    expect(onPick).toHaveBeenCalledWith(new Date(2026, 11, 3));
    expect(day(3).classList.contains("is-selected")).toBe(true);
  });

  it("goes back to following today when today is picked", () => {
    const { day, onPick, buttonCalled } = setup({ selected: new Date(2026, 11, 3) });
    day(11).click();
    expect(onPick).toHaveBeenLastCalledWith(null);
    buttonCalled("Today").click();
    expect(onPick).toHaveBeenLastCalledWith(null);
  });

  it("only offers Today when another day is showing", () => {
    const { buttonCalled, onPick } = setup();
    expect(buttonCalled("Today").getAttribute("aria-disabled")).toBe("true");
    buttonCalled("Today").click();
    expect(onPick).not.toHaveBeenCalled();
    expect(
      setup({ selected: new Date(2026, 11, 3) })
        .buttonCalled("Today")
        .getAttribute("aria-disabled")
    ).toBe("false");
  });

  it("keeps the same day buttons, and so the focus, when a day is picked or it's updated", () => {
    const { picker, day } = setup();
    document.body.append(picker.element);
    const three = day(3);
    three.focus();
    three.click();
    picker.update({ selected: new Date(2026, 11, 3), today });
    picker.update({ selected: new Date(2026, 11, 3), today: new Date(2026, 11, 11, 14, 0, 30) });
    expect(day(3)).toBe(three);
    expect(document.activeElement).toBe(three);
    expect(three.classList.contains("is-selected")).toBe(true);
    picker.element.remove();
  });

  it("says it's closed where the browser doesn't know about popovers", () => {
    const { picker } = setup();
    picker.element.matches = () => {
      throw new SyntaxError("':popover-open' is not a valid selector");
    };
    expect(picker.isOpen()).toBe(false);
    expect(() => picker.update({ selected: new Date(2026, 11, 3), today })).not.toThrow();
  });

  it("steps through the months", () => {
    const { $, buttonCalled, $$ } = setup();
    $$("button")
      .find((button) => button.getAttribute("aria-label") === "Next month")
      .click();
    expect($(".dg-days__title").textContent).toBe("January 2027");
    $$("button")
      .find((button) => button.getAttribute("aria-label") === "Previous month")
      .click();
    $$("button")
      .find((button) => button.getAttribute("aria-label") === "Previous month")
      .click();
    expect($(".dg-days__title").textContent).toBe("November 2026");
    expect(buttonCalled("Surprise")).toBeTruthy();
  });

  it("surprises you with any day this century, and shows its month", () => {
    const { $, onPick, buttonCalled } = setup({ random: () => 0 });
    buttonCalled("Surprise me").click();
    expect(onPick).toHaveBeenCalledWith(new Date(2000, 0, 1));
    expect($(".dg-days__title").textContent).toBe("January 2000");
  });

  it("copies the color that's showing", () => {
    const { onCopy, buttonCalled } = setup({ selected: new Date(2026, 11, 3) });
    const hex = getDailyColor(new Date(2026, 11, 3));
    buttonCalled("Copy").click();
    expect(onCopy).toHaveBeenCalledWith(hex);
    expect(buttonCalled("Copy").textContent).toBe(`Copy ${hex}`);
  });
});
