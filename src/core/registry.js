/**
 * A list of widget definitions, looked up by type.
 *
 * @param {Array<ReturnType<import("./widget.js").defineWidget>>} definitions
 */
export function createRegistry(definitions) {
  const byType = new Map();
  for (const definition of definitions) {
    if (byType.has(definition.type)) throw new Error(`Two widgets have the type "${definition.type}"`);
    byType.set(definition.type, definition);
  }
  return {
    get: (type) => byType.get(type),
    has: (type) => byType.has(type),
    list: () => [...byType.values()].sort((a, b) => a.name.localeCompare(b.name, "en")),
  };
}
