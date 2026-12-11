// Pull requests from GitHub's GraphQL API, which gives each one's review and
// checks in a single request. Needs a token (Settings → Connections).

import { HttpError } from "../../core/http.js";
import { NeedsConnection, NeedsSetup } from "../../core/widget.js";

export const SHOW = [
  { value: "mine", label: "Opened by me" },
  { value: "review", label: "Waiting for my review" },
  { value: "involved", label: "Involving me" },
  { value: "repos", label: "Open in these repositories" },
  { value: "query", label: "A search of my own" },
];

const REPO = /^[\w.-]+\/[\w.-]+$/;

/** Splits "a/b, c/d" (or one a line) into repositories, and complains about any that don't look right. */
export function parseRepos(text = "") {
  const repos = text
    .split(/[\s,]+/)
    .map((repo) => repo.trim().replace(/^https:\/\/github\.com\//, ""))
    .filter(Boolean);
  const bad = repos.find((repo) => !REPO.test(repo));
  if (bad) throw new NeedsSetup(`"${bad}" doesn't look like owner/name.`);
  return repos;
}

/** The GitHub search for the card's settings. */
export function searchQuery({ show, repos, query }) {
  const base = "is:pr is:open archived:false";
  switch (show) {
    case "review":
      return `${base} review-requested:@me`;
    case "involved":
      return `${base} involves:@me`;
    case "repos": {
      const list = parseRepos(repos);
      if (!list.length) throw new NeedsSetup("Which repositories? Add them in this card's settings.");
      return `${base} ${list.map((repo) => `repo:${repo}`).join(" ")}`;
    }
    case "query":
      if (!query?.trim()) throw new NeedsSetup("Write a search in this card's settings.");
      return /\bis:pr\b/.test(query) ? query.trim() : `is:pr ${query.trim()}`;
    default:
      return `${base} author:@me`;
  }
}

export const PULLS_QUERY = `query ($search: String!, $first: Int!) {
  search(query: $search, type: ISSUE, first: $first) {
    issueCount
    nodes {
      ... on PullRequest {
        number
        title
        url
        isDraft
        updatedAt
        reviewDecision
        repository { nameWithOwner }
        author { login avatarUrl(size: 64) }
        commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
      }
    }
  }
}`;

/** The pull requests in a GraphQL response, as the card shows them. */
export function parsePulls(response) {
  const search = response?.data?.search;
  return {
    total: search?.issueCount ?? 0,
    pulls: (search?.nodes ?? [])
      .filter((node) => node?.number)
      .map((node) => ({
        number: node.number,
        title: node.title,
        url: node.url,
        draft: node.isDraft,
        updatedAt: new Date(node.updatedAt),
        review: node.reviewDecision ?? null,
        repo: node.repository?.nameWithOwner ?? "",
        author: node.author?.login ?? "ghost",
        avatar: node.author?.avatarUrl ?? "",
        checks: node.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state ?? null,
      })),
  };
}

export async function loadPulls(settings, { connections, fetchJson, signal }) {
  const token = connections.github.token;
  if (!token) throw new NeedsConnection("github", "Add a GitHub token in Settings → Connections to see pull requests.");
  const search = searchQuery(settings);
  let response;
  try {
    response = await fetchJson("https://api.github.com/graphql", {
      method: "POST",
      signal,
      headers: { Authorization: `Bearer ${token}` },
      body: {
        query: PULLS_QUERY,
        variables: { search, first: Math.min(Math.max(Number(settings.limit) || 10, 1), 50) },
      },
    });
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) {
      throw new NeedsConnection(
        "github",
        "GitHub didn't accept the token. It may have run out: make a new one in Settings → Connections."
      );
    }
    throw error;
  }
  if (response.errors?.length) throw new Error(response.errors[0].message);
  return parsePulls(response);
}
