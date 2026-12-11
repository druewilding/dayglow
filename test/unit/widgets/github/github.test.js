import { describe, expect, it, vi } from "vitest";

import { HttpError } from "../../../../src/core/http.js";
import { NeedsConnection, NeedsSetup } from "../../../../src/core/widget.js";
import github from "../../../../src/widgets/github/index.js";
import { loadPulls, parsePulls, parseRepos, PULLS_QUERY, searchQuery } from "../../../../src/widgets/github/pulls.js";
import pullsFixture from "../../../fixtures/github-pulls.json";

describe("searchQuery", () => {
  it.each([
    [{ show: "mine" }, "is:pr is:open archived:false author:@me"],
    [{ show: "review" }, "is:pr is:open archived:false review-requested:@me"],
    [{ show: "involved" }, "is:pr is:open archived:false involves:@me"],
    [
      { show: "repos", repos: "druewilding/dayglow, https://github.com/druewilding/klods" },
      "is:pr is:open archived:false repo:druewilding/dayglow repo:druewilding/klods",
    ],
    [{ show: "query", query: "is:open label:bug" }, "is:pr is:open label:bug"],
    [{ show: "query", query: "is:pr author:someone" }, "is:pr author:someone"],
  ])("searches for %j", (settings, query) => {
    expect(searchQuery(settings)).toBe(query);
  });

  it("asks for repositories or a search when they're missing", () => {
    expect(() => searchQuery({ show: "repos", repos: "" })).toThrow(NeedsSetup);
    expect(() => searchQuery({ show: "query", query: " " })).toThrow(NeedsSetup);
  });
});

describe("parseRepos", () => {
  it("splits on commas, spaces and new lines", () => {
    expect(parseRepos("a/b,c/d\ne.f/g-h")).toEqual(["a/b", "c/d", "e.f/g-h"]);
  });

  it("points at ones that don't look right", () => {
    expect(() => parseRepos("a/b, nope")).toThrow('"nope" doesn\'t look like owner/name.');
  });
});

describe("parsePulls", () => {
  it("reads pull requests with their reviews and checks", () => {
    const { total, pulls } = parsePulls(pullsFixture);
    expect(total).toBe(4);
    expect(pulls[0]).toEqual({
      number: 42,
      title: "Add a world clock widget",
      url: "https://github.com/druewilding/dayglow/pull/42",
      draft: false,
      updatedAt: new Date("2026-12-11T12:30:00Z"),
      review: "APPROVED",
      repo: "druewilding/dayglow",
      author: "druewilding",
      avatar: "",
      checks: "SUCCESS",
    });
  });

  it("skips results that aren't pull requests", () => {
    expect(parsePulls({ data: { search: { issueCount: 1, nodes: [{}] } } }).pulls).toEqual([]);
  });
});

describe("loadPulls", () => {
  const connections = (token) => ({ github: { token } });

  it("needs a token", async () => {
    await expect(
      loadPulls({ show: "mine" }, { connections: connections(""), fetchJson: vi.fn() })
    ).rejects.toBeInstanceOf(NeedsConnection);
  });

  it("asks GitHub's GraphQL API, with the token", async () => {
    const fetchJson = vi.fn().mockResolvedValue(pullsFixture);
    const result = await loadPulls({ show: "review", limit: 99 }, { connections: connections("ghp_x"), fetchJson });
    const [url, options] = fetchJson.mock.calls[0];
    expect(url).toBe("https://api.github.com/graphql");
    expect(options.headers).toEqual({ Authorization: "Bearer ghp_x" });
    expect(options.body).toEqual({
      query: PULLS_QUERY,
      variables: { search: "is:pr is:open archived:false review-requested:@me", first: 50 },
    });
    expect(result.pulls).toHaveLength(3);
  });

  it("asks for a new token when GitHub refuses it", async () => {
    const fetchJson = vi.fn().mockRejectedValue(new HttpError(401, "Bad credentials"));
    await expect(loadPulls({ show: "mine" }, { connections: connections("old"), fetchJson })).rejects.toMatchObject({
      service: "github",
    });
  });

  it("passes on GitHub's own errors", async () => {
    const fetchJson = vi.fn().mockResolvedValue({ errors: [{ message: "Something about the query" }] });
    await expect(loadPulls({ show: "mine" }, { connections: connections("x"), fetchJson })).rejects.toThrow(
      "Something about the query"
    );
  });
});

describe("the pull requests card", () => {
  it("lists them with their reviews and checks", () => {
    const root = document.createElement("div");
    github.render(root, { data: parsePulls(pullsFixture), now: new Date("2026-12-11T14:00:00Z"), locale: "en-GB" });
    const rows = root.querySelectorAll(".gh__pull");
    expect(rows).toHaveLength(3);
    expect(rows[0].querySelector(".gh__title").href).toBe("https://github.com/druewilding/dayglow/pull/42");
    expect(rows[0].querySelector(".gh__meta").textContent).toBe("druewilding/dayglow#42 · 2 hr ago");
    expect(rows[0].querySelector(".gh__pill--success").textContent).toBe("Approved");
    expect(rows[0].querySelector(".gh__checks--success").getAttribute("aria-label")).toBe("Checks passed");
    expect(rows[1].querySelector(".gh__pill--danger").textContent).toBe("Changes requested");
    expect(rows[2].textContent).toContain("Draft");
    expect(root.querySelector(".gh__more").textContent).toBe("and 1 more");
  });

  it("celebrates when there are none", () => {
    const root = document.createElement("div");
    github.render(root, { data: { total: 0, pulls: [] }, now: new Date(), locale: "en-GB" });
    expect(root.textContent).toContain("No open pull requests");
  });

  it("is named after what it shows", () => {
    expect(github.title({ show: "review" })).toBe("Waiting for my review");
    expect(github.title({ show: "review", title: "Reviews" })).toBe("Reviews");
  });
});
