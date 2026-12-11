// A dashboard can stay open for weeks. Every so often it checks whether a new
// release has been deployed, and if so reloads itself, when nobody's in the
// middle of changing anything.

import { repeat } from "./scheduler.js";

export function watchForUpdates({
  version,
  isBusy,
  url = "./version.json",
  every = 60 * 60 * 1000,
  fetch: doFetch = globalThis.fetch,
  reload = () => location.reload(),
}) {
  return repeat(
    async () => {
      if (!version || version === "dev") return;
      try {
        const response = await doFetch(`${url}?t=${Date.now()}`, { cache: "no-store" });
        if (!response.ok) return;
        const latest = (await response.json()).version;
        if (latest && latest !== version && !isBusy()) reload();
      } catch {
        // Offline, or the file isn't there: try again later
      }
    },
    every,
    { immediate: false }
  );
}
