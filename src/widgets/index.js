// Every widget, found automatically: each folder in src/widgets with an
// index.js whose default export is a defineWidget({ … }). Adding a folder is
// all it takes for a new widget to show up in the "Add a widget" gallery.

import { createRegistry } from "../core/registry.js";

const modules = import.meta.glob("./*/index.js", { eager: true });

export const widgets = createRegistry(Object.values(modules).map((module) => module.default));
