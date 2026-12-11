import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { watchForUpdates } from "../../../src/core/updates.js";

const answer = (version) => vi.fn(async () => new Response(JSON.stringify({ version })));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("watchForUpdates", () => {
  it("reloads when a new version has been deployed", async () => {
    const reload = vi.fn();
    watchForUpdates({ version: "1.0.0", isBusy: () => false, fetch: answer("1.1.0"), reload, every: 1000 });
    await vi.advanceTimersByTimeAsync(1000);
    expect(reload).toHaveBeenCalled();
  });

  it("stays put when it's up to date", async () => {
    const reload = vi.fn();
    watchForUpdates({ version: "1.0.0", isBusy: () => false, fetch: answer("1.0.0"), reload, every: 1000 });
    await vi.advanceTimersByTimeAsync(3000);
    expect(reload).not.toHaveBeenCalled();
  });

  it("waits while you're in the middle of something", async () => {
    const reload = vi.fn();
    let busy = true;
    watchForUpdates({ version: "1.0.0", isBusy: () => busy, fetch: answer("1.1.0"), reload, every: 1000 });
    await vi.advanceTimersByTimeAsync(2000);
    expect(reload).not.toHaveBeenCalled();
    busy = false;
    await vi.advanceTimersByTimeAsync(1000);
    expect(reload).toHaveBeenCalled();
  });

  it("doesn't check in development", async () => {
    const fetch = answer("1.1.0");
    watchForUpdates({ version: "dev", isBusy: () => false, fetch, reload: vi.fn(), every: 1000 });
    await vi.advanceTimersByTimeAsync(3000);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("shrugs off being offline", async () => {
    const reload = vi.fn();
    const fetch = vi.fn().mockRejectedValue(new TypeError("offline"));
    watchForUpdates({ version: "1.0.0", isBusy: () => false, fetch, reload, every: 1000 });
    await vi.advanceTimersByTimeAsync(3000);
    expect(reload).not.toHaveBeenCalled();
  });
});
