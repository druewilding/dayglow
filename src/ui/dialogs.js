// The dashboard's dialogs: a card's settings, the gallery of widgets to add,
// and the app's own settings (connections, appearance, backup). All built
// from klods' modal, on the native <dialog> element.

import {
  a,
  button,
  checkbox,
  el,
  modal,
  modalActions,
  modalBody,
  modalClose,
  modalHeader,
  modalPanel,
  modalTitle,
  openModal,
  p,
  segmented,
  showToast,
  strong,
  switchInput,
  tabPanel,
  tabs,
} from "klods-js";

import { findSpot } from "../core/grid.js";
import { exportConfig, exportFileName, importConfig, newId, starterConfig } from "../core/store.js";
import { defaultSettings } from "../core/widget.js";
import { settingsForm } from "./fields.js";

/** Shows a dialog, and removes it from the page once it's closed. */
function show(dialog) {
  const element = dialog.render(document.body);
  element.addEventListener("close", () => element.remove());
  element.addEventListener("click", (event) => {
    // A click on the backdrop closes it
    if (event.target === element) element.close();
  });
  openModal(element);
  return element;
}

function frame({ title, wide = false, className = "" }, body, actions = []) {
  return modal({ class: ["dg-dialog", wide && "dg-dialog--wide", className] }, [
    modalPanel([
      modalHeader([modalTitle(title), modalClose()]),
      modalBody(body),
      actions.length ? modalActions(actions) : null,
    ]),
  ]);
}

/** A card's settings. */
export function openWidgetSettings({ store, registry, context }, id) {
  const item = store.get().widgets.find((entry) => entry.id === id);
  const definition = item && registry.get(item.type);
  if (!definition) return;
  const values = { ...defaultSettings(definition), ...item.settings };
  const form = settingsForm(definition.settings, values, context());

  const save = () => {
    const settings = form.read();
    store.update((config) => {
      config.widgets = config.widgets.map((entry) => (entry.id === id ? { ...entry, settings } : entry));
    }, "settings");
    dialog.close();
  };
  const remove = () => {
    removeWidget(store, id);
    dialog.close();
  };

  const dialog = show(
    frame(
      { title: `${definition.icon} ${definition.name}` },
      [
        definition.description ? p({ class: "klods-muted dg-dialog__lead" }, definition.description) : null,
        el("form", { class: "klods-form", onSubmit: (event) => (event.preventDefault(), save()) }, [form.element]),
        definition.settings.length ? null : p({ class: "klods-muted" }, "This widget has nothing to set."),
      ],
      [
        button({ variant: "ghost", class: "dg-dialog__remove", onClick: remove }, "Remove widget"),
        button({ onClick: () => dialog.close() }, "Cancel"),
        button({ variant: "primary", onClick: save, "data-action": "save" }, "Save"),
      ]
    )
  );
  dialog.querySelector("input, select")?.focus();
}

/** Removes a card, with a moment to change your mind. */
export function removeWidget(store, id) {
  const before = store.get();
  const removed = before.widgets.find((entry) => entry.id === id);
  if (!removed) return;
  store.update((config) => {
    config.widgets = config.widgets.filter((entry) => entry.id !== id);
  }, "remove");
  showToast({ duration: 6000 }, [
    "Widget removed. ",
    button(
      {
        variant: "ghost",
        class: "dg-undo",
        onClick: (event) => {
          store.update((config) => {
            config.widgets.push(removed);
          }, "undo");
          event.currentTarget.closest(".klods-toast")?.remove();
        },
      },
      "Undo"
    ),
  ]);
}

/** Adds a card for a widget in the first free space, and returns its id. */
export function addWidget(store, definition) {
  const id = newId();
  store.update((config) => {
    const { x, y } = findSpot(config.widgets, definition.size.w, definition.size.h);
    config.widgets.push({
      id,
      type: definition.type,
      x,
      y,
      w: definition.size.w,
      h: definition.size.h,
      settings: defaultSettings(definition),
    });
  }, "add");
  return id;
}

/** The gallery of widgets to add. */
export function openGallery(app) {
  const { store, registry } = app;
  const choose = (definition) => {
    const id = addWidget(store, definition);
    dialog.close();
    const settings = store.get().widgets.find((entry) => entry.id === id).settings;
    const missing = definition.settings.some((field) => field.required && (settings[field.key] ?? "") === "");
    if (missing) openWidgetSettings(app, id);
    requestAnimationFrame(() =>
      document.querySelector(`.dg-card[data-id="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "nearest" })
    );
  };
  const dialog = show(
    frame({ title: "Add a widget", wide: true }, [
      p(
        { class: "klods-muted dg-dialog__lead" },
        "You can add the same one more than once: a clock for every time zone, say."
      ),
      el(
        "ul",
        { class: "dg-gallery" },
        registry.list().map((definition) =>
          el("li", {}, [
            el(
              "button",
              {
                type: "button",
                class: "dg-gallery__item",
                "data-type": definition.type,
                onClick: () => choose(definition),
              },
              [
                el("span", { class: "dg-gallery__icon", "aria-hidden": "true" }, definition.icon),
                el("span", { class: "dg-gallery__name" }, definition.name),
                el("span", { class: "dg-gallery__about" }, definition.description),
              ]
            ),
          ])
        )
      ),
    ])
  );
}

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = a({ href: url, download: name }).render(document.body);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * A box for a token or a client ID: shown as dots, but not a password box, so
 * password managers don't offer to save it or fill a site password into it.
 */
const SECRET_INPUT = {
  class: ["klods-input", "dg-secret"],
  type: "text",
  "data-1p-ignore": true,
  "data-lpignore": "true",
  "data-bwignore": true,
  "data-form-type": "other",
};

function connectionsPanel({ store, google, refreshUsing }, close) {
  const { connections } = store.get();
  const githubToken = el("input", {
    ...SECRET_INPUT,
    id: "dg-github-token",
    value: connections.github.token,
    autocomplete: "off",
    spellcheck: "false",
    placeholder: "github_pat_…",
  }).render();
  const clientId = el("input", {
    ...SECRET_INPUT,
    id: "dg-google-client",
    value: connections.google.clientId,
    autocomplete: "off",
    spellcheck: "false",
    placeholder: "1234-abc.apps.googleusercontent.com",
  }).render();
  const googleStatus = el("p", { class: "dg-status-line" }).render();
  const googleButton = button({}, "").render();

  const drawGoogle = () => {
    const connected = !!google.getToken();
    googleStatus.textContent = connected
      ? "● Connected"
      : google.hasConnected()
        ? "○ Sign-in has run out"
        : "○ Not connected";
    googleStatus.dataset.state = connected ? "on" : "off";
    googleButton.textContent = connected ? "Disconnect" : "Connect Google";
  };
  googleButton.addEventListener("click", async () => {
    if (google.getToken()) {
      google.disconnect();
    } else {
      saveConnections();
      try {
        await google.connect(clientId.value.trim());
        showToast({ variant: "success" }, "Connected to Google.");
        refreshUsing("google");
      } catch (error) {
        showToast({ variant: "danger" }, error.message);
      }
    }
    drawGoogle();
  });
  drawGoogle();

  const saveConnections = () => {
    store.update((config) => {
      config.connections.github.token = githubToken.value.trim();
      config.connections.google.clientId = clientId.value.trim();
    }, "connections");
  };

  return {
    save: () => {
      saveConnections();
      refreshUsing("github");
      refreshUsing("google");
      close();
    },
    element: el("div", { class: "klods-stack dg-connections" }, [
      el("section", { class: "dg-service" }, [
        el("h3", {}, "🐙 GitHub"),
        p({ class: "klods-help" }, [
          "For pull requests. Make a ",
          a(
            { href: "https://github.com/settings/personal-access-tokens/new", target: "_blank", rel: "noreferrer" },
            "fine-grained token"
          ),
          " with read-only access to Pull requests (and Metadata), for the repositories you want to see. If an organization doesn't allow those, a ",
          a(
            {
              href: "https://github.com/settings/tokens/new?scopes=repo&description=dayglow",
              target: "_blank",
              rel: "noreferrer",
            },
            "classic token"
          ),
          " with the repo scope works too.",
        ]),
        el("div", { class: "klods-field" }, [
          el("label", { class: "klods-label", for: "dg-github-token" }, "Token"),
          githubToken,
        ]),
      ]),
      el("section", { class: "dg-service" }, [
        el("h3", {}, "📅 Google Calendar"),
        p({ class: "klods-help" }, [
          "Needs a Google OAuth client ID: in ",
          a(
            { href: "https://console.cloud.google.com/apis/credentials", target: "_blank", rel: "noreferrer" },
            "Google Cloud's credentials"
          ),
          ", turn on the Google Calendar API, then create an OAuth client ID of type Web application with ",
          strong(location.origin),
          " as an authorized JavaScript origin. Google's sign-in lasts an hour: after that, the calendar keeps what it had and offers to reconnect.",
        ]),
        el("div", { class: "klods-field" }, [
          el("label", { class: "klods-label", for: "dg-google-client" }, "Client ID"),
          clientId,
        ]),
        el("div", { class: "dg-service__row" }, [googleStatus, googleButton]),
      ]),
      p({ class: "klods-help" }, "Tokens stay in this browser. They aren't in exports unless you ask."),
    ]).render(),
  };
}

function appearancePanel({ store }) {
  const { appearance } = store.get();
  const update = (change) => store.update((config) => void Object.assign(config.appearance, change), "appearance");
  const mode = segmented({
    name: "dg-mode",
    label: "Light or dark",
    value: appearance.mode,
    options: [
      { label: "Like my computer", value: "auto" },
      { label: "Dark", value: "dark" },
      { label: "Light", value: "light" },
    ],
  }).render();
  mode.addEventListener("change", (event) => update({ mode: event.target.value }));
  const motion = switchInput({
    label: "Let the colors drift slowly",
    checked: appearance.motion,
    reverse: true,
  }).render();
  motion.querySelector("input").addEventListener("change", (event) => update({ motion: event.target.checked }));
  const name = el("input", {
    class: "klods-input",
    id: "dg-name",
    value: appearance.name,
    placeholder: "Your name",
    autocomplete: "off",
  }).render();
  name.addEventListener("change", () => update({ name: name.value.trim() }));

  return el("div", { class: "klods-stack" }, [
    el("div", { class: "klods-field" }, [el("p", { class: "klods-label" }, "Light or dark"), mode]),
    el("div", { class: "klods-field" }, [motion]),
    el("div", { class: "klods-field" }, [
      el("label", { class: "klods-label", for: "dg-name" }, "Say good morning to"),
      name,
      p({ class: "klods-help" }, "Leave it empty for a plain “Good morning”."),
    ]),
    p({ class: "klods-help" }, [
      "Colors come from ",
      a({ href: "https://www.druewilding.com/daily-color/", target: "_blank", rel: "noreferrer" }, "daily-color"),
      " and change at midnight. To try another day's, add ?date=2026-06-21 to the address.",
    ]),
  ]).render();
}

function backupPanel({ store, registry }, close) {
  const secrets = checkbox({ label: "Include my tokens and client ID (keep the file somewhere safe)" }).render();
  const fileInput = el("input", { type: "file", accept: "application/json,.json", hidden: true }).render();

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      const config = importConfig(await file.text(), store.get());
      const count = config.widgets.length;
      if (!confirm(`Replace this dashboard with the one in ${file.name} (${count} widget${count === 1 ? "" : "s"})?`))
        return;
      store.replace(config);
      showToast({ variant: "success" }, "Dashboard imported.");
      close();
    } catch (error) {
      showToast({ variant: "danger" }, error.message);
    } finally {
      fileInput.value = "";
    }
  });

  return el("div", { class: "klods-stack" }, [
    el("section", { class: "dg-service" }, [
      el("h3", {}, "Export"),
      p({ class: "klods-help" }, "Saves this dashboard as a file, to import on another computer."),
      secrets,
      button(
        {
          variant: "primary",
          "data-action": "export",
          onClick: () => {
            const includeSecrets = secrets.querySelector("input").checked;
            download(
              exportFileName(),
              JSON.stringify(exportConfig(store.get(), registry, { includeSecrets }), null, 2)
            );
          },
        },
        "Export dashboard"
      ),
    ]),
    el("section", { class: "dg-service" }, [
      el("h3", {}, "Import"),
      p(
        { class: "klods-help" },
        "Replaces this dashboard with an exported one. Tokens you've set here are kept if the file doesn't have its own."
      ),
      fileInput,
      button({ "data-action": "import", onClick: () => fileInput.click() }, "Import a file …"),
    ]),
    el("section", { class: "dg-service" }, [
      el("h3", {}, "Start again"),
      p({ class: "klods-help" }, "Goes back to the starter dashboard. Your connections are kept."),
      button(
        {
          variant: "danger",
          onClick: () => {
            if (!confirm("Remove every widget and start again?")) return;
            const fresh = starterConfig();
            fresh.connections = store.get().connections;
            fresh.appearance = store.get().appearance;
            store.replace(fresh, "reset");
            close();
          },
        },
        "Start again"
      ),
    ]),
  ]).render();
}

/** The app's settings, open at a tab: "connections", "appearance" or "backup". */
export function openAppSettings(app, tab = "appearance") {
  const close = () => dialog.close();
  const connections = connectionsPanel(app, close);
  const order = ["appearance", "connections", "backup"];
  const panels = {
    appearance: tabPanel({ label: "Appearance" }, appearancePanel(app)),
    connections: tabPanel({ label: "Connections" }, connections.element),
    backup: tabPanel({ label: "Backup" }, backupPanel(app, close)),
  };
  const dialog = show(
    frame(
      { title: "Settings", wide: true, className: "dg-settings" },
      [tabs(order.map((key) => panels[key]))],
      [
        button({ onClick: close }, "Close"),
        button({ variant: "primary", "data-action": "save-connections", onClick: connections.save }, "Save"),
      ]
    )
  );
  dialog.querySelectorAll("[role='tab']")[order.indexOf(tab)]?.click();
}
