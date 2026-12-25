// Default placeholder passive: no stat changes, it only announces itself at battle start.
// Copy and edit this when giving a character or enemy a real passive.
module.exports = {
  id: "placeholderPassive",
  name: "Placeholder Passive",
  description: "No effect yet.",
  statMods: [],
  events: { battleStart: [{ handler: "announcePassive" }] },
};
