import { afterEach, describe, expect, it, vi } from "vitest";

import { CALENDAR_SCOPE, createGoogleAuth, GOOGLE_TOKEN_KEY } from "../../../src/core/google.js";

function memoryStorage() {
  const items = new Map();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
  };
}

/** A stand-in for Google Identity Services, which answers with `result`. */
function fakeGoogle(result) {
  const revoke = vi.fn();
  const requests = [];
  globalThis.google = {
    accounts: {
      oauth2: {
        revoke,
        initTokenClient: (config) => ({
          requestAccessToken: (options) => {
            requests.push({ config, options });
            setTimeout(() => config.callback(result));
          },
        }),
      },
    },
  };
  return { revoke, requests };
}

afterEach(() => {
  delete globalThis.google;
});

describe("createGoogleAuth", () => {
  it("has no token to begin with", () => {
    const auth = createGoogleAuth({ storage: memoryStorage(), load: async () => {} });
    expect(auth.getToken()).toBeNull();
    expect(auth.hasConnected()).toBe(false);
  });

  it("asks Google for a read-only calendar token, and keeps it until it runs out", async () => {
    const storage = memoryStorage();
    let now = 1_000_000;
    const { requests } = fakeGoogle({ access_token: "ya29.token", expires_in: 3599 });
    const auth = createGoogleAuth({ storage, now: () => now, load: async () => {} });
    const changed = vi.fn();
    auth.onChange(changed);

    expect(await auth.connect("client-id")).toBe("ya29.token");
    expect(requests[0].config).toMatchObject({ client_id: "client-id", scope: CALENDAR_SCOPE });
    expect(requests[0].options).toEqual({ prompt: "consent" });
    expect(auth.getToken()).toBe("ya29.token");
    expect(changed).toHaveBeenCalled();

    now += 3599 * 1000 - 30 * 1000;
    expect(auth.getToken()).toBeNull();
    expect(auth.hasConnected()).toBe(true);
  });

  it("doesn't ask for consent again when reconnecting", async () => {
    const storage = memoryStorage();
    storage.setItem(GOOGLE_TOKEN_KEY, JSON.stringify({ accessToken: "old", expiresAt: 0 }));
    const { requests } = fakeGoogle({ access_token: "new", expires_in: 3600 });
    await createGoogleAuth({ storage, load: async () => {} }).connect("client-id");
    expect(requests[0].options).toEqual({ prompt: "" });
  });

  it("passes on Google's refusals", async () => {
    fakeGoogle({ error: "access_denied", error_description: "The user said no" });
    const auth = createGoogleAuth({ storage: memoryStorage(), load: async () => {} });
    await expect(auth.connect("client-id")).rejects.toThrow("The user said no");
  });

  it("needs a client ID", async () => {
    const auth = createGoogleAuth({ storage: memoryStorage(), load: async () => {} });
    await expect(auth.connect("")).rejects.toThrow(/client ID/);
  });

  it("forgets the token on disconnecting, and tells Google", async () => {
    const storage = memoryStorage();
    const { revoke } = fakeGoogle({ access_token: "ya29.token", expires_in: 3600 });
    const auth = createGoogleAuth({ storage, load: async () => {} });
    await auth.connect("client-id");
    auth.disconnect();
    expect(auth.getToken()).toBeNull();
    expect(auth.hasConnected()).toBe(false);
    expect(revoke).toHaveBeenCalledWith("ya29.token");
  });

  it("can be told a token stopped working early", async () => {
    fakeGoogle({ access_token: "ya29.token", expires_in: 3600 });
    const auth = createGoogleAuth({ storage: memoryStorage(), load: async () => {} });
    await auth.connect("client-id");
    auth.expire();
    expect(auth.getToken()).toBeNull();
    expect(auth.hasConnected()).toBe(true);
  });
});
