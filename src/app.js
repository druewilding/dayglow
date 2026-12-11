// Puts the dashboard together: the setup (store), the day's colors (theme),
// the header, the board of cards, and the dialogs. Everything it needs from
// outside comes in as options, so the tests can run it with stand-ins.

import { button, el, showToast } from "klods-js";

import { sameDay } from "./core/days.js";
import { parseDate } from "./core/format.js";
import { tidy } from "./core/grid.js";
import { fetchJson as defaultFetchJson } from "./core/http.js";
import { dayKey, repeat, watchDay } from "./core/scheduler.js";
import { createStore } from "./core/store.js";
import { buildTheme, faviconSvg, resolveMode, themeVariables } from "./core/theme.js";
import { withDefaults } from "./core/widget.js";
import { createBoard } from "./ui/board.js";
import { openAppSettings, openGallery, openWidgetSettings, removeWidget } from "./ui/dialogs.js";
import { createHeader } from "./ui/header.js";

const STACK_BELOW = "(max-width: 760px)";
const IDLE_AFTER = 5000;

/** Fills in defaults for settings a card doesn't have yet, so that e.g. "now" defaults are kept, not worked out again. */
function withAllDefaults(config, registry) {
  let changed = false;
  config.widgets.forEach((item) => {
    const definition = registry.get(item.type);
    if (!definition) return;
    const missing = definition.settings.some((field) => !(field.key in item.settings));
    if (missing) {
      item.settings = withDefaults(definition, item.settings);
      changed = true;
    }
  });
  return changed;
}

/**
 * @param {object} options
 * @param {HTMLElement} options.root
 * @param {Storage} options.storage
 * @param {ReturnType<import("./core/registry.js").createRegistry>} options.registry
 * @param {ReturnType<import("./core/google.js").createGoogleAuth>} options.google
 * @param {(now: Date) => Date | null} [options.themeDay] - The day whose colors to show, null for today (from ?date= in the address)
 */
export function createApp({
  root,
  storage,
  registry,
  google,
  themeDay,
  fetchJson = defaultFetchJson,
  window: win = window,
}) {
  const doc = win.document;
  const store = createStore(storage, { window: win });
  if (withAllDefaults(store.get(), registry)) store.replace(store.get(), "defaults");

  const prefersDark = win.matchMedia("(prefers-color-scheme: dark)");
  const stackQuery = win.matchMedia(STACK_BELOW);
  let theme;
  let editing = false;
  // ?date= in the address shows that day, until another day is picked
  let addressDay = themeDay;

  /** The day whose colors to show, or null for today. A picked day lasts until midnight. */
  function colorDay(now = new Date()) {
    if (addressDay) return addressDay(now);
    const { colorDay: day, colorDayPickedOn } = store.get().appearance;
    return colorDayPickedOn === dayKey(now) ? parseDate(day) : null;
  }

  function applyTheme() {
    const { appearance } = store.get();
    theme = buildTheme(colorDay() ?? new Date(), resolveMode(appearance.mode, prefersDark.matches));
    const html = doc.documentElement;
    for (const [name, value] of Object.entries(themeVariables(theme))) html.style.setProperty(name, value);
    html.dataset.mode = theme.mode;
    html.dataset.motion = appearance.motion ? "on" : "off";
    html.style.colorScheme = theme.mode;
    doc.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme.background);
    const icon = doc.querySelector('link[rel="icon"]');
    if (icon) icon.href = `data:image/svg+xml,${encodeURIComponent(faviconSvg(theme))}`;
  }

  const app = {
    store,
    registry,
    google,
    context: () => ({ fetchJson, google, connections: store.get().connections }),
    refreshUsing: (service) => board.refreshUsing(service),
  };

  async function connect(service) {
    const { clientId } = store.get().connections.google;
    if (service !== "google" || !clientId) return openAppSettings(app, "connections");
    try {
      await google.connect(clientId);
      board.refreshUsing("google");
    } catch (error) {
      showToast({ variant: "danger" }, error.message);
    }
  }

  const services = {
    connections: () => store.get().connections,
    google,
    theme: () => theme,
    locale: () => undefined,
    fetchJson,
    document: doc,
  };
  const actions = {
    configure: (id) => openWidgetSettings(app, id),
    remove: (id) => removeWidget(store, id),
    connect,
  };

  function setEditing(value) {
    editing = value;
    doc.body.classList.toggle("is-editing", value);
    board.setEditing(value);
    header.setEditing(value);
  }

  applyTheme();
  const header = createHeader({
    onEdit: () => setEditing(!editing),
    onAdd: () => openGallery(app),
    onTidy: () =>
      store.update((config) => {
        const tidied = new Map(tidy(config.widgets).map((item) => [item.id, item]));
        config.widgets = config.widgets.map((item) => tidied.get(item.id));
      }, "layout"),
    onSettings: () => openAppSettings(app),
    onPickDay: (date) => {
      if (addressDay) {
        // A picked day takes over from ?date=, so take it out of the address, or a reload would bring it back
        addressDay = undefined;
        const url = new URL(win.location.href);
        url.searchParams.delete("date");
        win.history.replaceState(win.history.state, "", url);
      }
      store.update((config) => {
        config.appearance.colorDay = date ? dayKey(date) : "";
        config.appearance.colorDayPickedOn = date ? dayKey(new Date()) : "";
      }, "appearance");
    },
  });
  const board = createBoard({ store, registry, services, actions });
  const empty = el("div", { class: "dg-empty" }, [
    el("p", { class: "dg-empty__title" }, "A blank canvas"),
    el("p", { class: "dg-empty__text" }, "Add a clock, the weather, your calendar …"),
    button({ variant: "primary", onClick: () => openGallery(app) }, "+ Add a widget"),
  ]).render();
  const aurora = el("div", { class: "dg-aurora", "aria-hidden": "true" }, [
    el("span"),
    el("span"),
    el("span"),
    el("span"),
    el("div", { class: "dg-grain" }),
  ]).render();

  root.replaceChildren(aurora, header.element, board.element, empty);

  // The day comes from the theme, so the header always names the day whose colors are showing
  const drawHeader = (now = new Date()) =>
    header.update({
      now,
      name: store.get().appearance.name,
      locale: undefined,
      color: theme.palette.color,
      colorDay: sameDay(theme.date, now) ? null : theme.date,
    });

  board.sync(store.get());
  drawHeader();

  store.subscribe((config, reason) => {
    if (reason === "appearance" || reason === "import" || reason === "elsewhere" || reason === "reset") {
      applyTheme();
      board.redrawAll();
    }
    board.sync(config);
    drawHeader();
  });

  // A new day: new colors, everywhere
  watchDay(
    () => {
      // A picked day lasts until midnight. Forgetting it redraws everything, through the store.
      if (store.get().appearance.colorDayPickedOn) {
        store.update((config) => {
          config.appearance.colorDay = "";
          config.appearance.colorDayPickedOn = "";
        }, "appearance");
        return;
      }
      applyTheme();
      board.redrawAll();
      drawHeader();
    },
    { document: doc }
  );
  repeat(() => drawHeader(), 30 * 1000, { immediate: false, document: doc });
  prefersDark.addEventListener("change", () => {
    applyTheme();
    board.redrawAll();
  });

  const stack = () => board.setStacked(stackQuery.matches);
  stackQuery.addEventListener("change", stack);
  stack();

  // Back online: catch up
  win.addEventListener("online", () => board.refreshAll());
  google.onChange(() => board.refreshUsing("google"));

  doc.addEventListener("keydown", (event) => {
    // Escape closes a dialog or the color calendar first; only then does it stop editing
    if (event.key === "Escape" && editing && !doc.querySelector("dialog[open]") && !header.isPickerOpen())
      setEditing(false);
  });

  // Out of the way when nobody's using it: the buttons fade until the mouse moves
  let idleTimer;
  const wake = () => {
    doc.body.classList.remove("is-idle");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => doc.body.classList.add("is-idle"), IDLE_AFTER);
  };
  ["pointermove", "pointerdown", "keydown", "focusin"].forEach((type) =>
    doc.addEventListener(type, wake, { passive: true })
  );
  wake();

  return {
    ...app,
    board,
    isBusy: () => editing || !!doc.querySelector("dialog[open]") || header.isPickerOpen(),
    setEditing,
  };
}
