// The grid of cards. In edit mode, cards can be dragged by their heading,
// resized from their corner, or moved with the keyboard (arrow keys move,
// shift + arrow keys resize). Whatever's in the way moves down, with a little
// animation so it's easy to follow.

import { el } from "klods-js";

import { COLUMNS, moveItem, resizeItem, rowCount, sameLayout, snap, sortByPosition } from "../core/grid.js";
import { createCard } from "./card.js";

const EXTRA_ROWS_WHILE_EDITING = 4;

const layoutOf = (widgets) => widgets.map(({ id, x, y, w, h }) => ({ id, x, y, w, h }));
const limitsOf = (definition) => definition?.size ?? {};

const slides = new WeakMap();

/**
 * Slides cards from where they were on screen (`before`, measured mid-slide
 * if they were already sliding) to where they are now. A slide that's still
 * going is stopped first, so where a card now belongs is measured without it:
 * otherwise a card that changes course mid-slide would jump.
 */
function animateFrom(before, elements) {
  const still = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  for (const element of elements) {
    slides.get(element)?.cancel();
    slides.delete(element);
    const from = before.get(element);
    if (!from || still) continue;
    const to = element.getBoundingClientRect();
    const dx = from.left - to.left;
    const dy = from.top - to.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
    const slide = element.animate?.([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], {
      duration: 260,
      easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
    });
    if (slide) slides.set(element, slide);
  }
}

export function createBoard({ store, registry, services, actions }) {
  const root = el("main", { class: "dg-board", "aria-label": "Dashboard" }).render();
  const placeholder = el("div", { class: "dg-placeholder", "aria-hidden": "true" }).render();
  const cards = new Map();
  let editing = false;
  let layout = [];

  function place(element, { x, y, w, h }) {
    element.style.gridArea = `${y + 1} / ${x + 1} / span ${h} / span ${w}`;
    element.style.setProperty("--h", h);
  }

  function applyLayout(next, { animate = true, skip } = {}) {
    const before = new Map();
    if (animate) cards.forEach((card) => before.set(card.element, card.element.getBoundingClientRect()));
    sortByPosition(next).forEach((item, order) => {
      const card = cards.get(item.id);
      if (!card) return;
      card.element.style.order = order;
      if (item.id !== skip) place(card.element, item);
    });
    root.style.setProperty("--rows", rowCount(next) + (editing ? EXTRA_ROWS_WHILE_EDITING : 0));
    if (animate)
      animateFrom(
        before,
        [...cards.values()].map((card) => card.element).filter((element) => !element.classList.contains("is-dragging"))
      );
  }

  /** Brings the cards in line with the config: adds, updates and removes cards. */
  function sync(config) {
    const ids = new Set(config.widgets.map((item) => item.id));
    for (const [id, card] of cards) {
      if (!ids.has(id)) {
        card.destroy();
        cards.delete(id);
      }
    }
    config.widgets.forEach((item, index) => {
      let card = cards.get(item.id);
      if (card) card.update(item);
      else {
        card = createCard({ item, definition: registry.get(item.type), services, actions });
        cards.set(item.id, card);
        root.append(card.element);
      }
      card.element.style.setProperty("--card-accent", `var(--dg-accent-${(index % 6) + 1})`);
      card.element.tabIndex = editing ? 0 : -1;
    });
    layout = layoutOf(config.widgets);
    applyLayout(layout, { animate: false });
    root.classList.toggle("is-empty", config.widgets.length === 0);
  }

  function commit(next) {
    const positions = new Map(next.map((item) => [item.id, item]));
    store.update((config) => {
      config.widgets = config.widgets.map((item) => ({ ...item, ...positions.get(item.id) }));
    }, "layout");
  }

  // ── Dragging and resizing ──────────────────────────────────────────────
  function metrics() {
    const style = getComputedStyle(root);
    const gap = parseFloat(style.columnGap) || 0;
    const rowGap = parseFloat(style.rowGap) || gap;
    const row = parseFloat(style.getPropertyValue("--row-height")) || 80;
    const column = (root.clientWidth - gap * (COLUMNS - 1)) / COLUMNS;
    return { x: column + gap, y: row + rowGap };
  }

  const stacked = () => root.classList.contains("is-stacked");

  root.addEventListener("pointerdown", (event) => {
    if (!editing || stacked() || event.button !== 0) return;
    const handle = event.target.closest(".dg-card__head, .dg-card__resize");
    if (!handle || event.target.closest("button, a, input")) return;
    const element = handle.closest(".dg-card");
    const id = element.dataset.id;
    const start = layout.find((item) => item.id === id);
    const resizing = handle.classList.contains("dg-card__resize");
    const limits = limitsOf(registry.get(element.dataset.type));
    const unit = metrics();
    const origin = { x: event.clientX, y: event.clientY };
    const snapshot = layout;
    let preview = layout;

    event.preventDefault();
    handle.setPointerCapture?.(event.pointerId);
    element.classList.add(resizing ? "is-resizing" : "is-dragging");
    root.classList.add("is-arranging");
    if (!resizing) {
      root.append(placeholder);
      place(placeholder, start);
    }

    // How far the pointer has gone, in whole cells, with some give at the halfway point.
    let cells = { x: 0, y: 0 };

    const onMove = (move) => {
      const dx = move.clientX - origin.x;
      const dy = move.clientY - origin.y;
      cells = { x: snap(dx / unit.x, cells.x), y: snap(dy / unit.y, cells.y) };
      let next;
      if (resizing) {
        next = resizeItem(snapshot, id, start.w + cells.x, start.h + cells.y, limits);
      } else {
        element.style.translate = `${dx}px ${dy}px`;
        next = moveItem(snapshot, id, start.x + cells.x, start.y + cells.y, limits);
      }
      if (sameLayout(next, preview)) return;
      const target = next.find((item) => item.id === id);
      const was = preview.find((item) => item.id === id);
      preview = next;
      if (resizing) {
        applyLayout(next);
        if (target.w !== was.w || target.h !== was.h) cards.get(id)?.redraw();
      } else {
        place(placeholder, target);
        applyLayout(next, { skip: id });
      }
    };

    const onUp = () => {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      handle.removeEventListener("pointercancel", onUp);
      const before = new Map([[element, element.getBoundingClientRect()]]);
      element.style.translate = "";
      element.classList.remove("is-dragging", "is-resizing");
      root.classList.remove("is-arranging");
      placeholder.remove();
      const target = preview.find((item) => item.id === id);
      place(element, target);
      animateFrom(before, [element]);
      if (preview !== snapshot) commit(preview);
    };

    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("pointercancel", onUp);
  });

  // ── Keyboard ───────────────────────────────────────────────────────────
  const STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  root.addEventListener("keydown", (event) => {
    if (!editing || !STEPS[event.key] || !event.target.classList?.contains("dg-card")) return;
    event.preventDefault();
    const id = event.target.dataset.id;
    const item = layout.find((entry) => entry.id === id);
    const limits = limitsOf(registry.get(event.target.dataset.type));
    const [dx, dy] = STEPS[event.key];
    const next = event.shiftKey
      ? resizeItem(layout, id, item.w + dx, item.h + dy, limits)
      : moveItem(layout, id, item.x + dx, item.y + dy, limits);
    applyLayout(next);
    commit(next);
    event.target.focus();
  });

  return {
    element: root,
    sync,
    setEditing(value) {
      editing = value;
      root.classList.toggle("is-editing", value);
      cards.forEach((card) => (card.element.tabIndex = value ? 0 : -1));
      applyLayout(layout, { animate: false });
    },
    setStacked(value) {
      root.classList.toggle("is-stacked", value);
    },
    refreshAll: () => cards.forEach((card) => card.refresh()),
    redrawAll: () => cards.forEach((card) => card.redraw()),
    /** Loads again every card that uses a service, e.g. once it's connected. */
    refreshUsing(service) {
      cards.forEach((card, id) => {
        const item = layout.find((entry) => entry.id === id);
        const definition = item && registry.get(cards.get(id).element.dataset.type);
        if (definition?.needs.includes(service)) card.refresh();
      });
    },
    get cards() {
      return cards;
    },
  };
}
