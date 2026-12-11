// Signing in to Google from the browser, with Google Identity Services. No
// server is involved: Google hands this page a read-only access token, which
// is kept in this browser's localStorage until it runs out (after an hour).
// Then the calendar keeps showing what it last had, and offers to reconnect.

export const GOOGLE_TOKEN_KEY = "dayglow:google-token";
export const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.readonly";
const SCRIPT_URL = "https://accounts.google.com/gsi/client";
const EARLY = 60 * 1000;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (globalThis.google?.accounts?.oauth2) return resolve();
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Couldn't load Google's sign-in. Is something blocking it?"));
    document.head.append(script);
  });
}

/**
 * @param {object} options
 * @param {Storage} options.storage
 * @param {() => number} [options.now]
 * @param {(src: string) => Promise<void>} [options.load] - Loads Google's script (swapped out in tests)
 */
export function createGoogleAuth({ storage, now = () => Date.now(), load = loadScript }) {
  const listeners = new Set();

  const read = () => {
    try {
      return JSON.parse(storage.getItem(GOOGLE_TOKEN_KEY)) ?? null;
    } catch {
      return null;
    }
  };

  const auth = {
    /** The access token, if there's one that hasn't run out. */
    getToken() {
      const saved = read();
      return saved && saved.expiresAt - EARLY > now() ? saved.accessToken : null;
    },

    /** Was there ever a token here? Tells "connect" from "reconnect". */
    hasConnected: () => read() !== null,

    /**
     * Asks Google for a token. Opens Google's window, so only call it from a
     * click: browsers block windows that open on their own.
     */
    async connect(clientId) {
      if (!clientId) throw new Error("Add your Google client ID in Settings → Connections first.");
      await load(SCRIPT_URL);
      const saved = read();
      const response = await new Promise((resolve, reject) => {
        const client = globalThis.google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: CALENDAR_SCOPE,
          callback: (result) =>
            result.error ? reject(new Error(result.error_description || result.error)) : resolve(result),
          error_callback: (error) => reject(new Error(error.message || "Google sign-in was closed.")),
        });
        client.requestAccessToken({ prompt: saved ? "" : "consent" });
      });
      storage.setItem(
        GOOGLE_TOKEN_KEY,
        JSON.stringify({
          accessToken: response.access_token,
          expiresAt: now() + Number(response.expires_in) * 1000,
        })
      );
      listeners.forEach((listener) => listener());
      return response.access_token;
    },

    /** Forgets the token, and tells Google to as well. */
    disconnect() {
      const saved = read();
      storage.removeItem(GOOGLE_TOKEN_KEY);
      if (saved?.accessToken) globalThis.google?.accounts?.oauth2?.revoke?.(saved.accessToken);
      listeners.forEach((listener) => listener());
    },

    /** The token stopped working early (e.g. access was taken away). */
    expire() {
      const saved = read();
      if (saved) storage.setItem(GOOGLE_TOKEN_KEY, JSON.stringify({ ...saved, expiresAt: 0 }));
    },

    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return auth;
}
