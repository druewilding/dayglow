// What a widget is. Every widget lives in its own folder in src/widgets and
// exports one defineWidget({ … }) as its default. See README.md, "Making a
// widget", for a walk-through.

/** The kinds of setting a widget can ask for. Each draws its own control. */
export const FIELD_TYPES = [
  "text",
  "number",
  "select",
  "toggle",
  "date",
  "datetime",
  "timezone",
  "location",
  "multiselect",
  "secret",
];

/** The services widgets can connect to. Set up once in Settings → Connections. */
export const SERVICES = ["github", "google"];

/**
 * Thrown by load() or render() when the widget can't show anything until one
 * of its own settings is filled in. The card offers to open its settings.
 */
export class NeedsSetup extends Error {
  constructor(message) {
    super(message);
    this.name = "NeedsSetup";
  }
}

/**
 * Thrown when the widget needs a connection to a service that isn't there
 * yet, or has run out (e.g. Google's sign-in, which lasts an hour). The card
 * offers to connect.
 */
export class NeedsConnection extends Error {
  constructor(service, message) {
    super(message);
    this.name = "NeedsConnection";
    this.service = service;
  }
}

const TYPE_PATTERN = /^[a-z][a-z0-9-]*$/;

function fail(type, problem) {
  throw new Error(`Widget "${type ?? "?"}": ${problem}`);
}

function checkField(type, field) {
  if (!field || typeof field.key !== "string" || !field.key) fail(type, "every setting needs a key");
  if (typeof field.label !== "string" || !field.label) fail(type, `setting "${field.key}" needs a label`);
  if (!FIELD_TYPES.includes(field.type)) {
    fail(type, `setting "${field.key}" has an unknown type "${field.type}" (use one of ${FIELD_TYPES.join(", ")})`);
  }
  if (field.type === "select" && !(Array.isArray(field.options) && field.options.length)) {
    fail(type, `setting "${field.key}" is a select, so it needs options`);
  }
  if (field.type === "multiselect" && !(Array.isArray(field.options) || typeof field.options === "function")) {
    fail(type, `setting "${field.key}" is a multiselect, so it needs options (a list, or a function that loads one)`);
  }
  if (field.showIf !== undefined && typeof field.showIf !== "function") {
    fail(type, `setting "${field.key}": showIf must be a function of the settings`);
  }
}

/**
 * Describes a widget. Only type, name, render and (for cards that fetch
 * anything) load are needed; the rest have sensible defaults.
 *
 * @param {object} definition
 * @param {string} definition.type - Short, unique, kebab-case: stored in configs, so never rename it
 * @param {string} definition.name - Shown in the "Add a widget" gallery
 * @param {string} [definition.description] - One line for the gallery
 * @param {string} [definition.icon] - An emoji for the gallery and the card's title
 * @param {{w?: number, h?: number, minW?: number, minH?: number, maxW?: number, maxH?: number}} [definition.size] - In grid cells (12 columns)
 * @param {Array<object>} [definition.settings] - What can be set, per card: { key, label, type, default, help, options, required, showIf }
 * @param {string[]} [definition.needs] - Connections it uses: "github", "google"
 * @param {number} [definition.refreshEvery] - How often load() runs, in ms (default 15 minutes)
 * @param {number} [definition.tickEvery] - How often render() runs between loads, in ms, for clocks and countdowns
 * @param {(settings: object) => string} [definition.title] - The card's title (default: the settings' title, or the name)
 * @param {(context: object) => Promise<any>} [definition.load] - Fetches what the card shows. Gets { settings, connections, fetchJson, google, signal }
 * @param {(root: HTMLElement, state: object) => void} definition.render - Draws the card. Gets { settings, data, now, size, palette, theme }
 * @param {(root: HTMLElement) => void} [definition.destroy] - Cleans up anything render() started
 */
export function defineWidget(definition) {
  const { type } = definition ?? {};
  if (typeof type !== "string" || !TYPE_PATTERN.test(type)) fail(type, "type must be kebab-case, like world-clock");
  if (typeof definition.name !== "string" || !definition.name) fail(type, "needs a name");
  if (typeof definition.render !== "function") fail(type, "needs a render(root, state) function");
  if (definition.load !== undefined && typeof definition.load !== "function") fail(type, "load must be a function");

  const settings = definition.settings ?? [];
  if (!Array.isArray(settings)) fail(type, "settings must be a list");
  settings.forEach((field) => checkField(type, field));
  const keys = settings.map((field) => field.key);
  const duplicate = keys.find((key, index) => keys.indexOf(key) !== index);
  if (duplicate) fail(type, `has two settings called "${duplicate}"`);

  const needs = definition.needs ?? [];
  needs.forEach((service) => SERVICES.includes(service) || fail(type, `needs an unknown connection "${service}"`));

  const size = { w: 4, h: 3, minW: 2, minH: 2, ...definition.size };
  if (size.w < size.minW || size.h < size.minH) fail(type, "its size is smaller than its minimum size");

  return Object.freeze({
    description: "",
    icon: "✨",
    refreshEvery: 15 * 60 * 1000,
    tickEvery: 0,
    title: (values) => values.title || definition.name,
    ...definition,
    settings,
    needs,
    size,
  });
}

/** Each setting's default, as a fresh object. Defaults can be functions, worked out when a card is added. */
export function defaultSettings(definition) {
  return Object.fromEntries(
    definition.settings.map((field) => [
      field.key,
      typeof field.default === "function" ? field.default() : structuredClone(field.default ?? emptyValue(field)),
    ])
  );
}

function emptyValue(field) {
  if (field.type === "toggle") return false;
  if (field.type === "multiselect") return [];
  if (field.type === "number" || field.type === "location") return null;
  return "";
}

/** The card's settings, with defaults for anything that's missing (e.g. a setting added since). */
export function withDefaults(definition, settings = {}) {
  const result = {};
  for (const field of definition.settings) {
    result[field.key] = field.key in settings ? settings[field.key] : defaultSettings({ settings: [field] })[field.key];
  }
  return result;
}

/** Settings that must stay on this computer: left out of exports unless asked. */
export function secretKeys(definition) {
  return definition.settings.filter((field) => field.type === "secret").map((field) => field.key);
}
