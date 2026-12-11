/** An HTTP error, with the status, so widgets can tell "log in again" from "try later". */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

/**
 * fetch() for JSON APIs: sends and reads JSON, and turns failures into
 * HttpErrors with a message worth showing on a card.
 */
export async function fetchJson(
  url,
  { method = "GET", headers = {}, body, signal, fetch: doFetch = globalThis.fetch } = {}
) {
  let response;
  try {
    response = await doFetch(url, {
      method,
      signal,
      headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new HttpError(0, "Couldn't reach the internet. Trying again soon.");
  }
  if (!response.ok) {
    let detail = "";
    try {
      const data = await response.json();
      detail = data?.message ?? data?.error?.message ?? data?.reason ?? "";
    } catch {
      // No JSON in the error: the status says enough
    }
    throw new HttpError(response.status, detail || `The server said ${response.status}.`);
  }
  return response.json();
}
