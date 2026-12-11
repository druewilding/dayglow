import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { dayKey, repeat, watchDay } from "../../../src/core/scheduler.js";

/** A document whose visibility the test controls. */
function fakeDocument() {
  const doc = new EventTarget();
  doc.hidden = false;
  doc.setHidden = (hidden) => {
    doc.hidden = hidden;
    doc.dispatchEvent(new Event("visibilitychange"));
  };
  return doc;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("repeat", () => {
  it("runs now, then again and again", async () => {
    const task = vi.fn();
    const timer = repeat(task, 1000, { document: fakeDocument() });
    await vi.advanceTimersByTimeAsync(0);
    expect(task).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3000);
    expect(task).toHaveBeenCalledTimes(4);
    timer.stop();
  });

  it("can wait for the first time", async () => {
    const task = vi.fn();
    repeat(task, 1000, { immediate: false, document: fakeDocument() }).stop;
    await vi.advanceTimersByTimeAsync(999);
    expect(task).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(task).toHaveBeenCalledTimes(1);
  });

  it("counts from when the last run finished, so slow tasks never pile up", async () => {
    let running = 0;
    let most = 0;
    const task = vi.fn(async () => {
      running++;
      most = Math.max(most, running);
      await new Promise((resolve) => setTimeout(resolve, 2500));
      running--;
    });
    repeat(task, 1000, { document: fakeDocument() });
    await vi.advanceTimersByTimeAsync(10000);
    expect(most).toBe(1);
    expect(task.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it("rests while the page is hidden, and catches up when it's back", async () => {
    const doc = fakeDocument();
    const task = vi.fn();
    repeat(task, 1000, { document: doc });
    await vi.advanceTimersByTimeAsync(0);
    doc.setHidden(true);
    await vi.advanceTimersByTimeAsync(10000);
    expect(task).toHaveBeenCalledTimes(1);
    doc.setHidden(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(task).toHaveBeenCalledTimes(2);
  });

  it("doesn't run on coming back if nothing came due", async () => {
    const doc = fakeDocument();
    const task = vi.fn();
    repeat(task, 60000, { document: doc });
    await vi.advanceTimersByTimeAsync(0);
    doc.setHidden(true);
    doc.setHidden(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(task).toHaveBeenCalledTimes(1);
  });

  it("keeps going after a task fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const task = vi.fn().mockRejectedValueOnce(new Error("oops")).mockResolvedValue();
    repeat(task, 1000, { document: fakeDocument() });
    await vi.advanceTimersByTimeAsync(2000);
    expect(task).toHaveBeenCalledTimes(3);
    error.mockRestore();
  });

  it("stops when asked", async () => {
    const task = vi.fn();
    const timer = repeat(task, 1000, { document: fakeDocument() });
    await vi.advanceTimersByTimeAsync(0);
    timer.stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(task).toHaveBeenCalledTimes(1);
  });

  it("runs straight away when asked, and starts counting again from then", async () => {
    const task = vi.fn();
    const timer = repeat(task, 1000, { immediate: false, document: fakeDocument() });
    await vi.advanceTimersByTimeAsync(600);
    await timer.runNow();
    expect(task).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(600);
    expect(task).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(400);
    expect(task).toHaveBeenCalledTimes(2);
  });
});

describe("watchDay", () => {
  it("notices midnight", async () => {
    vi.setSystemTime(new Date(2026, 11, 11, 23, 59, 0));
    const onNewDay = vi.fn();
    watchDay(onNewDay, { document: fakeDocument() });
    await vi.advanceTimersByTimeAsync(30 * 1000);
    expect(onNewDay).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60 * 1000);
    expect(onNewDay).toHaveBeenCalledTimes(1);
    expect(dayKey(onNewDay.mock.calls[0][0])).toBe("2026-12-12");
  });

  it("notices a new day that came while the page was hidden, when it's back", async () => {
    vi.setSystemTime(new Date(2026, 11, 11, 22, 0, 0));
    const doc = fakeDocument();
    const onNewDay = vi.fn();
    watchDay(onNewDay, { document: doc });
    doc.setHidden(true);
    await vi.advanceTimersByTimeAsync(4 * 60 * 60 * 1000);
    expect(onNewDay).not.toHaveBeenCalled();
    doc.setHidden(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(onNewDay).toHaveBeenCalledTimes(1);
  });
});

describe("dayKey", () => {
  it("writes the local date", () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});
