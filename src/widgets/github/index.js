import "./github.css";

import { el } from "klods-js";

import { relativeTime } from "../../core/format.js";
import { defineWidget } from "../../core/widget.js";
import { loadPulls, SHOW } from "./pulls.js";

const CHECKS = {
  SUCCESS: { tone: "success", label: "Checks passed" },
  FAILURE: { tone: "danger", label: "Checks failed" },
  ERROR: { tone: "danger", label: "Checks errored" },
  PENDING: { tone: "warning", label: "Checks running" },
  EXPECTED: { tone: "warning", label: "Checks waiting" },
};

const REVIEWS = {
  APPROVED: { tone: "success", label: "Approved" },
  CHANGES_REQUESTED: { tone: "danger", label: "Changes requested" },
  REVIEW_REQUIRED: { tone: "muted", label: "Needs review" },
};

function pill(tone, text) {
  return el("span", { class: ["gh__pill", `gh__pill--${tone}`] }, text);
}

function pullRow(pull, now, locale) {
  const checks = CHECKS[pull.checks];
  const review = REVIEWS[pull.review];
  return el("li", { class: "gh__pull" }, [
    pull.avatar
      ? el("img", { class: "gh__avatar", src: pull.avatar, alt: pull.author, width: 28, height: 28, loading: "lazy" })
      : el("span", { class: "gh__avatar" }),
    el("div", { class: "gh__body" }, [
      el("a", { class: "gh__title", href: pull.url, target: "_blank", rel: "noreferrer" }, pull.title),
      el("div", { class: "gh__meta" }, [
        el("span", {}, `${pull.repo}#${pull.number}`),
        " · ",
        el("span", {}, relativeTime(pull.updatedAt, now, locale)),
      ]),
      el("div", { class: "gh__pills" }, [
        pull.draft ? pill("muted", "Draft") : null,
        review ? pill(review.tone, review.label) : null,
      ]),
    ]),
    checks
      ? el("span", {
          class: ["gh__checks", `gh__checks--${checks.tone}`],
          title: checks.label,
          role: "img",
          "aria-label": checks.label,
        })
      : null,
  ]);
}

export default defineWidget({
  type: "github",
  name: "GitHub pull requests",
  description: "Open pull requests, with their reviews and checks: yours, ones waiting for you, or any search.",
  icon: "🐙",
  size: { w: 5, h: 6, minW: 3, minH: 3 },
  needs: ["github"],
  refreshEvery: 5 * 60 * 1000,
  tickEvery: 60 * 1000,
  settings: [
    { key: "show", label: "Show", type: "select", default: "mine", options: SHOW },
    {
      key: "repos",
      label: "Repositories",
      type: "text",
      placeholder: "druewilding/dayglow, druewilding/daily-color",
      help: "owner/name, separated by commas",
      showIf: (settings) => settings.show === "repos",
    },
    {
      key: "query",
      label: "Search",
      type: "text",
      placeholder: "is:pr is:open label:bug org:my-company",
      help: "Any GitHub search for pull requests",
      showIf: (settings) => settings.show === "query",
    },
    { key: "title", label: "Name", type: "text", help: "Leave empty to name it after what it shows" },
    { key: "limit", label: "How many", type: "number", default: 10, min: 1, max: 50 },
  ],
  title: (settings) =>
    settings.title || SHOW.find((option) => option.value === settings.show)?.label || "Pull requests",
  load: ({ settings, ...context }) => loadPulls(settings, context),
  render(root, { data, now, locale }) {
    if (!data) return;
    root.replaceChildren(
      data.pulls.length
        ? el("div", { class: "gh" }, [
            el(
              "ol",
              { class: "gh__pulls" },
              data.pulls.map((pull) => pullRow(pull, now, locale))
            ),
            data.total > data.pulls.length
              ? el("p", { class: "gh__more" }, `and ${data.total - data.pulls.length} more`)
              : null,
          ]).render()
        : el("div", { class: "gh gh--empty" }, [
            el("span", { class: "gh__party" }, "🎉"),
            el("p", {}, "No open pull requests"),
          ]).render()
    );
  },
});
