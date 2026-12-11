# dayglow

A gorgeous, customisable dashboard in the colors of the day.

Every day has its own color, from [daily-color](https://www.druewilding.com/daily-color/), and dayglow is painted in it: a slowly drifting aurora of the day's color and the colors that go with it, with frosted-glass widgets on top. At midnight it all fades into the next day's colors.

Fancy another day's colors? Click the color at the top for a calendar of every day in its own color, or **🎲 Surprise me** for any day this century. dayglow keeps the day you picked until midnight, or until you go back to **Today**.

**[druewilding.com/dayglow](https://www.druewilding.com/dayglow/)**

![dayglow in dark mode, in the day's own green: a clock, the weather in Copenhagen with sunrise and sunset, the colors of the day, a calendar, pull requests, a count-up and a countdown to New Year, on frosted glass over a green and gold aurora.](docs/screenshot-dark.jpg)

![The same dashboard in light mode, in the pink of 15 December, picked from the color calendar.](docs/screenshot-light.jpg)

<sub>Dark in the day's own green, and light in the pink of another day, picked from the color calendar. The events and pull requests are made up.</sub>

## Widgets

- 🕰️ **Clock**: the time, here or anywhere, with digits or hands. Add a few for a world clock.
- ⛅ **Weather**: now, the next hours and the week ahead, from [Open-Meteo](https://open-meteo.com) (no account needed). For a city, or wherever the computer is.
- 📅 **Google Calendar**: what's on today and the next few days, with what's on now, what's next, and a button to join the call.
- 🐙 **GitHub pull requests**: yours, ones waiting for your review, a list of repositories, or any search, with their reviews and checks.
- ⏳ **Countdown**: to anything you're looking forward to, in days, hours, minutes and seconds, or in sleeps.
- 🎂 **Count up**: how long since a date, in years, months, weeks and days, to far too many decimal places, like [howoldami](https://www.druewilding.com/howoldami/).
- 🎨 **Colors of the day**: today's color and the ones that go with it. Click one to copy it.

Add as many as you like, of each. **Edit** lets you drag them by their heading, resize them from their corner, or move them with the arrow keys (shift + arrow keys to resize). Everything refreshes on its own and rests while the tab is hidden.

## Your data stays in your browser

There's no server and no account. Your setup, tokens and all, is kept in your browser's `localStorage`, so a work computer and a home computer each have their own dashboard. To copy one to another computer, use **Settings → Backup → Export**, then **Import** on the other. Tokens and the Google client ID are left out of exports unless you tick the box.

The only places dayglow talks to are the ones your widgets need: Open-Meteo for the weather, GitHub for pull requests, and Google for your calendar.

## Connecting

### GitHub

Make a [fine-grained token](https://github.com/settings/personal-access-tokens/new) with read-only access to **Pull requests** (and **Metadata**) for the repositories you want to see, and paste it into **Settings → Connections**. If an organization doesn't allow fine-grained tokens, a [classic token](https://github.com/settings/tokens/new?scopes=repo&description=dayglow) with the `repo` scope works too.

### Google Calendar

Google needs to know dayglow is allowed to ask. Once:

1. In [Google Cloud](https://console.cloud.google.com/), make a project (or use one you have) and turn on the **Google Calendar API**.
2. Set up the **OAuth consent screen**: an External app in testing is fine, with yourself as a test user.
3. Under **Credentials**, create an **OAuth client ID** of type **Web application**, with `https://www.druewilding.com` (and `http://localhost:6871` for development) as **authorized JavaScript origins**.
4. Paste the client ID into **Settings → Connections**, and **Connect Google**.

dayglow only asks to read calendars. Google's sign-in from a page like this lasts an hour; after that the calendar keeps showing what it had, and offers to reconnect.

A work Google account's admin may not allow apps like this. If so, a personal account still works.

## Development

```sh
npm install
npm run dev          # http://localhost:6871, reloads as you edit
npm test             # unit tests (Vitest)
npm run test:e2e     # in a real browser (Playwright), against the built site
npm run lint         # ESLint, fixing what it can
npm run format       # Prettier
npm run build        # the site, in dist/
npm run screenshots  # the README's screenshots, in docs/, with made-up data
```

The first time, `npx playwright install chromium` gets the browser for the end-to-end tests.

To see another day's colors, add `?date=2026-06-21` to the address, or `?date=yesterday`, `?date=tomorrow` or `?date=random`. The words move on at midnight, so `?date=tomorrow` is always tomorrow.

### How it fits together

```
src/
  main.js          starts it all
  app.js           puts the store, theme, header, board and dialogs together
  core/            no pages here: plain logic, easy to test
    widget.js      defineWidget(), and what a widget can be
    grid.js        the layout: moving, resizing, pushing out of the way
    store.js       the setup in localStorage, export and import
    theme.js       every color, from the day's color
    scheduler.js   timers that rest while the tab is hidden, and midnight
    google.js      Google sign-in, in the browser
  ui/              the page: cards, the board, the settings forms, dialogs
  widgets/         one folder per widget
  styles/app.css   the look
test/
  unit/            Vitest, folders as in src/
  e2e/             Playwright
  fixtures/        stand-ins for Open-Meteo, GitHub and Google
```

Buttons, forms and dialogs come from [klods](https://www.druewilding.com/klods/), with its colors set from the day's.

## Making a widget

A widget is a folder in `src/widgets/` with an `index.js` that exports a `defineWidget({ … })`. That's all: it shows up in **Add a widget** by itself, and the contract tests in `test/unit/widgets/widgets.test.js` check it straight away.

```js
// src/widgets/quote/index.js
import "./quote.css";

import { el } from "klods-js";

import { defineWidget, NeedsSetup } from "../../core/widget.js";

export default defineWidget({
  type: "quote", // stored in setups, so never rename it
  name: "Quote of the day",
  description: "Something to think about, from a feed of your choice.",
  icon: "💬",
  size: { w: 4, h: 3, minW: 3, minH: 2 }, // in grid cells, of 12 columns
  refreshEvery: 60 * 60 * 1000, // how often load() runs
  settings: [
    { key: "url", label: "Feed", type: "text", required: true },
    { key: "italic", label: "In italics", type: "toggle", default: true },
  ],

  // Fetches what the card shows. Throw NeedsSetup or NeedsConnection and the
  // card offers to fix it; any other error offers to try again.
  async load({ settings, fetchJson, signal }) {
    if (!settings.url) throw new NeedsSetup("Which feed?");
    return fetchJson(settings.url, { signal });
  },

  // Draws it, after each load (and every tickEvery ms, if set).
  render(root, { settings, data, now, size, theme, locale }) {
    root.replaceChildren(
      el("blockquote", { class: ["quote", settings.italic && "quote--italic"] }, data.text).render()
    );
  },
});
```

- **Settings** can be `text`, `number`, `select` (with `options`), `toggle`, `date`, `datetime`, `timezone`, `location` (a place, searched for or where the computer is), `multiselect` (with `options`, or a function that loads them), or `secret` (kept out of exports). `showIf: (settings) => …` shows one only when it matters.
- **`needs: ["github"]` or `["google"]`** marks a widget that uses a connection. `load()` gets `connections` (the GitHub token) and `google` (`getToken()`) to use it.
- **`tickEvery`** redraws without loading, for clocks and countdowns. Update the page in place there, rather than drawing it all again every second.
- **Colors** come from the theme: use `var(--card-accent)` (each card gets one of the day's colors), `var(--dg-text)`, `var(--dg-muted)`, `var(--dg-faint)`, `var(--dg-success)`, `--dg-warning`, `--dg-danger`. They're all checked for contrast on every day of the year.
- **Size**: the card's body is a size container, so `cqw`, `cqh` and `@container` queries let the widget show more when it's bigger.

Put its tests in `test/unit/widgets/<type>/`, and a stand-in for any service it uses in `test/fixtures/`.

## Releasing

Commits follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `chore:` …). Release please runs when you ask it to (**Actions → Release please → Run workflow**). It opens a pull request with the next version and changelog. Merging it runs release please again by itself: it makes the release, and deploy please puts that release on GitHub Pages. Open dashboards notice within the hour and reload themselves. Update please keeps the dependencies up to date once a month.

### Setting up the repo

Once, on GitHub, before the first release:

1. **Settings → Secrets and variables → Actions**: add `RELEASE_PLEASE_TOKEN` and `UPDATE_PLEASE_TOKEN`. They're personal access tokens, so the releases and pull requests they make start the other workflows, which GitHub's own token can't do.
2. **Settings → Pages**: set **Source** to **GitHub Actions**.
3. **Settings → Environments → github-pages → Deployment branches and tags**: add a rule for the **Tag** `v*`. Releases are deployed from their tags, like `v1.0.0`, and the environment only lets `main` deploy until then.
