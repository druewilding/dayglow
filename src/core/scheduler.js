// Timers that rest while nobody's looking. While the tab is hidden (another
// tab in front, or the screen asleep) nothing runs; anything that came due in
// the meantime runs as soon as it's back.

/**
 * Runs `task` now (unless `immediate` is false) and then every `every` ms,
 * counting from when the previous run finished.
 *
 * @returns {{ stop(): void, runNow(): Promise<void> }}
 */
export function repeat(task, every, { immediate = true, document: doc = globalThis.document } = {}) {
  let timer = null;
  let stopped = false;
  let due = false;
  let running = null;

  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(tick, every);
  };

  async function tick() {
    if (stopped) return;
    if (doc?.hidden) {
      due = true;
      return;
    }
    if (running) return running;
    due = false;
    clearTimeout(timer);
    running = (async () => {
      try {
        await task();
      } catch (error) {
        console.error("dayglow:", error);
      } finally {
        running = null;
        if (!stopped) schedule();
      }
    })();
    return running;
  }

  const onVisibility = () => {
    if (!doc.hidden && due) tick();
  };
  doc?.addEventListener("visibilitychange", onVisibility);

  if (immediate) tick();
  else schedule();

  return {
    stop() {
      stopped = true;
      clearTimeout(timer);
      doc?.removeEventListener("visibilitychange", onVisibility);
    },
    runNow: tick,
  };
}

/** The date as YYYY-MM-DD in local time. */
export function dayKey(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Calls `onNewDay(date)` when the date changes: checked every half minute,
 * and whenever the tab comes back, since a laptop asleep at midnight misses
 * its timers.
 */
export function watchDay(onNewDay, { now = () => new Date(), document: doc = globalThis.document } = {}) {
  let current = dayKey(now());
  const check = () => {
    const today = now();
    if (dayKey(today) !== current) {
      current = dayKey(today);
      onNewDay(today);
    }
  };
  return repeat(check, 30 * 1000, { immediate: false, document: doc });
}
