"use strict";

const source = require("./characterFodData.json");
const { makePassive } = require("./passives.js");
const ROSTER_KEY = "fod"; // key in the site-facing data file

const D = (target, power, element, scalingStat, extra = {}) =>
  ({ action: "damage", target, power, element, scalingStat, ...extra });
const S = (target, id, data, extra = {}) =>
  ({ action: "status", target, id, data, ...extra });
const B = (target, id, stat, amount, turns, extra = {}) =>
  ({ action: "buff", target, id, data: { stat, amount, turns, ...extra } });
const H = (target, percentHP, extra = {}) =>
  ({ action: "heal", target, percentHP, ...extra });
const SH = (target, percentHP, turns, extra = {}) =>
  ({ action: "shield", target, percentHP, turns, ...extra });
const C = (target, extra = {}) => ({ action: "cleanse", target, ...extra });
const DOT = (target, id, element, power, turns, scalingStat) =>
  ({ action: "dot", target, id, element, power, turns, scalingStat });
const targetLabel = (target) => ({
  target: "the target", self: "self", allEnemies: "all enemies", allAllies: "all allies",
}[target] || target);
function describeSteps(steps) {
  return steps.map((step) => {
    const target = targetLabel(step.target);
    if (step.action === "damage") {
      const hits = step.hits && step.hits > 1 ? `${step.hits} hits of ` : "";
      const conditional = step.whenTargetStatus ? `, with bonus damage against ${step.whenTargetStatus}` : "";
      return `Deal ${hits}${step.element} damage to ${target}${conditional}.`;
    }
    if (step.action === "heal") {
      return step.stat ? `Restore HP to ${target} based on ${step.stat}.` : `Restore ${step.percentHP}% Max HP to ${target}.`;
    }
    if (step.action === "shield") {
      return step.stat ? `Grant ${target} a shield based on ${step.stat} for ${step.turns} turns.` :
        `Grant ${target} a shield equal to ${step.percentHP}% Max HP for ${step.turns} turns.`;
    }
    if (step.action === "buff") return `Increase ${step.data.stat} for ${target} by ${step.data.amount} for ${step.data.turns} turns.`;
    if (step.action === "debuff") return `Reduce ${step.data.stat} for ${target} by ${Math.abs(step.data.amount)} for ${step.data.turns} turns.`;
    if (step.action === "status") {
      if (step.data?.hotPercentMaxHP) return `Restore ${step.data.hotPercentMaxHP}% Max HP to ${target} at turn start for ${step.data.turns} turns.`;
      if (step.data?.damageReductionPercent) return `Reduce damage received by ${step.data.damageReductionPercent}% for ${target} for ${step.data.turns} turns.`;
      if (step.data?.damageReflectionPercent) return `Reflect ${step.data.damageReflectionPercent}% of damage received by ${target} for ${step.data.turns} turns.`;
      return `Apply ${step.id} to ${target} for ${step.data?.turns || 1} turns.`;
    }
    if (step.action === "dot") return `Apply ${step.id}, dealing damage at turn start for ${step.turns} turns.`;
    if (step.action === "cleanse") return `Cleanse ${step.all ? "all" : "one"} debuff${step.all ? "s" : ""} from ${target}.`;
    if (step.action === "summon") return `Deploy ${step.name || step.handler} for ${step.turns} turns.`;
    return `Apply ${step.action} to ${target}.`;
  }).join(" ");
}
const skill = (targeting, steps, tags = ["damaging"], description = null) =>
  ({ targeting, tags, description: description || describeSteps(steps), message: "FOD technique resolved.", effects: [{ type: "sharedAction", steps }] });
const modeSkill = (modes, tags = ["utility"]) => ({
  targeting: "mode", tags, description: `Choose one mode: ${modes.map((mode) => mode.label).join(", ")}.`,
  modes: modes.map(({ id, label, targeting, steps, description }) => ({
    id, label, targeting, description: description || describeSteps(steps), message: "FOD technique resolved.", effects: [{ type: "sharedAction", steps }],
  })),
});

const mechanics = {
  elishia: [
    modeSkill([
      { id: "repair", label: "Repair", targeting: "ally", description: "Restore 15% Max HP.", steps: [H("target", 15)] },
      { id: "disrupt", label: "Disrupt", targeting: "enemy", description: "Deal Nanotech damage and reduce SPD.", steps: [D("target", .6, "Nanotech", "MPow"), S("target", "nano_disrupt", { stat: "SPD", amount: -10, turns: 2, debuff: true })] },
      { id: "decoy", label: "Decoy", targeting: "none", description: "Gain Evasion.", steps: [S("self", "nano_decoy", { stat: "Evasion", amount: 15, turns: 2 })] },
    ], ["damaging", "support", "nanotech"]),
    skill("ally", [SH("target", 25, 2, { adaptive: { resistance: 15 } })], ["guard"]),
    skill("none", [{ action: "summon", handler: "fodMeo9", name: "Meo-9", turns: 3, skipDeploymentTurn: true, stats: { HP: 1000, MP: 0, ATK: 1, MPow: 1, DEF: 1, RES: 1, SPD: 1, CritRate: 0, Evasion: 0 } }], ["summon"], "Deploys Meo-9 for 3 subsequent Elishia turns, skipping the deployment turn. After each subsequent Elishia turn, it heals the lowest-HP active ally below 25% Max HP for 10% Max HP instead of attacking; otherwise it fires once for 75% of Elishia's ATK as Physical damage. During Nanotech Singularity, its covering fire increases to 100% of Elishia's ATK. Meo-9 has no destruction or expiration effect."),
    skill("none", [
      B("allAllies", "nano_singularity_atk", "ATK", 15, 3),
      B("allAllies", "nano_singularity_spd", "SPD", 10, 3),
      S("allAllies", "nano_singularity_regen", { hotPercentMaxHP: 5, turns: 3 }),
      S("allEnemies", "nano_singularity_slow", { stat: "SPD", amount: -10, turns: 3, debuff: true }),
    ], ["support", "form", "nanotech"], "Deploys a nanotech field for 3 Elishia turns. All active allies gain ATK +15 and SPD +10, and recover 5% Max HP at the start of their turns. Enemies suffer SPD -10. While Meo-9 is deployed, its covering fire increases to 100% of Elishia's ATK as Physical damage."),
  ],
  evalete: [
    skill("enemy", [D("target", .75, "Energy", "MPow"), S("target", "sentinel_def_down", { stat: "DEF", amount: -15, turns: 2, debuff: true })]),
    skill("ally", [H("target", 22), S("target", "triage_regen", { hotPercentMaxHP: 10, turns: 3 })], ["support"]),
    skill("none", [H("allAllies", 12), B("allAllies", "guardian_def", "DEF", 15, 2)], ["support"]),
    skill("none", [C("allAllies", { all: true }), H("allAllies", 18), B("allAllies", "catalyst_def", "DEF", 25, 3), S("allAllies", "catalyst_regen", { hotPercentMaxHP: 10, turns: 3 }), S("allAllies", "catalyst_reflect", { damageReflectionPercent: 25, turns: 3 })], ["support"]),
  ],
  zackry: [
    skill("enemy", [S("target", "tactical_mark", { damageTakenPercent: 15, evasionPenalty: 10, turns: 3, debuff: true })], ["utility"]),
    skill("none", [B("allAllies", "command_uplink", "MPow", 15, 3)], ["support"]),
    skill("enemy", [D("target", .8, "Electromagnetic", "MPow"), S("target", "emp_slow", { stat: "SPD", amount: -20, turns: 2, debuff: true })]),
    skill("none", [S("allEnemies", "tactical_mark", { damageTakenPercent: 15, evasionPenalty: 10, turns: 3, debuff: true }), B("allAllies", "spectrum_mpow", "MPow", 20, 3), B("allAllies", "spectrum_spd", "SPD", 10, 3)], ["support", "utility"]),
  ],
  jazen: [
    skill("none", [D("allEnemies", .8, "Thermal", "MPow")]),
    skill("enemy", [D("target", 1.2, "Thermal", "MPow"), S("target", "breach_def_down", { stat: "DEF", amount: -20, turns: 2, debuff: true })]),
    skill("none", [SH("self", 25, 3), B("self", "reinforced_plating", "DEF", 20, 3), S("self", "jazen_taunt", { taunt: true, turns: 3 })], ["guard"]),
    skill("none", [D("allEnemies", 1.5, "Thermal", "MPow"), S("allEnemies", "cataclysm_def_down", { stat: "DEF", amount: -15, turns: 2, debuff: true })]),
  ],
  zenki: [
    skill("enemy", [D("target", 1.1, "Energy", "MPow", { accuracy: "guaranteed" })]),
    skill("enemy", [S("target", "cipher_tag", { stat: "RES", amount: -15, turns: 3, debuff: true })], ["utility"]),
    skill("none", [S("self", "ghost_protocol", { untargetable: true, nextSkillDamagePercent: 30, turns: 2 })], ["utility"]),
    skill("enemy", [D("target", .9, "Energy", "MPow", { hits: 3, accuracy: "guaranteed" })]),
  ],
  mirazhel: [
    skill("enemy", [D("target", 1.25, "Anomaly", "MPow"), S("self", "wraithfang_evasion", { stat: "Evasion", amount: 15, turns: 1 })]),
    skill("ally", [B("target", "veil_speed", "SPD", 15, 2), B("target", "veil_crit", "CritRate", 10, 2, { targetFaction: "phantom" })], ["support"]),
    skill("enemy", [D("target", 2, "Anomaly", "MPow", { bonusPercent: 25, bonusWhenTargetStatus: "phantom_mark" })]),
    skill("none", [D("allEnemies", 1, "Anomaly", "MPow"), S("allEnemies", "phantom_mark", { turns: 3, debuff: true }), B("allAllies", "phantom_queen_atk", "ATK", 15, 2)], ["damaging", "support"]),
  ],
  ps: [
    skill("enemy", [D("target", 1.5, "Anomaly", "MPow")]),
    skill("ally", [{ action: "shield", target: "target", stat: "MPow", multiplier: 1.2, turns: 2, replaceGroup: "scarlet_barrier" }], ["guard"]),
    skill("enemy", [D("target", 2, "Anomaly", "MPow", { hits: 3 }), DOT("target", "bleeding", "Anomaly", .15, 2, "ATK")]),
    skill("none", [D("allEnemies", 1.1, "Anomaly", "MPow"), S("allEnemies", "ps_res_down", { stat: "RES", amount: -15, turns: 2, debuff: true }), B("self", "scarlet_eclipse_damage", "ATK", 15, 2)]),
  ],
  lucaz: [
    skill("enemy", [D("target", 1.5, "Cryogenic", "ATK", { bonusPercent: 20, bonusWhenTargetStatus: "lucaz_slow" }), S("target", "lucaz_slow", { stat: "SPD", amount: -15, turns: 2, debuff: true })]),
    skill("none", [B("self", "bastion_def", "DEF", 25, 2), B("self", "bastion_res", "RES", 15, 2), B("self", "bastion_slow", "SPD", -15, 2), S("self", "lucaz_taunt", { taunt: true, turns: 2 })], ["guard"]),
    skill("none", [D("allEnemies", .9, "Cryogenic", "ATK"), S("allEnemies", "lucaz_slow", { stat: "SPD", amount: -15, turns: 2, debuff: true })]),
    skill("none", [D("allEnemies", 1.8, "Cryogenic", "ATK"), S("allEnemies", "lucaz_freeze", { stat: "SPD", amount: -25, turns: 1, debuff: true }), S("allAllies", "iron_titan_reduction", { damageReductionPercent: 10, turns: 2 })]),
  ],
  clarke: [
    skill("enemy", [D("target", 1.5, "Anomaly", "ATK"), S("target", "phase_def_down", { stat: "DEF", amount: -10, turns: 2, debuff: true })]),
    skill("none", [S("self", "aegis_reversal", { stat: "Evasion", amount: 20, turns: 2 })], ["guard"]),
    skill("enemy", [D("target", 2.2, "Anomaly", "ATK")]),
    skill("enemy", [D("target", 3, "Anomaly", "ATK", { bonusPercent: 20, bonusWhenTargetHpPercentBelow: 40 }), S("self", "eventide_evasion", { stat: "Evasion", amount: 15, turns: 2 })]),
  ],
  liezli: [
    skill("ally", [H("target", 18), C("target", { count: 1 })], ["support"]),
    skill("ally", [S("target", "afterimage_reduction", { damageReductionPercent: 20, turns: 2 }), S("target", "afterimage_rescue", { turns: 2 })], ["support"]),
    skill("none", [H("allAllies", 20), B("allAllies", "ghost_relay_res", "RES", 10, 2)], ["support"]),
    skill("none", [H("allAllies", 30), C("allAllies", { all: false, count: 1 }), S("allAllies", "zero_casualty_reduction", { damageReductionPercent: 15, turns: 2 })], ["support"]),
  ],
  verra: [
    modeSkill([
      { id: "offense", label: "Toxic Round", targeting: "enemy", steps: [D("target", 1.1, "Toxic", "MPow"), DOT("target", "verra_poison", "Toxic", .25, 2, "MPow")] },
      { id: "support", label: "Antidote", targeting: "ally", steps: [H("target", 0, { stat: "MPow", multiplier: 1.3 }), C("target", { count: 1 })] },
    ]),
    skill("none", [D("allEnemies", .85, "Toxic", "MPow"), D("allEnemies", .2, "Toxic", "MPow", { whenTargetStatus: "verra_poison" }), DOT("allEnemies", "verra_poison", "Toxic", .25, 2, "MPow")]),
    modeSkill([
      { id: "offense", label: "Volatile Vial", targeting: "enemy", steps: [D("target", 1, "Toxic", "MPow"), DOT("target", "verra_poison", "Toxic", .25, 2, "MPow")] },
      { id: "support", label: "Unstable Remedy", targeting: "ally", steps: [H("target", 0, { stat: "MPow", multiplier: 1.6 }), C("target", { count: 1 })] },
    ], ["damaging", "support"]),
    skill("none", [D("allEnemies", 1.45, "Toxic", "MPow"), DOT("allEnemies", "verra_poison", "Toxic", .25, 2, "MPow"), H("allAllies", 0, { stat: "MPow", multiplier: 1 }), B("allAllies", "toxic_resistance", "RES", 15, 2)], ["damaging", "support"]),
  ],
  kane: [
    skill("enemy", [D("target", .6, "Toxic", "MPow", { hits: 2 }), DOT("target", "kane_poison", "Toxic", .2, 2, "MPow")]),
    skill("enemy", [D("target", .85, "Toxic", "MPow"), DOT("target", "kane_poison", "Toxic", .2, 2, "MPow"), B("self", "venom_speed", "SPD", 10, 2), S("self", "venom_evasion", { stat: "Evasion", amount: 8, turns: 2 })]),
    skill("enemy", [D("target", .5, "Toxic", "MPow", { hits: 3 }), D("target", .3, "Toxic", "MPow", { whenTargetStatus: "kane_poison" }), DOT("target", "kane_poison", "Toxic", .2, 2, "MPow")]),
    skill("enemy", [D("target", 2.5, "Toxic", "MPow", { bonusPercent: 20, bonusWhenTargetStatus: "kane_poison" }), DOT("target", "kane_poison", "Toxic", .2, 2, "MPow")]),
  ],
  galloz: [
    skill("enemy", [D("target", 1.25, "Nuclear", "ATK"), SH("self", 6, 2)]),
    skill("none", [SH("self", 15, 2), S("allAllies", "tyrant_guard_reduction", { damageReductionPercent: 12, turns: 2 })], ["guard"]),
    skill("none", [D("allEnemies", .9, "Nuclear", "ATK"), B("self", "reactor_def", "DEF", 10, 2)]),
    skill("none", [D("allEnemies", 1.9, "Nuclear", "ATK"), H("self", 10), S("self", "catalyst_reduction", { damageReductionPercent: 20, turns: 2 }), S("self", "catalyst_next_damage", { nextSkillPowerAdd: .2, turns: 2 })]),
  ],
  claude: [
    skill("ally", [B("target", "rally_atk", "ATK", 20, 2), B("target", "rally_spd", "SPD", 10, 2)], ["support"]),
    skill("enemy", [D("target", 1.3, "Toxic", "MPow"), DOT("target", "claude_poison", "Toxic", .2, 2, "MPow"), S("target", "rupture_def", { stat: "DEF", amount: -15, turns: 2, debuff: true })]),
    skill("none", [D("allEnemies", .75, "Toxic", "MPow"), DOT("allEnemies", "claude_poison", "Toxic", .2, 2, "MPow"), S("allEnemies", "sabotage_atk", { stat: "ATK", amount: -15, turns: 2, debuff: true })]),
    skill("none", [D("allEnemies", 1.5, "Toxic", "MPow"), DOT("allEnemies", "claude_poison", "Toxic", .2, 2, "MPow"), B("allAllies", "mayhem_atk", "ATK", 15, 2), B("allAllies", "mayhem_spd", "SPD", 10, 2), S("allEnemies", "mayhem_def", { stat: "DEF", amount: -20, turns: 2, debuff: true })]),
  ],
  tekushiki: [
    skill("enemy", [D("target", 1, "Toxic", "ATK")]),
    skill("none", [D("allEnemies", .7, "Toxic", "ATK"), S("allEnemies", "tekushiki_slow", { stat: "SPD", amount: -10, turns: 2, debuff: true })]),
    skill("enemy", [D("target", 1.5, "Toxic", "ATK"), DOT("target", "tekushiki_poison", "Toxic", .15, 2, "ATK"), S("target", "corrosion_def", { stat: "DEF", amount: -10, turns: 2, debuff: true })]),
    skill("none", [D("allEnemies", 1.2, "Toxic", "ATK"), S("allEnemies", "tekushiki_slow", { stat: "SPD", amount: -20, turns: 2, debuff: true })]),
  ],
  lexer: [
    skill("enemy", [D("target", .55, "Electromagnetic", "MPow"), S("target", "data_uplink", { damageTakenPercent: 15, turns: 3, debuff: true })]),
    modeSkill([
      { id: "attack", label: "Attack", targeting: "none", steps: [B("allAllies", "adaptive_attack", "ATK", 15, 2)] },
      { id: "defense", label: "Defense", targeting: "none", steps: [B("allAllies", "adaptive_defense", "DEF", 15, 2)] },
      { id: "speed", label: "Speed", targeting: "none", steps: [B("allAllies", "adaptive_speed", "SPD", 10, 2)] },
    ], ["support"]),
    skill("none", [S("allEnemies", "data_uplink", { damageTakenPercent: 15, turns: 3, debuff: true }), B("allAllies", "master_sequence_atk", "ATK", 10, 2), S("allAllies", "uplink_empower", { nextSkillDamagePercent: 25, turns: 2 })], ["support", "utility"]),
    skill("none", [D("allEnemies", 1.8, "Electromagnetic", "ATK"), S("allEnemies", "orchestrator_def", { stat: "DEF", amount: -20, turns: 3, debuff: true }), S("allEnemies", "orchestrator_res", { stat: "RES", amount: -20, turns: 3, debuff: true })]),
  ],
  gdbv1: [
    skill("none", [B("self", "siege_def", "DEF", 30, 2), B("self", "siege_res", "RES", 15, 2), S("self", "siege_reduction", { damageReductionPercent: 20, turns: 2 })], ["guard"]),
    skill("enemy", [D("target", .9, "Electromagnetic", "ATK"), D("target", .45, "Electromagnetic", "ATK"), S("target", "system_lock", { turns: 1, skipAction: true, debuff: true })]),
    skill("enemy", [D("target", .4, "Electromagnetic", "ATK"), D("target", .4, "Electromagnetic", "ATK"), D("target", .4, "Electromagnetic", "ATK")]),
    skill("none", [B("self", "siege_cataclysm_def", "DEF", 50, 2), B("self", "siege_cataclysm_res", "RES", 25, 2), D("allEnemies", 1, "Electromagnetic", "ATK"), D("allEnemies", 1, "Electromagnetic", "ATK"), D("allEnemies", 2, "Electromagnetic", "ATK"), S("self", "siege_cataclysm_slow", { stat: "SPD", amount: -10, turns: 2 })]),
  ],
  elaine: [
    skill("none", [S("allAllies", "stabilizing_field", { hotPercentMaxHP: 60, turns: 2 }), S("allAllies", "stabilizing_reduction", { damageReductionPercent: 15, turns: 2 })], ["support"]),
    skill("ally", [C("target", { all: true }), S("target", "stabilized", { turns: 1 })], ["support"]),
    skill("none", [H("allAllies", 20), B("allAllies", "lifeline_res", "RES", 20, 2)], ["support"]),
    skill("none", [S("allAllies", "vitality_regen", { hotPercentMaxHP: 50, turns: 3 }), S("allAllies", "vitality_reduction", { damageReductionPercent: 15, turns: 3 })], ["support"]),
  ],
  zaine: [
    skill("enemy", [S("target", "zaine_mark", { damageTakenPercent: 10, turns: 2, debuff: true })]),
    skill("enemy", [D("target", 1, "Electromagnetic", "ATK"), D("target", .5, "Electromagnetic", "ATK"), S("target", "remote_breach_def", { stat: "DEF", amount: -15, turns: 2, debuff: true })]),
    skill("enemy", [D("target", 1.7, "Electromagnetic", "ATK"), D("target", .6, "Electromagnetic", "ATK")]),
    skill("enemy", [D("target", 3.4, "Electromagnetic", "ATK", { critRateBonus: 25, accuracy: "guaranteed" }), S("self", "zero_sight_slow", { stat: "SPD", amount: -12, turns: 1 })]),
  ],
  pulse7: [
    skill("enemy", [D("target", 1.2, "Energy", "MPow"), D("target", .2, "Energy", "MPow", { whenTargetStatus: "feedback" })]),
    skill("none", [B("allAllies", "shared_circuit_spd", "SPD", 10, 2), S("allAllies", "shared_circuit_energy", { damageDealtPercent: 15, turns: 2 })], ["support"]),
    skill("none", [H("allAllies", 18), C("allAllies", { all: false, count: 1 }), B("allAllies", "reboot_res", "RES", 10, 2)], ["support"]),
    skill("none", [D("allEnemies", 2, "Energy", "MPow"), H("allAllies", 25), B("allAllies", "overload_spd", "SPD", 20, 2)], ["damaging", "support"]),
  ],
};

function createSkillSets() {
  return Object.fromEntries(Object.entries(mechanics).map(([id, definitions]) => {
    const character = source.charactersInfo[id];
    const skills = ["skill1", "skill2", "skill3", "ultimate"].map((key, index) => {
      const raw = character[key];
      const definition = definitions[index];
      return {
        ...definition,
        name: raw.title,
        key,
        cost: Number(raw.mpCost),
        cooldown: Number(raw.cooldown),
        description: definition.description,
        category: key === "ultimate" ? "Ultimate" : `Skill ${index + 1}`,
      };
    });
    return [id, { characterId: id, passive: makePassive(id, character), skills }];
  }));
}

module.exports = { source, ROSTER_KEY, fodSkillSets: createSkillSets() };
