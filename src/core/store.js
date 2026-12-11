// The dashboard's whole setup: which widgets, where, with what settings, plus
// connections and appearance. It lives in this browser's localStorage and
// nowhere else. Export and import move it to another computer as a file.

import { parseDate } from "./format.js";
import { secretKeys } from "./widget.js";

export const STORAGE_KEY = "dayglow:config";
export const CONFIG_VERSION = 1;
const EXPORT_APP = "dayglow";

/** A short random id for a card. */
export function newId() {
  return Math.random().toString(36).slice(2, 10);
}

/** What a brand new dashboard starts with. */
export function starterConfig() {
  return normalizeConfig({
    version: CONFIG_VERSION,
    widgets: [
      { id: newId(), type: "clock", x: 0, y: 0, w: 4, h: 4, settings: {} },
      { id: newId(), type: "weather", x: 4, y: 0, w: 5, h: 4, settings: {} },
      { id: newId(), type: "palette", x: 9, y: 0, w: 3, h: 4, settings: {} },
      { id: newId(), type: "countdown", x: 0, y: 4, w: 4, h: 3, settings: {} },
      { id: newId(), type: "count-up", x: 4, y: 4, w: 5, h: 3, settings: {} },
    ],
  });
}

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const whole = (value, fallback, min = 0) => (Number.isFinite(value) ? Math.max(min, Math.round(value)) : fallback);

/**
 * Makes anything config-shaped into a config that's safe to use: fills in
 * what's missing and drops what doesn't make sense. Throws if it isn't a
 * dayglow config at all, or was made by a newer dayglow.
 */
export function normalizeConfig(raw) {
  if (!isObject(raw)) throw new Error("This isn't a dayglow setup.");
  const version = raw.version ?? CONFIG_VERSION;
  if (version > CONFIG_VERSION) throw new Error("This setup was made by a newer version of dayglow. Reload to update.");

  const seen = new Set();
  const widgets = (Array.isArray(raw.widgets) ? raw.widgets : [])
    .filter((item) => isObject(item) && typeof item.type === "string" && item.type)
    .map((item) => {
      let id = typeof item.id === "string" && item.id ? item.id : newId();
      while (seen.has(id)) id = newId();
      seen.add(id);
      return {
        id,
        type: item.type,
        x: whole(item.x, 0),
        y: whole(item.y, 0),
        w: whole(item.w, 4, 1),
        h: whole(item.h, 3, 1),
        settings: isObject(item.settings) ? item.settings : {},
      };
    });

  const connections = isObject(raw.connections) ? raw.connections : {};
  const appearance = isObject(raw.appearance) ? raw.appearance : {};
  const text = (value) => (typeof value === "string" ? value : "");
  const day = (value) => (typeof value === "string" && parseDate(value) ? value : "");

  return {
    version: CONFIG_VERSION,
    widgets,
    connections: {
      github: { token: text(connections.github?.token) },
      google: { clientId: text(connections.google?.clientId) },
    },
    appearance: {
      mode: ["auto", "dark", "light"].includes(appearance.mode) ? appearance.mode : "auto",
      motion: appearance.motion !== false,
      name: text(appearance.name),
      // Another day's colors, as "2041-06-03", or "" to follow today; and the day it was picked, as it lasts until midnight
      colorDay: day(appearance.colorDay),
      colorDayPickedOn: day(appearance.colorDayPickedOn),
    },
  };
}

/** The saved setup, or the starter one when there's none (or it's broken). */
export function loadConfig(storage) {
  try {
    const saved = storage.getItem(STORAGE_KEY);
    if (saved) return normalizeConfig(JSON.parse(saved));
  } catch (error) {
    console.warn("dayglow: couldn't read the saved setup, so starting afresh", error);
  }
  return starterConfig();
}

export function saveConfig(storage, config) {
  storage.setItem(STORAGE_KEY, JSON.stringify(config));
}

/** The config with every token and secret setting taken out. */
export function withoutSecrets(config, registry) {
  const copy = structuredClone(config);
  copy.connections.github.token = "";
  copy.connections.google.clientId = "";
  for (const item of copy.widgets) {
    const definition = registry.get(item.type);
    for (const key of definition ? secretKeys(definition) : []) delete item.settings[key];
  }
  return copy;
}

/** The config without the day picked in the color calendar: that's this computer's, for today. */
function withoutPickedDay(config) {
  const appearance = { ...config.appearance };
  delete appearance.colorDay;
  delete appearance.colorDayPickedOn;
  return { ...config, appearance };
}

/** A file's worth of setup, to import on another computer. */
export function exportConfig(config, registry, { includeSecrets = false, now = new Date() } = {}) {
  return {
    app: EXPORT_APP,
    exportedAt: now.toISOString(),
    includesSecrets: includeSecrets,
    config: withoutPickedDay(includeSecrets ? structuredClone(config) : withoutSecrets(config, registry)),
  };
}

/** The file name an export is saved as, e.g. dayglow-2026-12-11.json. */
export function exportFileName(now = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return `dayglow-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

/**
 * Reads an exported file (as text or parsed). Anything the file leaves out,
 * like the GitHub token and Google client ID in an export without secrets,
 * is kept from the current setup, so importing never logs you out. The day
 * picked in the color calendar is always this computer's own.
 */
export function importConfig(input, current) {
  let parsed = input;
  if (typeof input === "string") {
    try {
      parsed = JSON.parse(input);
    } catch {
      throw new Error("That file isn't a dayglow export (it isn't JSON).");
    }
  }
  if (!isObject(parsed) || parsed.app !== EXPORT_APP) throw new Error("That file isn't a dayglow export.");
  const config = normalizeConfig(parsed.config);
  if (!config.connections.github.token) config.connections.github.token = current.connections.github.token;
  if (!config.connections.google.clientId) config.connections.google.clientId = current.connections.google.clientId;
  config.appearance.colorDay = current.appearance.colorDay;
  config.appearance.colorDayPickedOn = current.appearance.colorDayPickedOn;
  return config;
}

/**
 * The setup, saved as it changes. Other tabs' changes come in through the
 * storage event, so two open dashboards stay alike.
 */
export function createStore(storage, { window: win = globalThis.window } = {}) {
  let config = loadConfig(storage);
  const listeners = new Set();
  const notify = (reason) => listeners.forEach((listener) => listener(config, reason));

  win?.addEventListener?.("storage", (event) => {
    if (event.key !== STORAGE_KEY || event.storageArea !== storage) return;
    config = loadConfig(storage);
    notify("elsewhere");
  });

  return {
    get: () => config,
    /** Changes the setup with a function that gets a copy and returns the new one (or changes the copy). */
    update(change, reason = "change") {
      const draft = structuredClone(config);
      config = normalizeConfig(change(draft) ?? draft);
      saveConfig(storage, config);
      notify(reason);
      return config;
    },
    replace(next, reason = "import") {
      config = normalizeConfig(next);
      saveConfig(storage, config);
      notify(reason);
      return config;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
