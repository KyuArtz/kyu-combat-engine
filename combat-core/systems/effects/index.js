const { createEffectRegistry } = require("./registry.js");
const { createDefaultEffectHandlers } = require("./defaultHandlers.js");

function createDefaultEffectRegistry(context, extensions = {}) {
  const registry = createEffectRegistry();
  const handlers = createDefaultEffectHandlers(context);
  for (const [type, definition] of Object.entries(handlers)) registry.register(type, definition);
  for (const [type, definition] of Object.entries(extensions)) registry.register(type, definition);
  return registry;
}

module.exports = { createEffectRegistry, createDefaultEffectRegistry };
