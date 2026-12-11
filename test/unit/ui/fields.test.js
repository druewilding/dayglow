import { describe, expect, it, vi } from "vitest";

import { settingsForm, timeZones } from "../../../src/ui/fields.js";
import geocodingFixture from "../../fixtures/open-meteo-geocoding.json";

const settle = () => new Promise((resolve) => setTimeout(resolve));

function type(element, value) {
  element.value = value;
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("settingsForm", () => {
  it("draws a control for each setting, and reads them back", () => {
    const form = settingsForm(
      [
        { key: "title", label: "Name", type: "text", help: "What to call it" },
        { key: "count", label: "How many", type: "number", min: 1, max: 5 },
        { key: "on", label: "On", type: "toggle" },
        { key: "when", label: "When", type: "date" },
        { key: "at", label: "At", type: "datetime" },
        { key: "style", label: "Style", type: "select", options: [{ value: "a", label: "A" }, "b"] },
      ],
      { title: "Hello", count: 3, on: true, when: "2026-12-11", at: "2026-12-31T23:59", style: "b" }
    );
    document.body.append(form.element);
    expect(form.element.textContent).toContain("What to call it");
    expect(form.read()).toEqual({
      title: "Hello",
      count: 3,
      on: true,
      when: "2026-12-11",
      at: "2026-12-31T23:59",
      style: "b",
    });

    type(form.element.querySelector("input[name=title]"), "  Changed  ");
    type(form.element.querySelector("input[name=count]"), "");
    form.element.querySelector("input[type=checkbox]").checked = false;
    form.element.querySelector("select").value = "a";
    expect(form.read()).toMatchObject({ title: "Changed", count: null, on: false, style: "a" });
    form.element.remove();
  });

  it("labels each control", () => {
    const form = settingsForm([{ key: "title", label: "Name", type: "text" }], {});
    document.body.append(form.element);
    const input = form.element.querySelector("input");
    expect(form.element.querySelector(`label[for="${input.id}"]`).textContent).toBe("Name");
    form.element.remove();
  });

  it("keeps settings it doesn't show", () => {
    const form = settingsForm([{ key: "a", label: "A", type: "text" }], { a: "1", hidden: "kept" });
    expect(form.read()).toEqual({ a: "1", hidden: "kept" });
  });

  it("shows settings only when they matter", () => {
    const form = settingsForm(
      [
        { key: "show", label: "Show", type: "select", options: ["mine", "repos"] },
        { key: "repos", label: "Repositories", type: "text", showIf: (values) => values.show === "repos" },
      ],
      { show: "mine" }
    );
    const repos = form.element.querySelector('[data-key="repos"]');
    expect(repos.hidden).toBe(true);
    const select = form.element.querySelector("select");
    select.value = "repos";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    expect(repos.hidden).toBe(false);
  });

  it("hides secrets until asked", () => {
    const form = settingsForm([{ key: "token", label: "Token", type: "secret" }], { token: "shh" });
    const input = form.element.querySelector("input");
    expect(input.type).toBe("password");
    form.element.querySelector(".dg-reveal").click();
    expect(input.type).toBe("text");
    expect(form.read().token).toBe("shh");
  });

  it("offers every time zone, and here", () => {
    const form = settingsForm([{ key: "zone", label: "Zone", type: "timezone" }], { zone: "Asia/Tokyo" });
    const options = [...form.element.querySelectorAll("option")].map((option) => option.value);
    expect(options[0]).toBe("");
    expect(options).toContain("Asia/Tokyo");
    expect(form.read().zone).toBe("Asia/Tokyo");
    expect(timeZones().length).toBeGreaterThan(5);
  });

  it("ticks several from a list", () => {
    const form = settingsForm([{ key: "units", label: "Units", type: "multiselect", options: ["years", "days"] }], {
      units: ["days"],
    });
    const [years, days] = form.element.querySelectorAll("input[type=checkbox]");
    expect(days.checked).toBe(true);
    years.click();
    days.click();
    expect(form.read().units).toEqual(["years"]);
  });

  it("loads a list's options when they come from somewhere else", async () => {
    const options = vi.fn().mockResolvedValue([{ value: "work", label: "Work" }]);
    const context = { google: {} };
    const form = settingsForm(
      [{ key: "calendars", label: "Calendars", type: "multiselect", options }],
      { calendars: [] },
      context
    );
    expect(form.element.textContent).toContain("Loading");
    await settle();
    expect(options).toHaveBeenCalledWith(context);
    expect(form.element.textContent).toContain("Work");
  });

  it("says why a list's options couldn't load", async () => {
    const options = vi.fn().mockRejectedValue(new Error("Connect Google first"));
    const form = settingsForm([{ key: "calendars", label: "Calendars", type: "multiselect", options }], {});
    await settle();
    expect(form.element.textContent).toContain("Connect Google first");
  });

  describe("places", () => {
    it("finds places by name", async () => {
      const fetchJson = vi.fn().mockResolvedValue(geocodingFixture);
      const form = settingsForm(
        [{ key: "location", label: "Place", type: "location" }],
        { location: null },
        { fetchJson }
      );
      expect(form.element.textContent).toContain("No place chosen yet");
      form.element.querySelector("input[type=search]").value = "Copenhagen";
      [...form.element.querySelectorAll("button")].find((b) => b.textContent === "Search").click();
      await settle();
      expect(fetchJson.mock.calls[0][0]).toContain("name=Copenhagen");
      const choices = form.element.querySelectorAll(".dg-places button");
      expect(choices).toHaveLength(2);
      choices[0].click();
      expect(form.read().location).toMatchObject({
        name: "Copenhagen",
        detail: "Capital Region, Denmark",
        latitude: 55.67594,
      });
      expect(form.element.textContent).toContain("📍 Copenhagen, Capital Region, Denmark");
    });

    it("can follow wherever this computer is", () => {
      const form = settingsForm([{ key: "location", label: "Place", type: "location" }], {}, {});
      [...form.element.querySelectorAll("button")].find((b) => b.textContent.includes("Use my location")).click();
      expect(form.read().location).toEqual({ current: true, name: "Where I am" });
    });

    it("says when nowhere matches", async () => {
      const fetchJson = vi.fn().mockResolvedValue({});
      const form = settingsForm([{ key: "location", label: "Place", type: "location" }], {}, { fetchJson });
      const search = form.element.querySelector("input[type=search]");
      search.value = "Xyzzy";
      search.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
      await settle();
      expect(form.element.textContent).toContain("Nowhere by that name");
    });
  });
});
