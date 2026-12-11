// Draws a form from a widget's settings (see FIELD_TYPES in core/widget.js),
// and reads it back. Each kind of setting has a control: something on the
// page, and a way to get its value.

import { button, checkbox, el, field, input, option, select, switchInput } from "klods-js";

import { geocodeUrl, parsePlaces } from "../widgets/weather/forecast.js";

let counter = 0;
const uid = (key) => `dg-field-${key}-${++counter}`;

const optionsOf = (field) =>
  field.options.map((entry) => (typeof entry === "string" ? { value: entry, label: entry } : entry));

function textLike(type) {
  return (spec, value, id) => {
    const element = input({
      id,
      type,
      name: spec.key,
      value: value ?? "",
      placeholder: spec.placeholder,
      min: spec.min,
      max: spec.max,
      required: spec.required,
      autocomplete: "off",
    }).render();
    return {
      element,
      read: () => (type === "number" ? (element.value === "" ? null : Number(element.value)) : element.value.trim()),
    };
  };
}

/** Every time zone the browser knows, or a short list if it can't say. */
export function timeZones() {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return [
      "UTC",
      "Europe/London",
      "Europe/Copenhagen",
      "America/New_York",
      "America/Los_Angeles",
      "Asia/Tokyo",
      "Australia/Sydney",
    ];
  }
}

const controls = {
  text: textLike("text"),
  number: textLike("number"),
  date: textLike("date"),
  datetime: textLike("datetime-local"),

  select(spec, value, id) {
    const element = select(
      { id, name: spec.key },
      optionsOf(spec).map((entry) => option({ value: entry.value, selected: entry.value === value }, entry.label))
    ).render();
    const control = element.querySelector("select");
    control.value = value ?? "";
    return { element, read: () => control.value };
  },

  timezone(spec, value, id) {
    const element = select({ id, name: spec.key }, [
      option({ value: "", selected: !value }, "Here (this computer's time zone)"),
      ...timeZones().map((zone) => option({ value: zone, selected: zone === value }, zone.replaceAll("_", " "))),
    ]).render();
    const control = element.querySelector("select");
    control.value = value ?? "";
    return { element, read: () => control.value };
  },

  toggle(spec, value) {
    const element = switchInput({ label: spec.label, name: spec.key, checked: !!value }).render();
    const control = element.querySelector("input");
    return { element, read: () => control.checked, labelled: true };
  },

  secret(spec, value, id) {
    const control = input({
      id,
      type: "password",
      name: spec.key,
      value: value ?? "",
      autocomplete: "off",
      spellcheck: "false",
    }).render();
    const reveal = button(
      {
        variant: "ghost",
        class: "dg-reveal",
        "aria-label": "Show",
        onClick: () => {
          const showing = control.type === "text";
          control.type = showing ? "password" : "text";
          reveal.textContent = showing ? "Show" : "Hide";
        },
      },
      "Show"
    ).render();
    return { element: el("div", { class: "dg-secret" }, [control, reveal]).render(), read: () => control.value.trim() };
  },

  multiselect(spec, value, id, context) {
    let chosen = Array.isArray(value) ? value : [];
    let loaded = false;
    const list = el("div", { class: "dg-checks", id, role: "group" }).render();
    const draw = (entries) => {
      loaded = true;
      list.replaceChildren(
        ...entries.map((entry) =>
          checkbox({ label: entry.label, value: entry.value, checked: chosen.includes(entry.value) }).render()
        )
      );
    };
    if (typeof spec.options === "function") {
      list.replaceChildren(el("p", { class: "klods-help" }, "Loading …").render());
      Promise.resolve()
        .then(() => spec.options(context))
        .then(draw)
        .catch((error) => list.replaceChildren(el("p", { class: "klods-help" }, error.message).render()));
    } else {
      draw(optionsOf(spec));
    }
    // Until the options have loaded, the choice stays as it was
    const read = () => {
      if (loaded) chosen = [...list.querySelectorAll("input:checked")].map((input) => input.value);
      return chosen;
    };
    return { element: list, read };
  },

  location(spec, value, id, context) {
    let current = value ?? null;
    const shown = el("p", { class: "dg-place" }).render();
    const results = el("ul", { class: "dg-places" }).render();
    const search = input({ id, type: "search", placeholder: "Search for a city …", autocomplete: "off" }).render();

    const show = () => {
      shown.textContent = current
        ? `📍 ${current.name}${current.detail ? `, ${current.detail}` : ""}`
        : "No place chosen yet";
    };
    const choose = (place) => {
      current = place;
      results.replaceChildren();
      search.value = "";
      show();
    };
    const find = async () => {
      const name = search.value.trim();
      if (!name) return;
      results.replaceChildren(el("li", { class: "klods-help" }, "Searching …").render());
      try {
        const places = parsePlaces(await context.fetchJson(geocodeUrl(name)));
        results.replaceChildren(
          ...(places.length
            ? places.map((place) =>
                el("li", {}, [
                  button({ variant: "ghost", onClick: () => choose(place) }, [
                    el("strong", {}, place.name),
                    place.detail ? el("span", { class: "klods-muted" }, ` ${place.detail}`) : null,
                  ]),
                ]).render()
              )
            : [el("li", { class: "klods-help" }, "Nowhere by that name. Try another spelling?").render()])
        );
      } catch (error) {
        results.replaceChildren(el("li", { class: "klods-error" }, error.message).render());
      }
    };
    search.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        find();
      }
    });
    show();
    const element = el("div", { class: "dg-location" }, [
      shown,
      el("div", { class: "dg-location__row" }, [
        search,
        button({ onClick: find }, "Search"),
        button(
          { variant: "ghost", onClick: () => choose({ current: true, name: "Where I am" }) },
          "📍 Use my location"
        ),
      ]),
      results,
    ]).render();
    return { element, read: () => current };
  },
};

/**
 * A form for some settings. `context` is what option-loading and place
 * searches need: { fetchJson, google, connections }.
 *
 * @returns {{ element: HTMLElement, read(): object }}
 */
export function settingsForm(fields, values, context = {}) {
  const entries = fields.map((spec) => {
    const id = uid(spec.key);
    const control = controls[spec.type](spec, values[spec.key], id, context);
    const wrapper = control.labelled
      ? el("div", { class: "klods-field" }, [
          control.element,
          spec.help ? el("p", { class: "klods-help" }, spec.help) : null,
        ]).render()
      : field({ label: spec.label, id, help: spec.help, required: spec.required }, () =>
          el("div", { class: "dg-control" }, control.element)
        ).render();
    wrapper.dataset.key = spec.key;
    return { spec, control, wrapper };
  });

  const read = () => ({
    ...values,
    ...Object.fromEntries(entries.map(({ spec, control }) => [spec.key, control.read()])),
  });

  // Some settings only matter for some choices, e.g. which repositories when showing a list of them
  const refresh = () => {
    const now = read();
    for (const { spec, wrapper } of entries) wrapper.hidden = spec.showIf ? !spec.showIf(now) : false;
  };

  const element = el(
    "div",
    { class: "klods-stack dg-form" },
    entries.map((entry) => entry.wrapper)
  ).render();
  element.addEventListener("input", refresh);
  element.addEventListener("change", refresh);
  refresh();
  return { element, read };
}
