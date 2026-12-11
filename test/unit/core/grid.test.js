import { describe, expect, it } from "vitest";

import {
  clampItem,
  collides,
  findSpot,
  moveItem,
  resizeItem,
  rowCount,
  sameLayout,
  settle,
  snap,
  sortByPosition,
  tidy,
} from "../../../src/core/grid.js";

const item = (id, x, y, w = 2, h = 2) => ({ id, x, y, w, h });
const noOverlaps = (layout) => layout.every((a) => layout.every((b) => a === b || !collides(a, b)));

describe("collides", () => {
  it("knows when two items overlap", () => {
    expect(collides(item("a", 0, 0), item("b", 1, 1))).toBe(true);
  });

  it("doesn't count items that only touch", () => {
    expect(collides(item("a", 0, 0), item("b", 2, 0))).toBe(false);
    expect(collides(item("a", 0, 0), item("b", 0, 2))).toBe(false);
  });

  it("doesn't count an item overlapping itself", () => {
    const a = item("a", 0, 0);
    expect(collides(a, { ...a })).toBe(false);
  });
});

describe("clampItem", () => {
  it("keeps items inside the grid", () => {
    expect(clampItem(item("a", 11, -3, 4, 2))).toMatchObject({ x: 8, y: 0, w: 4 });
  });

  it("keeps to whole cells", () => {
    expect(clampItem({ id: "a", x: 1.6, y: 2.4, w: 3.5, h: 2.2 })).toMatchObject({ x: 2, y: 2, w: 4, h: 2 });
  });

  it("keeps to the widget's limits", () => {
    expect(clampItem(item("a", 0, 0, 1, 1), { minW: 3, minH: 2 })).toMatchObject({ w: 3, h: 2 });
    expect(clampItem(item("a", 0, 0, 12, 9), { maxW: 6, maxH: 4 })).toMatchObject({ w: 6, h: 4 });
  });

  it("is never wider than the grid", () => {
    expect(clampItem(item("a", 0, 0, 20, 2), { minW: 14 })).toMatchObject({ x: 0, w: 12 });
  });
});

describe("moveItem", () => {
  it("moves an item to an empty place", () => {
    const layout = [item("a", 0, 0), item("b", 4, 0)];
    expect(moveItem(layout, "a", 8, 3)).toEqual([item("a", 8, 3), item("b", 4, 0)]);
  });

  it("pushes what it lands on down, out of the way", () => {
    const layout = [item("a", 0, 0), item("b", 4, 0)];
    const moved = moveItem(layout, "a", 4, 0);
    expect(moved).toEqual([item("a", 4, 0), item("b", 4, 2)]);
  });

  it("pushes things on down in turn, so nothing ends up overlapping", () => {
    const layout = [item("a", 0, 0), item("b", 4, 0), item("c", 4, 2), item("d", 5, 4)];
    const moved = moveItem(layout, "a", 4, 1);
    expect(noOverlaps(moved)).toBe(true);
    expect(moved.find((i) => i.id === "a")).toEqual(item("a", 4, 1));
  });

  it("leaves things it doesn't touch alone, gaps and all", () => {
    const layout = [item("a", 0, 0), item("b", 8, 6)];
    expect(moveItem(layout, "a", 2, 0)).toEqual([item("a", 2, 0), item("b", 8, 6)]);
  });

  it("keeps the order of the list", () => {
    const layout = [item("a", 0, 4), item("b", 0, 0)];
    expect(moveItem(layout, "b", 0, 4).map((i) => i.id)).toEqual(["a", "b"]);
  });

  it("does nothing for an id that isn't there", () => {
    const layout = [item("a", 0, 0)];
    expect(moveItem(layout, "nope", 4, 4)).toBe(layout);
  });

  it("can't move an item off the grid", () => {
    expect(moveItem([item("a", 0, 0, 4, 2)], "a", 10, -2)[0]).toMatchObject({ x: 8, y: 0 });
  });
});

describe("resizeItem", () => {
  it("grows an item, pushing what it now covers down", () => {
    const layout = [item("a", 0, 0), item("b", 2, 0)];
    const resized = resizeItem(layout, "a", 4, 2);
    expect(resized).toEqual([item("a", 0, 0, 4, 2), item("b", 2, 2)]);
  });

  it("keeps to the widget's minimum size", () => {
    expect(resizeItem([item("a", 0, 0, 4, 4)], "a", 1, 1, { minW: 2, minH: 3 })[0]).toMatchObject({ w: 2, h: 3 });
  });
});

describe("settle", () => {
  it("leaves a layout with no overlaps as it is", () => {
    const layout = [item("a", 0, 0), item("b", 2, 0), item("c", 0, 2)];
    expect(settle(layout, "a")).toEqual(layout);
  });

  it("never leaves overlaps, however crowded", () => {
    const layout = Array.from({ length: 20 }, (_, i) =>
      item(`i${i}`, (i * 3) % 11, (i * 5) % 3, 2 + (i % 3), 1 + (i % 4))
    );
    expect(noOverlaps(settle(layout, "i0"))).toBe(true);
  });
});

describe("findSpot", () => {
  it("finds the top left of an empty grid", () => {
    expect(findSpot([], 4, 3)).toEqual({ x: 0, y: 0 });
  });

  it("finds the first gap big enough", () => {
    const layout = [item("a", 0, 0, 4, 3), item("b", 8, 0, 4, 3)];
    expect(findSpot(layout, 4, 3)).toEqual({ x: 4, y: 0 });
    expect(findSpot(layout, 5, 3)).toEqual({ x: 0, y: 3 });
  });

  it("goes below everything when the grid is full", () => {
    expect(findSpot([item("a", 0, 0, 12, 5)], 3, 3)).toEqual({ x: 0, y: 5 });
  });
});

describe("tidy", () => {
  it("floats everything up to close the gaps", () => {
    const layout = [item("a", 0, 3), item("b", 0, 9), item("c", 6, 4)];
    expect(tidy(layout)).toEqual([item("a", 0, 0), item("b", 0, 2), item("c", 6, 0)]);
  });

  it("doesn't change a tidy layout", () => {
    const layout = [item("a", 0, 0), item("b", 2, 0), item("c", 0, 2)];
    expect(tidy(layout)).toEqual(layout);
  });
});

describe("rowCount and sortByPosition", () => {
  it("counts rows down to the lowest item", () => {
    expect(rowCount([item("a", 0, 0, 2, 3), item("b", 4, 5, 2, 2)])).toBe(7);
    expect(rowCount([])).toBe(0);
  });

  it("sorts top to bottom, then left to right", () => {
    const layout = [item("c", 4, 2), item("b", 4, 0), item("a", 0, 0)];
    expect(sortByPosition(layout).map((i) => i.id)).toEqual(["a", "b", "c"]);
  });
});

describe("snap", () => {
  it("moves to the nearest cell once clearly past halfway", () => {
    expect(snap(0.7, 0)).toBe(1);
    expect(snap(2.2, 0)).toBe(2);
    expect(snap(-0.7, 0)).toBe(-1);
  });

  it("stays put near the halfway point, whichever way it's coming from", () => {
    expect(snap(0.55, 0)).toBe(0);
    expect(snap(0.45, 1)).toBe(1);
    expect(snap(0.3, 1)).toBe(0);
  });
});

describe("sameLayout", () => {
  it("is true when every item is in the same place, in any order", () => {
    expect(sameLayout([item("a", 0, 0), item("b", 2, 0)], [item("b", 2, 0), item("a", 0, 0)])).toBe(true);
  });

  it("is false when anything moved, changed size or is missing", () => {
    const layout = [item("a", 0, 0), item("b", 2, 0)];
    expect(sameLayout(layout, [item("a", 0, 1), item("b", 2, 0)])).toBe(false);
    expect(sameLayout(layout, [item("a", 0, 0, 3), item("b", 2, 0)])).toBe(false);
    expect(sameLayout(layout, [item("a", 0, 0), item("c", 2, 0)])).toBe(false);
    expect(sameLayout(layout, [item("a", 0, 0)])).toBe(false);
  });
});
