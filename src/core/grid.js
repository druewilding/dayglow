// The dashboard's layout, as plain data: every widget has a place on a grid of
// COLUMNS columns and as many rows as it needs, given as { id, x, y, w, h } in
// grid cells. These functions never touch the page, so they are easy to test.
//
// Widgets stay where they are put, gaps and all. When one is moved or resized
// on top of others, those are pushed down out of its way. tidy() closes the
// gaps when asked.

export const COLUMNS = 12;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

/** Do two items overlap? An item never overlaps itself. */
export function collides(a, b) {
  return a.id !== b.id && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Top to bottom, then left to right: the order they are read in. */
export function sortByPosition(layout) {
  return [...layout].sort((a, b) => a.y - b.y || a.x - b.x);
}

/**
 * Whole cells, inside the grid, and within the widget's own limits:
 * { minW, minH, maxW, maxH }.
 */
export function clampItem(item, limits = {}, columns = COLUMNS) {
  const maxW = Math.min(limits.maxW ?? columns, columns);
  const minW = Math.min(limits.minW ?? 1, maxW);
  const w = clamp(Math.round(item.w), minW, maxW);
  const h = clamp(Math.round(item.h), limits.minH ?? 1, limits.maxH ?? Infinity);
  const x = clamp(Math.round(item.x), 0, columns - w);
  const y = Math.max(0, Math.round(item.y));
  return { ...item, x, y, w, h };
}

/**
 * Keeps one item where it is and moves everything it lands on (and anything
 * those land on in turn) straight down until nothing overlaps. Items are
 * handled from the top, so nothing ever moves up.
 */
export function settle(layout, fixedId) {
  const fixed = layout.find((item) => item.id === fixedId);
  const placed = fixed ? [fixed] : [];
  const result = new Map(placed.map((item) => [item.id, item]));
  for (const item of sortByPosition(layout.filter((other) => other.id !== fixedId))) {
    const moved = { ...item };
    let hit;
    while ((hit = placed.find((other) => collides(moved, other)))) moved.y = hit.y + hit.h;
    placed.push(moved);
    result.set(moved.id, moved);
  }
  return layout.map((item) => result.get(item.id));
}

/** Puts an item at a new place, pushing whatever is there out of the way. */
export function moveItem(layout, id, x, y, limits = {}, columns = COLUMNS) {
  return place(layout, id, { x, y }, limits, columns);
}

/** Gives an item a new size, pushing whatever it now covers out of the way. */
export function resizeItem(layout, id, w, h, limits = {}, columns = COLUMNS) {
  return place(layout, id, { w, h }, limits, columns);
}

function place(layout, id, change, limits, columns) {
  const item = layout.find((other) => other.id === id);
  if (!item) return layout;
  const changed = clampItem({ ...item, ...change }, limits, columns);
  return settle(
    layout.map((other) => (other.id === id ? changed : other)),
    id
  );
}

/** The first free place for something w by h, reading from the top left. */
export function findSpot(layout, w, h, columns = COLUMNS) {
  const width = Math.min(w, columns);
  for (let y = 0; ; y++) {
    for (let x = 0; x + width <= columns; x++) {
      const candidate = { id: Symbol("candidate"), x, y, w: width, h };
      if (!layout.some((item) => collides(candidate, item))) return { x, y };
    }
  }
}

/** Floats every item up as far as it will go, closing the gaps. */
export function tidy(layout) {
  const placed = [];
  for (const item of sortByPosition(layout)) {
    const moved = { ...item };
    while (moved.y > 0 && !placed.some((other) => collides({ ...moved, y: moved.y - 1 }, other))) moved.y--;
    placed.push(moved);
  }
  const result = new Map(placed.map((item) => [item.id, item]));
  return layout.map((item) => result.get(item.id));
}

/**
 * Turns a pointer's distance in cells (say 1.4) into whole cells, with a
 * little give: it stays at `current` until the pointer is clearly past the
 * halfway point, so a pointer resting near it doesn't flip back and forth.
 */
export function snap(cells, current, give = 0.15) {
  return Math.abs(cells - current) < 0.5 + give ? current : Math.round(cells);
}

/** Do two layouts put every item in the same place? */
export function sameLayout(a, b) {
  if (a.length !== b.length) return false;
  const places = new Map(b.map((item) => [item.id, item]));
  return a.every((item) => {
    const other = places.get(item.id);
    return other && other.x === item.x && other.y === item.y && other.w === item.w && other.h === item.h;
  });
}

/** How many rows the layout reaches down to. */
export function rowCount(layout) {
  return layout.reduce((rows, item) => Math.max(rows, item.y + item.h), 0);
}
