// Declarative passive event registry. Character data names a registered handler;
// the lifecycle runtime only emits events and never branches on character IDs.
const pct = (value, percent) => Math.floor((value * percent) / 100);

const SUPPORTED_PASSIVE_EVENTS = Object.freeze([
  "battleStart", "turnStart", "turnEnd", "damageTaken", "damageDealt", "allyDamageTaken", "allyDamageDealt", "evade", "attackMissed", "skillStarted", "skillUsed", "allySkillUsed", "summonDestroyed", "roundStart", "unitDefeated", "enemyLostTurn",
]);


function createPassiveRegistry(context) {
  const { addStatus, addShield, alive, state, makeActor, say } = context;
  const handlers = {
    announcePassive(actor, event, subscription, ctx) {
      if (!actor.alive || !actor.passive?.name) return;
      const detail = actor.passive.description ? `: ${actor.passive.description}` : " is active.";
      ctx.say(`${actor.name} passive — ${actor.passive.name}${detail}`);
    },
    activateFlagBelowHpPercent(actor, event, subscription, ctx) {
      if (!actor.alive || !subscription.flag || actor.passiveFlags?.[subscription.flag]) return;
      const threshold = pct(actor.stats.HP, subscription.thresholdPercent);
      if (actor.hp > threshold) return;
      actor.passiveFlags ||= {};
      actor.passiveFlags[subscription.flag] = true;
      if (subscription.transitionStatus?.id) {
        const { id, ...status } = subscription.transitionStatus;
        addStatus(actor, id, status);
      }
      if (subscription.message) ctx.say(subscription.message.replaceAll("{actor}", actor.name));
      else ctx.say(`${actor.name}'s ${actor.passive?.name || "passive"} activates!`);
    },
    startTimedPassive(actor, event, subscription) {
      const key = subscription.timerKey || "default";
      actor.passiveTimers ||= {};
      actor.passiveTimers[key] = subscription.turns || 1;
    },
    tickTimedPassive(actor, event, subscription) {
      const key = subscription.timerKey || "default";
      actor.passiveTimers ||= {};
      if (actor.passiveTimers[key] > 0) actor.passiveTimers[key]--;
    },
    setFlagFromHistory(actor, event, subscription) {
      actor.passiveFlags ||= {};
      actor.passiveFlags[subscription.flag] = !Boolean(actor[subscription.historyField]);
      if (subscription.resetHistory !== false) actor[subscription.historyField] = false;
    },
    setPassiveFlag(actor, event, subscription) {
      actor.passiveFlags ||= {};
      actor.passiveFlags[subscription.flag] = subscription.value !== false;
    },
    clearPassiveFlag(actor, event, subscription) {
      actor.passiveFlags ||= {};
      actor.passiveFlags[subscription.flag] = false;
    },
    applyStatusesOnDamageDealt(actor, event, subscription) {
      if (!actor.alive || !event.target?.alive || (event.kind && event.kind !== "direct")) return;
      if (subscription.damageTypes?.length && !subscription.damageTypes.includes(event.damageType)) return;
      if (subscription.onlyAgainstOpponents && event.target.side === actor.side) return;
      for (const entry of subscription.statuses || []) {
        addStatus(event.target, entry.id, structuredClone(entry.data || {}));
      }
    },
    applyStatusesOnEvade(actor, event, subscription) {
      if (!actor.alive) return;
      for (const entry of subscription.statuses || []) {
        if (entry.requiresStatus && !actor.statuses?.[entry.requiresStatus]) continue;
        if (entry.requiresMissingStatus && actor.statuses?.[entry.requiresMissingStatus]) continue;
        if (entry.refresh === false && actor.statuses?.[entry.id]) continue;
        addStatus(actor, entry.id, structuredClone(entry.data || {}));
      }
    },
    consumeStatusesOnSkillUse(actor, event, subscription) {
      const skill = event.skill;
      if (!skill) return;
      if (subscription.skillTag && !skill.tags?.includes(subscription.skillTag)) return;
      if (subscription.skillKey && skill.key !== subscription.skillKey) return;
      for (const statusId of subscription.statusIds || []) delete actor.statuses[statusId];
    },
  };

  // Separate content packs may contribute passive handlers without editing the
  // engine's built-in registry or changing the default character roster.
  for (const [name, handler] of Object.entries(context.passiveHandlers || {})) {
    if (handlers[name]) throw new Error(`Passive handler "${name}" is already registered`);
    if (typeof handler !== "function") throw new TypeError(`Passive handler "${name}" must be a function`);
    handlers[name] = handler;
  }

  function dispatch(actor, eventName, payload = {}) {
    const subscriptions = actor?.passive?.events?.[eventName] || [];
    for (const subscription of subscriptions) {
      const handler = handlers[subscription.handler];
      if (!handler) throw new Error(`Unknown passive handler "${subscription.handler}" for ${eventName}`);
      handler(actor, payload, subscription, context);
    }
  }
  return {
    dispatch,
    has(name) { return typeof handlers[name] === "function"; },
    entries() { return Object.entries(handlers); },
    register(name, handler) {
      if (handlers[name]) throw new Error(`Passive handler "${name}" is already registered`);
      if (typeof handler !== "function") throw new TypeError("Passive handler must be a function");
      handlers[name] = handler;
      return this;
    },
  };
}
module.exports = { createPassiveRegistry, SUPPORTED_PASSIVE_EVENTS };
