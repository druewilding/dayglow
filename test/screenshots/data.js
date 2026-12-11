// Made-up calendar events and pull requests for the README's screenshots:
// nobody real, nothing private. The time is fixed at Friday 11 December
// 2026, 14:20, so "now" falls in the middle of the design review.

export const NOW = new Date("2026-12-11T14:20:00+01:00");

const at = (day, time) => ({ dateTime: `2026-12-${day}T${time}:00+01:00` });

export const events = {
  items: [
    { id: "1", summary: "Stand-up", start: at(11, "09:30"), end: at(11, "09:45") },
    { id: "2", summary: "Lunch with Robin", start: at(11, "12:00"), end: at(11, "12:45"), location: "Torvehallerne" },
    {
      id: "3",
      summary: "Design review",
      start: at(11, "14:00"),
      end: at(11, "15:00"),
      location: "Room 3",
      hangoutLink: "https://meet.google.com/abc-defg-hij",
    },
    { id: "4", summary: "1:1 with Sam", start: at(11, "15:30"), end: at(11, "16:00") },
    { id: "5", summary: "Julefrokost 🎄", start: { date: "2026-12-12" }, end: { date: "2026-12-13" } },
    { id: "6", summary: "Climbing 🧗", start: at(12, "10:00"), end: at(12, "12:00"), location: "Boulders" },
    { id: "7", summary: "Brunch at Mika's", start: at(13, "11:00"), end: at(13, "13:00") },
  ],
};

const pull = (number, title, repo, author, updatedAt, { draft = false, review = null, checks = null } = {}) => ({
  number,
  title,
  url: `https://github.com/${repo}/pull/${number}`,
  isDraft: draft,
  updatedAt,
  reviewDecision: review,
  repository: { nameWithOwner: repo },
  author: { login: author, avatarUrl: `https://avatars.githubusercontent.com/${author}` },
  commits: { nodes: [{ commit: { statusCheckRollup: checks && { state: checks } } }] },
});

export const pulls = {
  data: {
    search: {
      issueCount: 5,
      nodes: [
        pull(128, "Add a world clock widget", "acme/dashboard", "robin-k", "2026-12-11T13:05:00Z", {
          review: "APPROVED",
          checks: "SUCCESS",
        }),
        pull(77, "Translate the onboarding into Danish", "acme/app", "mika-j", "2026-12-11T11:10:00Z", {
          review: "CHANGES_REQUESTED",
          checks: "SUCCESS",
        }),
        pull(431, "Fix the flaky login test", "acme/api", "sam-lee", "2026-12-11T10:40:00Z", {
          review: "REVIEW_REQUIRED",
          checks: "PENDING",
        }),
        pull(902, "Upgrade to Vite 8", "acme/web", "alex-p", "2026-12-10T16:20:00Z", { checks: "FAILURE" }),
        pull(899, "Dark mode for the settings page", "acme/web", "noor-a", "2026-12-08T09:00:00Z", {
          draft: true,
          checks: "SUCCESS",
        }),
      ],
    },
  },
};

const AVATAR_COLORS = ["#ff8fab", "#ffd166", "#06d6a0", "#4cc9f0", "#b8a1ff"];

/** A round picture with someone's initials, instead of a real avatar. */
export function avatar(login) {
  const initials = login
    .split(/[-_]/)
    .map((part) => part[0].toUpperCase())
    .join("")
    .slice(0, 2);
  const color = AVATAR_COLORS[[...login].reduce((sum, char) => sum + char.charCodeAt(0), 0) % AVATAR_COLORS.length];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${color}"/><text x="32" y="41" text-anchor="middle" font-family="sans-serif" font-size="26" font-weight="700" fill="#1a1a2e">${initials}</text></svg>`;
}
