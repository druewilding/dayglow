// A card on the dashboard: the glass frame around one widget, and the
// machinery that runs it. It loads the widget's data on its timer, draws it,
// and shows what to do when the widget can't: set it up, connect, or try
// again. When a refresh fails, the card keeps what it had and says so quietly.

import { button, el } from "klods-js";

import { fetchJson as defaultFetchJson } from "../core/http.js";
import { repeat } from "../core/scheduler.js";
import { NeedsConnection, NeedsSetup, withDefaults } from "../core/widget.js";

const SERVICE_NAMES = { github: "GitHub", google: "Google" };

/**
 * @param {object} options
 * @param {object} options.item - The card's place and settings, from the config
 * @param {object | undefined} options.definition - Its widget, or undefined if this version doesn't have it
 * @param {object} options.services - { connections(), google, theme(), locale(), fetchJson?, document? }
 * @param {object} options.actions - { configure(id), remove(id), connect(service) }
 */
export function createCard({ item, definition, services, actions }) {
  let current = item;
  let settings = definition ? withDefaults(definition, item.settings) : {};
  let data;
  let hasData = false;
  let loadError = null;
  let drawError = null;
  let loading = false;
  let controller = null;
  let timers = [];

  const icon = el("span", { class: "dg-card__icon", "aria-hidden": "true" }, definition?.icon ?? "❔").render();
  const title = el("h2", { class: "dg-card__title" }).render();
  const status = el("span", { class: "dg-card__status", "aria-hidden": "true" }).render();
  const body = el("div", { class: "dg-card__body" }).render();
  const notice = el("div", { class: "dg-card__notice", role: "status" }).render();
  const tools = el("div", { class: "dg-card__tools" }, [
    button(
      {
        variant: "ghost",
        class: "dg-tool",
        "aria-label": "Settings",
        title: "Settings",
        "data-action": "configure",
        onClick: () => actions.configure(current.id),
      },
      "⚙︎"
    ),
    button(
      {
        variant: "ghost",
        class: "dg-tool",
        "aria-label": "Remove",
        title: "Remove",
        "data-action": "remove",
        onClick: () => actions.remove(current.id),
      },
      "✕"
    ),
  ]).render();

  const element = el(
    "article",
    { class: "dg-card", "data-id": item.id, "data-type": item.type, "aria-labelledby": `dg-title-${item.id}` },
    [
      el("header", { class: "dg-card__head" }, [icon, title, status, tools]),
      body,
      notice,
      el("div", { class: "dg-card__resize", "aria-hidden": "true" }),
    ]
  ).render();
  title.id = `dg-title-${item.id}`;

  const sizeOf = () => ({ w: current.w, h: current.h });

  function showNotice(error) {
    notice.replaceChildren();
    element.classList.remove("has-notice", "has-overlay");
    if (!error) return;

    const overlay = !hasData || error instanceof NeedsSetup || error === drawError;
    element.classList.add("has-notice", overlay ? "has-overlay" : "has-chip");
    let action = null;
    if (error instanceof NeedsSetup) {
      action = button({ variant: "primary", onClick: () => actions.configure(current.id) }, "Set it up");
    } else if (error instanceof NeedsConnection) {
      const name = SERVICE_NAMES[error.service] ?? error.service;
      action = button({ variant: "primary", onClick: () => actions.connect(error.service) }, `Connect ${name}`);
    } else {
      action = button({ onClick: () => refresh() }, "Try again");
    }
    notice.append(
      el("div", { class: "dg-card__message" }, [
        overlay && definition
          ? el("span", { class: "dg-card__big-icon", "aria-hidden": "true" }, definition.icon)
          : null,
        el("p", {}, error.message || "Something went wrong."),
        action,
      ]).render()
    );
  }

  function draw() {
    title.textContent = definition ? definition.title(settings) : "Unknown widget";
    if (!definition) {
      showNotice(
        new Error(`This dashboard has a "${current.type}" widget, which this version of dayglow doesn't know.`)
      );
      return;
    }
    if (definition.load && !hasData) {
      element.classList.toggle("is-waiting", !loadError);
      showNotice(loadError);
      return;
    }
    element.classList.remove("is-waiting");
    try {
      definition.render(body, {
        settings,
        data,
        now: new Date(),
        size: sizeOf(),
        theme: services.theme(),
        palette: services.theme().palette,
        locale: services.locale(),
      });
      drawError = null;
    } catch (error) {
      if (!(error instanceof NeedsSetup || error instanceof NeedsConnection))
        console.error(`dayglow: ${current.type}`, error);
      drawError = error;
      body.replaceChildren();
    }
    showNotice(drawError ?? loadError);
  }

  async function load() {
    if (!definition?.load) return;
    controller?.abort();
    const mine = (controller = new AbortController());
    loading = true;
    element.classList.add("is-loading");
    const fetchJson = services.fetchJson ?? defaultFetchJson;
    try {
      const result = await definition.load({
        settings,
        connections: services.connections(),
        google: services.google,
        signal: mine.signal,
        fetchJson: (url, options = {}) => fetchJson(url, { signal: mine.signal, ...options }),
      });
      if (mine.signal.aborted) return;
      data = result;
      hasData = true;
      loadError = null;
      element.dataset.updated = new Date().toISOString();
      status.title = "";
    } catch (error) {
      if (error.name === "AbortError" || mine.signal.aborted) return;
      if (!(error instanceof NeedsSetup || error instanceof NeedsConnection))
        console.warn(`dayglow: ${current.type}`, error);
      loadError = error;
    } finally {
      if (controller === mine) {
        loading = false;
        element.classList.remove("is-loading");
      }
    }
    draw();
  }

  function start() {
    timers.forEach((timer) => timer.stop());
    timers = [];
    if (!definition) return draw();
    draw();
    if (definition.load) timers.push(repeat(load, definition.refreshEvery, { document: services.document }));
    if (definition.tickEvery)
      timers.push(repeat(draw, definition.tickEvery, { immediate: false, document: services.document }));
  }

  /** Loads again now (or just draws, for widgets that don't load). */
  function refresh() {
    if (definition?.load) return load();
    draw();
  }

  start();

  return {
    element,
    get id() {
      return current.id;
    },
    get loading() {
      return loading;
    },
    /** The config for this card changed: new settings start it afresh, a new size just redraws. */
    update(next) {
      const settingsChanged = JSON.stringify(next.settings) !== JSON.stringify(current.settings);
      const resized = next.w !== current.w || next.h !== current.h;
      current = next;
      if (settingsChanged && definition) {
        settings = withDefaults(definition, next.settings);
        data = undefined;
        hasData = false;
        loadError = null;
        body.replaceChildren();
        start();
      } else if (resized) {
        draw();
      }
    },
    refresh,
    /** Draws again with what it has, e.g. for a new day's colors. */
    redraw: draw,
    destroy() {
      timers.forEach((timer) => timer.stop());
      controller?.abort();
      definition?.destroy?.(body);
      element.remove();
    },
  };
}
