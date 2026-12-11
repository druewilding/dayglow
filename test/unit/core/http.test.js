import { describe, expect, it, vi } from "vitest";

import { fetchJson, HttpError } from "../../../src/core/http.js";

const respond = (status, body) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe("fetchJson", () => {
  it("reads JSON", async () => {
    const fetch = respond(200, { hello: "world" });
    expect(await fetchJson("https://example.com", { fetch })).toEqual({ hello: "world" });
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: "GET", headers: { Accept: "application/json" } });
  });

  it("sends JSON", async () => {
    const fetch = respond(200, {});
    await fetchJson("https://example.com", {
      method: "POST",
      body: { a: 1 },
      headers: { Authorization: "Bearer x" },
      fetch,
    });
    const [, options] = fetch.mock.calls[0];
    expect(options.body).toBe('{"a":1}');
    expect(options.headers).toMatchObject({ "Content-Type": "application/json", Authorization: "Bearer x" });
  });

  it("turns failures into HttpErrors with the server's message", async () => {
    const error = await fetchJson("https://example.com", { fetch: respond(401, { message: "Bad credentials" }) }).catch(
      (e) => e
    );
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({ status: 401, message: "Bad credentials" });
  });

  it("reads Google's way of giving errors too", async () => {
    const error = await fetchJson("https://example.com", {
      fetch: respond(403, { error: { message: "Quota" } }),
    }).catch((e) => e);
    expect(error.message).toBe("Quota");
  });

  it("says the status when there's no message", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response("oops", { status: 500 }));
    await expect(fetchJson("https://example.com", { fetch })).rejects.toThrow("The server said 500.");
  });

  it("explains being offline", async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(fetchJson("https://example.com", { fetch })).rejects.toMatchObject({ status: 0, message: /internet/ });
  });

  it("lets a cancelled request stay cancelled", async () => {
    const fetch = vi.fn().mockRejectedValue(new DOMException("Aborted", "AbortError"));
    await expect(fetchJson("https://example.com", { fetch })).rejects.toMatchObject({ name: "AbortError" });
  });
});
