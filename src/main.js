import "@fontsource-variable/inter";
import "@fontsource-variable/bricolage-grotesque";
import "klods-css";
import "./styles/app.css";

import { createApp } from "./app.js";
import { dayFromAddress } from "./core/days.js";
import { createGoogleAuth } from "./core/google.js";
import { watchForUpdates } from "./core/updates.js";
import { widgets } from "./widgets/index.js";

const themeDay = dayFromAddress(new URLSearchParams(location.search).get("date")) ?? undefined;

const app = createApp({
  root: document.getElementById("app"),
  storage: localStorage,
  registry: widgets,
  google: createGoogleAuth({ storage: localStorage }),
  themeDay,
});

watchForUpdates({ version: import.meta.env.VITE_APP_VERSION, isBusy: app.isBusy });
