import { describe, expect, it } from "vitest";

import { createRegistry } from "../../../src/core/registry.js";
import {
  defaultSettings,
  defineWidget,
  NeedsConnection,
  NeedsSetup,
  secretKeys,
  withDefaults,
} from "../../../src/core/widget.js";

const minimal = { type: "thing", name: "Thing", render() {} };

describe("defineWidget", () => {
  it("fills in sensible defaults", () => {
    const widget = defineWidget(minimal);
    expect(widget).toMatchObject({
      icon: "✨",
      description: "",
      settings: [],
      needs: [],
      tickEvery: 0,
      refreshEvery: 15 * 60 * 1000,
      size: { w: 4, h: 3, minW: 2, minH: 2 },
    });
    expect(widget.title({})).toBe("Thing");
    expect(widget.title({ title: "Mine" })).toBe("Mine");
    expect(Object.isFrozen(widget)).toBe(true);
  });

  it.each([
    [{ ...minimal, type: "Not Kebab" }, /kebab-case/],
    [{ ...minimal, name: "" }, /needs a name/],
    [{ ...minimal, render: undefined }, /render/],
    [{ ...minimal, load: "soon" }, /load must be a function/],
    [{ ...minimal, settings: [{ key: "a", label: "A", type: "colour" }] }, /unknown type "colour"/],
    [{ ...minimal, settings: [{ key: "a", type: "text" }] }, /needs a label/],
    [{ ...minimal, settings: [{ label: "A", type: "text" }] }, /needs a key/],
    [{ ...minimal, settings: [{ key: "a", label: "A", type: "select" }] }, /needs options/],
    [{ ...minimal, settings: [{ key: "a", label: "A", type: "multiselect" }] }, /needs options/],
    [{ ...minimal, settings: [{ key: "a", label: "A", type: "text", showIf: true }] }, /showIf/],
    [
      {
        ...minimal,
        settings: [
          { key: "a", label: "A", type: "text" },
          { key: "a", label: "B", type: "text" },
        ],
      },
      /two settings called "a"/,
    ],
    [{ ...minimal, needs: ["myspace"] }, /unknown connection/],
    [{ ...minimal, size: { w: 1, minW: 2 } }, /smaller than its minimum/],
  ])("explains what's wrong with a bad definition (%#)", (definition, message) => {
    expect(() => defineWidget(definition)).toThrow(message);
  });
});

describe("settings", () => {
  const widget = defineWidget({
    ...minimal,
    settings: [
      { key: "title", label: "Title", type: "text", default: "Hello" },
      { key: "on", label: "On", type: "toggle" },
      { key: "list", label: "List", type: "multiselect", options: ["a", "b"], default: ["a"] },
      { key: "count", label: "Count", type: "number" },
      { key: "when", label: "When", type: "date", default: () => "2026-12-11" },
      { key: "token", label: "Token", type: "secret" },
    ],
  });

  it("has a default for every setting, worked out when asked", () => {
    expect(defaultSettings(widget)).toEqual({
      title: "Hello",
      on: false,
      list: ["a"],
      count: null,
      when: "2026-12-11",
      token: "",
    });
  });

  it("gives each card its own copy of the defaults", () => {
    const one = defaultSettings(widget);
    one.list.push("b");
    expect(defaultSettings(widget).list).toEqual(["a"]);
  });

  it("fills in missing settings, and keeps the rest", () => {
    expect(withDefaults(widget, { title: "Mine", on: true })).toMatchObject({ title: "Mine", on: true, list: ["a"] });
  });

  it("knows which settings are secrets", () => {
    expect(secretKeys(widget)).toEqual(["token"]);
  });
});

describe("errors", () => {
  it("say what the card needs", () => {
    expect(new NeedsSetup("Pick a city")).toMatchObject({ name: "NeedsSetup", message: "Pick a city" });
    expect(new NeedsConnection("github", "Add a token")).toMatchObject({ service: "github", message: "Add a token" });
  });
});

describe("createRegistry", () => {
  it("finds widgets by type, and lists them by name", () => {
    const registry = createRegistry([
      defineWidget({ ...minimal, type: "zebra", name: "Zebra" }),
      defineWidget({ ...minimal, type: "aardvark", name: "Aardvark" }),
    ]);
    expect(registry.get("zebra").name).toBe("Zebra");
    expect(registry.has("lion")).toBe(false);
    expect(registry.list().map((widget) => widget.name)).toEqual(["Aardvark", "Zebra"]);
  });

  it("refuses two widgets with the same type", () => {
    expect(() => createRegistry([defineWidget(minimal), defineWidget(minimal)])).toThrow(/Two widgets/);
  });
});
