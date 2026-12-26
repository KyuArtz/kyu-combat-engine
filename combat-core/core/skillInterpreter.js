// Shared runtime for declarative character and enemy skills.
// Controllers choose actions; this module validates, interprets and dispatches them.

const { createDefaultEffectRegistry } = require("../systems/effects/index.js");
const { createSkillLifecycle } = require("./skillLifecycle.js");
const { formatMessage } = require("./skillMessages.js");
const { validateSkillData } = require("./skillDataValidation.js");

function createSkillInterpreter(context) {
  const { pay, ready, say, state, random, applyDamage } = context;
  const effectRegistry = context.effectRegistry || createDefaultEffectRegistry(context, context.effectHandlers || {});
  const lifecycle = createSkillLifecycle(context);

  function matchesOverride(actor, override) {
    const condition = override.when;
    return condition && actor.passiveFlags?.[condition.flag] === condition.equals;
  }

  function runSkill(data, skill, actor, { mode, target } = {}) {
    const variant = skill.targeting === "mode" ? skill.modes.find((candidate) => candidate.id === mode) : skill;
    if (!variant || !actor?.alive) return false;
    const targeting = variant.targeting || skill.targeting;
    if (["ally", "enemy"].includes(targeting)) {
      const expectedSide = targeting === "ally" ? actor.side : (actor.side === "ally" ? "enemy" : "ally");
      if (!target?.alive || target.side !== expectedSide) {
        say(`${skill.name} requires a living ${targeting} target.`);
        return false;
      }
    }
    if (targeting === "ally" && target) {
      if (skill.excludeSelf && target.id === actor.id) {
        say(`${skill.name} cannot target its user.`);
        return false;
      }
      if (skill.targetFaction && target.faction !== skill.targetFaction) {
        say(`${skill.name} can only target ${skill.targetFaction} allies.`);
        return false;
      }
    }
    const costDiscount = Math.max(0, Number(actor.passiveFlags?.nextSkillDiscount) || 0);
    const costOverride = (skill.costOverrides || []).find((override) => matchesOverride(actor, override));
    const cooldownOverride = (skill.cooldownOverrides || []).find((override) => matchesOverride(actor, override));
    const effectiveCost = costOverride?.currentMpPercent !== undefined
      ? Math.floor(actor.mp * costOverride.currentMpPercent / 100)
      : costOverride?.cost !== undefined
        ? costOverride.cost
        : Math.max(0, skill.cost - costDiscount);
    if (!ready(actor, skill.key, effectiveCost, {
      ignoreCooldown: Boolean(cooldownOverride?.ignoreCurrentCooldown),
    })) {
      say(skill.unavailableMessage || `${skill.name} is unavailable (MP/cooldown).`);
      return false;
    }

    // Snapshot combatant state so a handler failure cannot leave a partial
    // resource/cooldown/status/HP mutation behind. Event listeners and emitted
    // presentation messages are intentionally outside this in-memory rollback.
    const participants = new Set([...(state?.actors || []), actor, ...(target ? [target] : [])]);
    const snapshots = [...participants].map((unit) => ({ unit, values: structuredClone(unit) }));
    const rngSnapshot = state?.rng ? structuredClone(state.rng) : null;
    const actorsSnapshot = state?.actors ? [...state.actors] : null;
    const hadBattleTimers = Boolean(state && Object.hasOwn(state, "battleTimers"));
    const timersSnapshot = hadBattleTimers ? structuredClone(state.battleTimers) : null;
    try {
      pay(actor, effectiveCost);
      if (costDiscount > 0) actor.passiveFlags.nextSkillDiscount = 0;
      actor.cooldowns ||= {};
      const cooldown = cooldownOverride?.turns ?? skill.cooldown;
      actor.cooldowns[skill.key] = cooldown;
      if (cooldown > 0) {
        actor.cooldownFresh ||= {};
        actor.cooldownFresh[skill.key] = true;
      }
      const run = { data, skill, actor, target, mode, targeting, results: {}, after: [] };
      lifecycle.passiveRegistry?.dispatch(actor, "skillStarted", { skill, target, mode, run });
      const chaosStatusEntry = Object.entries(actor.statuses || {}).find(([, status]) =>
        Number(status.skillFailChance) > 0);
      let skillFailed = false;
      if (chaosStatusEntry) {
        const [statusId, chaosStatus] = chaosStatusEntry;
        delete actor.statuses[statusId];
        if (random() * 100 < chaosStatus.skillFailChance) {
          const selfDamage = Math.floor(actor.stats.HP * (Number(chaosStatus.selfDamagePercent) || 0) / 100);
          applyDamage(actor, selfDamage, "Dark", actor, { kind: "direct", actionType: "status" });
          run.results.skillFailed = true;
          skillFailed = true;
          say(`${actor.name}'s ${skill.name} fails under Mischief and damages its user!`);
        }
      }
      const messageValues = { actor: actor.name, target: target && target.name };
      if (variant.announce) say(formatMessage(variant.announce, messageValues));
      if (!skillFailed) {
        for (const effect of variant.effects) effectRegistry.dispatch(effect, run);
      }
      if (variant.message && !skillFailed) say(formatMessage(variant.message, { ...messageValues, ...run.results }));
      for (const line of run.after) say(line);

      for (const hook of (data.passive && data.passive.onSkillUsed) || []) {
        if (!(skill.tags || []).includes(hook.tag)) continue;
        for (const effect of hook.effects) effectRegistry.dispatch(effect, run);
      }
      lifecycle.passiveRegistry?.dispatch(actor, "skillUsed", { skill, target, mode, run });
      for (const ally of state?.actors || []) {
        if (ally !== actor && ally.alive && ally.side === actor.side) lifecycle.passiveRegistry?.dispatch(ally, "allySkillUsed", { actor, skill, target, mode, run });
      }
      return true;
    } catch (error) {
      for (const { unit, values } of snapshots) {
        for (const field of Object.keys(unit)) delete unit[field];
        Object.assign(unit, values);
      }
      if (rngSnapshot && state?.rng) {
        for (const key of Object.keys(state.rng)) delete state.rng[key];
        Object.assign(state.rng, rngSnapshot);
      }
      if (actorsSnapshot && state) state.actors = actorsSnapshot;
      if (state) {
        if (hadBattleTimers) state.battleTimers = timersSnapshot;
        else delete state.battleTimers;
      }
      throw error;
    }
  }

  function buildSkills(data) {
    validateSkillData(data, effectRegistry, lifecycle.passiveRegistry, lifecycle.summonRegistry);
    return data.skills.map((skill) => ({
      name: skill.name, key: skill.key, cost: skill.cost, cooldown: skill.cooldown,
      tags: [...(skill.tags || [])], targeting: skill.targeting,
      ...(skill.category ? { category: skill.category } : {}),
      ...(skill.description ? { description: skill.description } : {}),
      ...(skill.costOverrides ? { costOverrides: skill.costOverrides } : {}),
      ...(skill.cooldownOverrides ? { cooldownOverrides: skill.cooldownOverrides } : {}),
      ...(skill.excludeSelf ? { excludeSelf: true } : {}),
      ...(skill.targetFaction ? { targetFaction: skill.targetFaction } : {}),
      ...(skill.targeting === "mode" ? {
        modes: skill.modes.map(({ id, label, targeting, description, message }) => ({
          id, label, targeting,
          ...(description ? { description } : {}),
          ...(message ? { message } : {}),
        })),
      } : {}),
      run: (actor, args) => runSkill(data, skill, actor, args),
    }));
  }

  return { buildSkills, runSkill, effectRegistry, ...lifecycle };
}

module.exports = { createSkillInterpreter, validateSkillData, formatMessage };
