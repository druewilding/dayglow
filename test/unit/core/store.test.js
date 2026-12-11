import { describe, expect, it, vi } from "vitest";

import { createRegistry } from "../../../src/core/registry.js";
import {
  CONFIG_VERSION,
  createStore,
  exportConfig,
  exportFileName,
  importConfig,
  loadConfig,
  normalizeConfig,
  saveConfig,
  starterConfig,
  STORAGE_KEY,
  withoutSecrets,
} from "../../../src/core/store.js";
import { defineWidget } from "../../../src/core/widget.js";

class MemoryStorage {
  #items = new Map();
  getItem(key) {
    return this.#items.has(key) ? this.#items.get(key) : null;
  }
  setItem(key, value) {
    this.#items.set(key, String(value));
  }
  removeItem(key) {
    this.#items.delete(key);
  }
}

const registry = createRegistry([
  defineWidget({
    type: "secretive",
    name: "Secretive",
    render() {},
    settings: [
      { key: "label", label: "Label", type: "text" },
      { key: "apiKey", label: "API key", type: "secret" },
    ],
  }),
]);

const config = () =>
  normalizeConfig({
    widgets: [{ id: "w1", type: "secretive", x: 0, y: 0, w: 4, h: 3, settings: { label: "Hi", apiKey: "shh" } }],
    connections: { github: { token: "ghp_secret" }, google: { clientId: "client.apps.googleusercontent.com" } },
    appearance: { mode: "dark", motion: false, name: "Drue" },
  });

describe("normalizeConfig", () => {
  it("fills in everything that's missing", () => {
    expect(normalizeConfig({})).toEqual({
      version: CONFIG_VERSION,
      widgets: [],
      connections: { github: { token: "" }, google: { clientId: "" } },
      appearance: { mode: "auto", motion: true, name: "", colorDay: "", colorDayPickedOn: "" },
    });
  });

  it("drops widgets that make no sense, and repairs ones that nearly do", () => {
    const { widgets } = normalizeConfig({
      widgets: [null, { type: "" }, "clock", { type: "clock", x: "left", y: 2.4, w: -3, settings: [] }],
    });
    expect(widgets).toHaveLength(1);
    expect(widgets[0]).toMatchObject({ type: "clock", x: 0, y: 2, w: 1, h: 3, settings: {} });
    expect(widgets[0].id).toMatch(/\w+/);
  });

  it("gives duplicate ids new ones", () => {
    const { widgets } = normalizeConfig({
      widgets: [
        { id: "same", type: "a" },
        { id: "same", type: "b" },
      ],
    });
    expect(widgets[0].id).toBe("same");
    expect(widgets[1].id).not.toBe("same");
  });

  it("keeps widgets this version doesn't know, so a newer setup isn't lost", () => {
    expect(normalizeConfig({ widgets: [{ type: "from-the-future" }] }).widgets[0].type).toBe("from-the-future");
  });

  it("only accepts known appearance modes", () => {
    expect(normalizeConfig({ appearance: { mode: "neon" } }).appearance.mode).toBe("auto");
  });

  it("keeps another day's colors only as a proper date", () => {
    expect(normalizeConfig({ appearance: { colorDay: "2041-06-03" } }).appearance.colorDay).toBe("2041-06-03");
    expect(normalizeConfig({ appearance: { colorDay: "next Tuesday" } }).appearance.colorDay).toBe("");
    expect(normalizeConfig({ appearance: { colorDay: "2026-99-99" } }).appearance.colorDay).toBe("");
    expect(normalizeConfig({ appearance: { colorDayPickedOn: "2026-02-31" } }).appearance.colorDayPickedOn).toBe("");
  });

  it("refuses things that aren't configs", () => {
    expect(() => normalizeConfig(null)).toThrow(/isn't a dayglow setup/);
    expect(() => normalizeConfig([])).toThrow();
  });

  it("refuses a setup from a newer dayglow", () => {
    expect(() => normalizeConfig({ version: CONFIG_VERSION + 1 })).toThrow(/newer version/);
  });
});

describe("loading and saving", () => {
  it("starts with the starter dashboard", () => {
    const loaded = loadConfig(new MemoryStorage());
    expect(loaded.widgets.map((w) => w.type)).toEqual(starterConfig().widgets.map((w) => w.type));
  });

  it("reads back what it saved", () => {
    const storage = new MemoryStorage();
    saveConfig(storage, config());
    expect(loadConfig(storage)).toEqual(config());
  });

  it("starts afresh rather than break, if what's saved is broken", () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, "{not json");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(loadConfig(storage).widgets.length).toBeGreaterThan(0);
    warn.mockRestore();
  });
});

describe("the starter dashboard", () => {
  it("has no widgets on top of each other", () => {
    const { widgets } = starterConfig();
    for (const a of widgets) {
      for (const b of widgets) {
        if (a === b) continue;
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap, `${a.type} and ${b.type}`).toBe(false);
      }
    }
  });
});

describe("export and import", () => {
  it("leaves tokens and secret settings out, unless asked", () => {
    const exported = exportConfig(config(), registry, { now: new Date("2026-12-11T12:00:00Z") });
    expect(exported).toMatchObject({ app: "dayglow", exportedAt: "2026-12-11T12:00:00.000Z", includesSecrets: false });
    expect(exported.config.connections.github.token).toBe("");
    expect(exported.config.connections.google.clientId).toBe("");
    expect(exported.config.widgets[0].settings).toEqual({ label: "Hi" });
    expect(JSON.stringify(exported)).not.toMatch(/shh|ghp_secret|googleusercontent/);
  });

  it("includes secrets when asked", () => {
    const exported = exportConfig(config(), registry, { includeSecrets: true });
    expect(exported.config).toEqual({ ...config(), appearance: { mode: "dark", motion: false, name: "Drue" } });
  });

  it("leaves out the day picked in the color calendar, which is this computer's", () => {
    const picked = {
      ...config(),
      appearance: { ...config().appearance, colorDay: "2026-12-03", colorDayPickedOn: "2026-12-11" },
    };
    for (const includeSecrets of [false, true]) {
      expect(exportConfig(picked, registry, { includeSecrets }).config.appearance).not.toHaveProperty("colorDay");
    }
  });

  it("keeps this computer's picked day when importing", () => {
    const from = {
      ...config(),
      appearance: { ...config().appearance, colorDay: "2026-12-03", colorDayPickedOn: "2026-12-11" },
    };
    const file = { app: "dayglow", config: from };
    const here = normalizeConfig({ appearance: { colorDay: "2041-06-03", colorDayPickedOn: "2026-12-11" } });
    expect(importConfig(file, here).appearance).toMatchObject({
      colorDay: "2041-06-03",
      colorDayPickedOn: "2026-12-11",
    });
    expect(importConfig(file, normalizeConfig({})).appearance).toMatchObject({ colorDay: "", colorDayPickedOn: "" });
  });

  it("doesn't change the config it exports", () => {
    const original = config();
    withoutSecrets(original, registry);
    expect(original.connections.github.token).toBe("ghp_secret");
    expect(original.connections.google.clientId).toBe("client.apps.googleusercontent.com");
  });

  it("imports what it exported", () => {
    const text = JSON.stringify(exportConfig(config(), registry, { includeSecrets: true }));
    expect(importConfig(text, normalizeConfig({}))).toEqual(config());
  });

  it("keeps this computer's token and client ID when the file doesn't have them", () => {
    const text = JSON.stringify(exportConfig(config(), registry));
    const here = normalizeConfig({ connections: { github: { token: "mine" }, google: { clientId: "my-client" } } });
    const imported = importConfig(text, here);
    expect(imported.connections.github.token).toBe("mine");
    expect(imported.connections.google.clientId).toBe("my-client");
  });

  it("says what's wrong with files that aren't exports", () => {
    const here = normalizeConfig({});
    expect(() => importConfig("hello", here)).toThrow(/isn't JSON/);
    expect(() => importConfig("{}", here)).toThrow(/isn't a dayglow export/);
    expect(() => importConfig({ app: "other", config: {} }, here)).toThrow(/isn't a dayglow export/);
  });

  it("names the file after the day", () => {
    expect(exportFileName(new Date(2026, 0, 5))).toBe("dayglow-2026-01-05.json");
  });
});

describe("createStore", () => {
  it("saves every change, and tells whoever's listening", () => {
    const storage = new MemoryStorage();
    const store = createStore(storage, { window: null });
    const heard = vi.fn();
    store.subscribe(heard);
    store.update((draft) => {
      draft.appearance.name = "Drue";
    }, "appearance");
    expect(heard).toHaveBeenCalledWith(
      expect.objectContaining({ appearance: expect.objectContaining({ name: "Drue" }) }),
      "appearance"
    );
    expect(loadConfig(storage).appearance.name).toBe("Drue");
  });

  it("never lets a change touch the config it handed out", () => {
    const store = createStore(new MemoryStorage(), { window: null });
    const before = store.get();
    store.update((draft) => {
      draft.widgets = [];
    });
    expect(before.widgets.length).toBeGreaterThan(0);
  });

  it("picks up changes made in another tab", () => {
    const storage = new MemoryStorage();
    const win = new EventTarget();
    const store = createStore(storage, { window: win });
    const heard = vi.fn();
    store.subscribe(heard);
    saveConfig(storage, config());
    win.dispatchEvent(Object.assign(new Event("storage"), { key: STORAGE_KEY, storageArea: storage }));
    expect(store.get()).toEqual(config());
    expect(heard).toHaveBeenCalledWith(config(), "elsewhere");
  });

  it("stops listening when asked", () => {
    const store = createStore(new MemoryStorage(), { window: null });
    const heard = vi.fn();
    const stop = store.subscribe(heard);
    stop();
    store.update(() => {});
    expect(heard).not.toHaveBeenCalled();
  });
});
