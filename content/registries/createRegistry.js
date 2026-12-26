"use strict";

// Generic content registry helper. Kept outside Combat Core because these
// registries store authored definitions; combat-core owns runtime handler
// registries, not global content catalogs.
function createRegistry(kind) {
  const data = {};
  const reserved = new Set(["register", "unregister"]);
  Object.defineProperty(data, "register", {
    enumerable: false,
    value(id, definition) {
      if (typeof id !== "string" || !id.trim()) throw new TypeError(`${kind} id must be a non-empty string.`);
      if (reserved.has(id)) throw new TypeError(`"${id}" is a reserved ${kind} id.`);
      if (Object.hasOwn(data, id)) throw new Error(`${kind} "${id}" is already registered.`);
      if (!definition || typeof definition !== "object") throw new TypeError(`${kind} "${id}" needs a definition object.`);
      data[id] = definition;
      return data;
    },
  });
  Object.defineProperty(data, "unregister", {
    enumerable: false,
    value(id) {
      return delete data[id];
    },
  });
  return data;
}

module.exports = { createRegistry };
