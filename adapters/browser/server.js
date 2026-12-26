"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { URL } = require("node:url");
const { createHeadlessUI } = require("../../combat-core/core/headlessUI.js");
const { createProfileBattle } = require("../../application/compositionRoot.js");
const { createEventBus } = require("../../combat-core/core/eventBus.js");
const { diagnoseCombatSnapshot } = require("../../combat-core/core/combatDiagnostics.js");
const { forecastTurns } = require("../../combat-core/systems/turnForecast.js");
const { effectiveStat } = require("../../combat-core/systems/statusEffects.js");
const { createBattleReport } = require("../../combat-core/core/battleReport.js");
const { runProfileBatch, BATCH_POLICIES } = require("../../tooling/simulator/profileBatch.js");
const { analyzeCompositions } = require("../../tooling/simulator/compositionAnalysis.js");
const { analyzeRoleCoverage } = require("../../tooling/simulator/roleCoverage.js");
const { loadProfile, listProfiles } = require("../../application/profiles/index.js");
const { DEFAULT_MAX_TURNS } = require("../../application/profiles/battleLimits.js");
const { validateContentProfile } = require("../../content/contracts/profileValidation.js");
const { createExperiment, validateExperiment, toCSV, compareExperiments } = require("../../tooling/simulator/experimentIO.js");
let profile = loadProfile(process.env.COMBATLAB_PROFILE || "lotc");
let profileValidation = validateContentProfile(profile);
if (!profileValidation.valid) throw new Error(`Profile validation failed for ${profile.id}: ${profileValidation.issues.filter((issue) => issue.severity === "error").map((issue) => `${issue.path}: ${issue.message}`).join("; ")}`);
let source = profile.source || {};

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 4173);
let roster = profile.listCharacters();
let characterById = new Map(roster.map((entry) => [entry.id, entry]));
function activateProfile(nextProfile) {
  const validation = validateContentProfile(nextProfile);
  if (!validation.valid) throw new Error(`Profile validation failed for ${nextProfile.id}: ${validation.issues.filter((issue) => issue.severity === "error").map((issue) => `${issue.path}: ${issue.message}`).join("; ")}`);
  profile = nextProfile; profileValidation = validation; source = profile.source || {}; roster = profile.listCharacters(); characterById = new Map(roster.map((entry) => [entry.id, entry]));
}
const staticTypes = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".avif": "image/avif" };
let session = null;
let resolveDecision = null;
let diagnosticsCache = null;
const allowedHosts = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);

// Unknown batch policies are a client mistake (422), not a server error.
function requestPolicy(body) {
  const policy = String(body.policy || "random");
  if (!BATCH_POLICIES.includes(policy)) throw requestError(422, `policy must be one of: ${BATCH_POLICIES.join(", ")}.`);
  return policy;
}
function requestError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}
function requestHostAllowed(req) {
  const host = req.headers.host;
  if (host !== undefined && !allowedHosts.has(host.toLowerCase())) return false;
  const origin = req.headers.origin;
  if (origin === undefined) return true;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === "http:" && allowedHosts.has(parsed.host) && parsed.origin === origin;
  } catch {
    return false;
  }
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    req.on("data", (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > 1e6) {
        req.pause();
        fail(requestError(413, "Request too large."));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (settled) return;
      settled = true;
      const data = Buffer.concat(chunks).toString("utf8");
      try { resolve(data ? JSON.parse(data) : {}); }
      catch { reject(requestError(400, "Invalid JSON body.")); }
    });
    req.on("error", fail);
  });
}
function snapshotDiagnostics(snapshot) {
  const lastEventSequence = session.events.history.at(-1)?.seq || 0;
  const pendingKey = session.pending ? `${session.pending.actor?.id || ""}:${session.pending.round || ""}` : "";
  const key = `${lastEventSequence}|${session.phase}|${pendingKey}`;
  if (diagnosticsCache?.key !== key) {
    diagnosticsCache = { key, value: diagnoseCombatSnapshot(snapshot) };
  }
  return diagnosticsCache.value;
}
function actorView(actor, reserve = false) {
  const shields = (actor.shields || []).reduce((sum, item) => sum + item.value, 0);
  const info = source.charactersInfo?.[actor.id] || source.charactersInfo?.[actor.skillSet] || {};
  const rosterEntry = (source.rosters?.[profile.id] || []).find((entry) => entry.id === actor.skillSet || entry.id === actor.id) || null;
  const factions = String(rosterEntry?.faction || actor.loreFaction || actor.faction || "")
    .split(/[;,]/).map((value) => value.trim()).filter(Boolean);
  const roles = actor.roles?.length ? actor.roles : (rosterEntry?.roles || String(actor.role || "").split("/").map((value) => value.trim()).filter(Boolean));
  const masteries = (info.masterImages || []).map((image) => String(image).replace(/\\/g, "/").split("/").pop().replace(/\.[^.]+$/, "")).filter(Boolean);
  const enemyDefinition = profile.enemyContent?.enemies?.[actor.skillSet] || profile.enemyContent?.enemies?.[actor.id] || {};
  const passiveData = actor.passive || enemyDefinition.passive || null;
  const characterSkillEntries = [["skill1", info.skill1], ["skill2", info.skill2], ["skill3", info.skill3], ["ultimate", info.ultimate]].filter(([, skill]) => Boolean(skill));
  const characterSkills = characterSkillEntries.map(([key, skill], index) => ({
    key, category: key === "ultimate" ? "Ultimate" : `Skill ${index + 1}`,
    name: (skill.title || skill.name || "Ability").replace(/^Skill \d+: |^Ultimate: /i, ""),
    description: skill.description || skill.desc || "",
  }));
  const enemySkills = (profile.enemyContent?.enemySkills?.[actor.skillSet]?.skills || []).map((skill) => ({
    key: skill.key, name: skill.name || skill.key || "Enemy skill",
    description: skill.description || skill.desc || "",
    category: skill.category || (skill.isUltimate ? "Ultimate" : "Enemy technique"),
    isUltimate: Boolean(skill.isUltimate),
  }));
  const passiveName = typeof passiveData === "string" ? passiveData : passiveData?.name || info.passiveSkill?.title || "";
  const passiveDescription = (typeof passiveData === "object" ? passiveData?.description : "") || info.passiveSkill?.description || "";
  const ultimateInfo = info.ultimate || null;
  return {
    id: actor.id, name: actor.name, side: actor.side, faction: actor.loreFaction || actor.faction,
    role: actor.role, roles, factions, masteries, skillSet: actor.skillSet || null,
    hp: actor.hp, maxHp: actor.stats.HP, mp: actor.mp, maxMp: actor.stats.MP,
    alive: actor.alive, summon: Boolean(actor.summon), shields,
    stats: { ATK: actor.stats.ATK, MPow: actor.stats.MPow, DEF: actor.stats.DEF, RES: actor.stats.RES, SPD: actor.stats.SPD, CritRate: actor.stats.CritRate, Evasion: actor.stats.Evasion },
    skills: characterSkills.length ? characterSkills : enemySkills,
    ultimate: ultimateInfo ? { key: "ultimate", name: (ultimateInfo.title || ultimateInfo.name || "Ultimate").replace(/^Ultimate: /i, ""), description: ultimateInfo.description || ultimateInfo.desc || "" } : null,
    passive: passiveName, passiveName, passiveDescription,
    reserve: Boolean(reserve), incapacitated: !actor.alive, boss: Boolean(actor.boss),
    fielded: Boolean(session?.battle.state.enemyParty.active.includes(actor)),
    passiveSummon: Boolean(actor.passiveSummon), untargetable: Boolean(actor.untargetable),
    targetableByEnemy: Boolean(actor.targetableByEnemy), ownerId: actor.ownerId || null,
    summonTurns: actor.summonTurns ?? null,
    statuses: Object.entries(actor.statuses || {}).map(([key, value]) => ({ key, turns: value.turns, value })),
    cooldowns: { ...(actor.cooldowns || {}) },
  };
}
function snapshot() {
  if (!session) return { phase: "lobby", contentProfile: { id: profile.id, name: profile.name }, characters: roster };
  const state = session.battle.state;
  const player = { active: state.party.active.map((actor) => actorView(actor)), reserve: state.party.reserve.map((actor) => actorView(actor, true)) };
  const enemyReserveIds = new Set(state.enemyParty.reserve.map((actor) => actor.id));
  // Keep defeated/incapacitated enemies in the snapshot while the battle state retains them.
  const enemyActorsById = new Map();
  for (const actor of [
    ...state.actors.filter((entry) => entry.side === "enemy" && !entry.summon),
    ...state.enemyParty.active,
    ...state.enemyParty.reserve,
  ]) enemyActorsById.set(actor.id, actor);
  const enemies = [...enemyActorsById.values()].map((actor) => actorView(actor, enemyReserveIds.has(actor.id)));
  const encounterDefinition = profile.enemyContent?.encounters?.[state.encounter?.id];
  const waveDefinitions = Array.isArray(encounterDefinition?.waves) ? encounterDefinition.waves
    : [{ id: "main", name: encounterDefinition?.name || "Main Wave", enemies: encounterDefinition?.enemies || [] }];
  const waveIndex = state.encounter?.waveIndex ?? 0;
  const activeWave = waveDefinitions[waveIndex] || { id: `wave-${waveIndex + 1}`, name: `Wave ${waveIndex + 1}`, enemies: [] };
  const wave = { index: waveIndex + 1, count: waveDefinitions.length, id: activeWave.id || `wave-${waveIndex + 1}`, name: activeWave.name || `Wave ${waveIndex + 1}` };
  const acting = state.actors.find((actor) => actor.alive && actor._isTakingTurn)
    || (session.pending && state.actors.find((actor) => actor.alive && actor.id === session.pending.actor.id));
  const initiative = ["finished", "error"].includes(session.phase) ? [] : forecastTurns(state, (actor, stat) => effectiveStat(state, actor, stat), acting || null)
    .map((actor) => ({ id: actor.id, name: actor.name, side: actor.side }));
  const summons = state.actors.filter((actor) => actor.summon).map((actor) => actorView(actor));
  return {
    phase: session.phase,
    contentProfile: { id: profile.id, name: profile.name },
    error: session.error || null,
    result: session.result || null,
    round: state.round,
    seed: state.rng.seed,
    player,
    enemies,
    wave,
    initiative,
    initiativeCurrentId: acting?.id || null,
    summons,
    pending: session.pending ? {
      actor: session.pending.actor, round: session.pending.round,
      actions: session.pending.actions.map((action) => {
        const characterInfo = source.charactersInfo?.[session.pending.actor.skillSet] || {};
        const sourceSkill = action.type === "skill" ? (characterInfo[action.key] || {}) : {};
        const skillArtSlots = ["skill1", "skill2", "skill3", "ultimate"];
        const skillArt = action.type === "skill" && skillArtSlots.includes(action.key)
          ? { characterId: session.pending.actor.skillSet || session.pending.actor.id, slot: action.key }
          : null;
        return {
          ...action,
          description: sourceSkill.description || action.description || (action.type === "basic" ? "A standard physical strike." : ""),
          ...(skillArt ? { skillArt } : {}),
        };
      }),
      allies: session.pending.allies, enemies: session.pending.enemies,
    } : null,
    log: state.log.slice(-80),
    events: session.events.history.slice(-100),
    diagnostics: snapshotDiagnostics({ phase: session.phase, pending: session.pending, player, enemies, summons }),
    report: session.phase === "finished" ? createBattleReport(session.events.history, state.actors.map(actor => ({ id: actor.id, name: actor.name, faction: actor.loreFaction || actor.faction, side: actor.side }))) : null,
  };
}
async function startBattle(body) {
  const selected = Array.isArray(body.party) ? body.party : [];
  const activeCount = Number(body.activeCount ?? 3);
  const reserveCount = Number(body.reserveCount ?? Math.max(0, selected.length - activeCount));
  const totalSlots = activeCount + reserveCount;
  if (!Number.isInteger(activeCount) || activeCount < 1 || activeCount > 5 || !Number.isInteger(reserveCount) || reserveCount < 0 || totalSlots > 5) {
    throw requestError(422, "Deployment must contain 1–5 active slots and 0–4 reserve slots, with five total slots maximum.");
  }
  if (selected.length < activeCount || selected.length > totalSlots || selected.length > 5 || new Set(selected).size !== selected.length || selected.some((id) => !characterById.has(id))) {
    throw requestError(422, `Select ${activeCount}–${totalSlots} unique valid characters from the ${profile.name} profile.`);
  }
  if (session?.battle) session.battle.close();
  resolveDecision = null;
  const events = createEventBus({ record: true });
  const playerController = {
    chooseAction(view) {
      session.pending = structuredClone(view);
      session.phase = "player-turn";
      return new Promise((resolve) => { resolveDecision = resolve; });
    },
  };
  const battle = createProfileBattle(profile, {
    ui: createHeadlessUI(), output: { log() {} }, events,
    partyFactory: () => selected.map((id) => profile.createActor(id, "ally")),
    partyOrder: selected,
    maxActive: activeCount, enemyMaxActive: 4, maxTurns: DEFAULT_MAX_TURNS,
    seed: Number.isFinite(Number(body.seed)) ? Number(body.seed) : undefined,
    controllers: { player: playerController },
  });
  diagnosticsCache = null;
  session = { battle, events, pending: null, phase: "starting", result: null, error: null };
  battle.run().then((result) => {
    if (!session || session.battle !== battle) return;
    session.result = result; session.phase = "finished"; session.pending = null;
  }).catch((error) => {
    if (!session || session.battle !== battle) return;
    session.error = error.message; session.phase = "error"; session.pending = null;
  });
  return snapshot();
}
function validateDecision(view, decision) {
  if (!decision || typeof decision.type !== "string") throw requestError(422, "Invalid action.");
  const action = view.actions.find((item) => item.type === decision.type && (decision.type !== "skill" || item.key === decision.skillKey));
  if (!action) throw requestError(422, "That action is not available on this turn.");
  if (decision.type === "basic") {
    if (!action.targets.includes(decision.targetId)) throw requestError(422, "Choose a valid enemy target.");
  } else if (decision.type === "skill") {
    if (!action.usable) throw requestError(422, "That skill is unavailable (MP or cooldown).");
    if (action.targeting === "mode") {
      const mode = action.modes.find((item) => item.id === decision.mode);
      if (!mode) throw requestError(422, "Choose a valid skill mode.");
      if (mode.targeting !== "none" && !mode.targets.includes(decision.targetId)) throw requestError(422, "Choose a valid target.");
    } else if (action.targeting !== "none" && !action.targets.includes(decision.targetId)) throw requestError(422, "Choose a valid target.");
  } else if (decision.type === "switch") {
    if (!action.reserves.some((item) => item.id === decision.reserveId && item.alive) || !action.active.some((item) => item.id === decision.activeId && item.alive)) throw requestError(422, "Invalid party switch.");
  }
}

const server = http.createServer(async (req, res) => {
  if (!requestHostAllowed(req)) return json(res, 403, { error: "Forbidden host or origin." });
  if (req.method === "POST" && !/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")) {
    return json(res, 415, { error: "Content-Type must be application/json." });
  }
  let url;
  try { url = new URL(req.url, `http://${req.headers.host || "localhost"}`); }
  catch { return json(res, 400, { error: "Invalid request path." }); }
  try {
    if (req.method === "GET" && url.pathname === "/api/state") return json(res, 200, snapshot());
    if (req.method === "GET" && url.pathname === "/api/report") return json(res, 200, session?.phase === "finished" ? createBattleReport(session.events.history, session.battle.state.actors.map(actor => ({ id: actor.id, name: actor.name, faction: actor.loreFaction || actor.faction, side: actor.side }))) : { status: "pending", message: "A report is available after the battle concludes." });
    if (req.method === "GET" && url.pathname === "/api/diagnostics") return json(res, 200, session?.battle ? snapshot().diagnostics : { status: "idle", counts: { errors: 0, warnings: 0, total: 0 }, issues: [], message: "Start a battle to run integrity diagnostics." });
    if (req.method === "GET" && url.pathname === "/api/characters") return json(res, 200, roster);
    if (req.method === "GET" && url.pathname === "/api/profile") return json(res, 200, { active: { id: profile.id, name: profile.name, description: profile.description }, available: listProfiles(), validation: profileValidation });
    if (req.method === "GET" && url.pathname === "/api/profile/validation") return json(res, profileValidation.valid ? 200 : 422, profileValidation);
    if (req.method === "POST" && url.pathname === "/api/profile") {
      const body = await readBody(req);
      if (session && session.phase !== "finished" && session.phase !== "error") return json(res, 409, { error: "Return to deployment before switching profiles." });
      const nextProfile = loadProfile(String(body.id || ""));
      const nextValidation = validateContentProfile(nextProfile);
      if (!nextValidation.valid) return json(res, 422, nextValidation);
      if (session?.battle) session.battle.close(); session = null; resolveDecision = null; diagnosticsCache = null;
      activateProfile(nextProfile);
      return json(res, 200, { active: { id: profile.id, name: profile.name, description: profile.description }, available: listProfiles(), characters: roster });
    }
    if (req.method === "POST" && url.pathname === "/api/compositions") {
      const body = await readBody(req);
      const policy = requestPolicy(body);
      const report = await analyzeCompositions(profile, {
        characterIds: body.characterIds, teamSize: Number(body.teamSize ?? 3),
        battlesPerTeam: Number(body.battlesPerTeam ?? 3), startSeed: Number(body.startSeed ?? 1),
        policy, maxCompositions: 40,
      });
      report.roleCoverage = analyzeRoleCoverage(report.ranking, profile.listCharacters(), report.config.battlesPerTeam);
      return json(res, 200, report);
    }
    if (req.method === "POST" && url.pathname === "/api/experiments/export") {
      const body = await readBody(req);
      const experiment = body.experiment || createExperiment(body.report, { label: body.label || "" });
      const validation = validateExperiment(experiment);
      if (!validation.valid) return json(res, 422, { error: "Experiment validation failed", issues: validation.issues });
      const format = String(body.format || "json").toLowerCase();
      const filename = `combatlab-${experiment.kind}-experiment.${format === "csv" ? "csv" : "json"}`;
      if (format === "csv") {
        res.writeHead(200, { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${filename}"`, "cache-control": "no-store" });
        return res.end(toCSV(experiment));
      }
      if (format !== "json") return json(res, 400, { error: "format must be json or csv" });
      res.writeHead(200, { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="${filename}"`, "cache-control": "no-store" });
      return res.end(JSON.stringify(experiment, null, 2));
    }
    if (req.method === "POST" && url.pathname === "/api/experiments/import") {
      const body = await readBody(req);
      const experiment = body.experiment || body;
      const validation = validateExperiment(experiment);
      if (!validation.valid) return json(res, 422, { error: "Imported experiment is invalid", issues: validation.issues });
      return json(res, 200, { valid: true, kind: experiment.kind, label: experiment.label || "", createdAt: experiment.createdAt || null, profile: experiment.profile, report: experiment.report });
    }
    if (req.method === "POST" && url.pathname === "/api/experiments/compare") {
      const body = await readBody(req);
      try { return json(res, 200, compareExperiments(body.baseline, body.candidate)); }
      catch (error) { return json(res, 422, { error: error.message }); }
    }
    if (req.method === "POST" && url.pathname === "/api/batch") {
      const body = await readBody(req);
      const report = await runProfileBatch(profile, {
        battles: Number(body.battles ?? 10), startSeed: Number(body.startSeed ?? 1),
        maxTurns: Number(body.maxTurns ?? DEFAULT_MAX_TURNS), policy: requestPolicy(body),
      });
      return json(res, 200, report);
    }
    if (req.method === "POST" && url.pathname === "/api/start") {
      const preflight = validateContentProfile(profile);
      if (!preflight.valid) return json(res, 422, preflight);
      return json(res, 200, await startBattle(await readBody(req)));
    }
    if (req.method === "POST" && url.pathname === "/api/action") {
      const body = await readBody(req);
      if (!session?.pending || !resolveDecision) throw new Error("No player action is currently awaiting input.");
      validateDecision(session.pending, body.decision);
      const resolve = resolveDecision; resolveDecision = null;
      session.pending = null; session.phase = "resolving";
      resolve(body.decision);
      return json(res, 200, { ok: true });
    }
    if (req.method === "POST" && url.pathname === "/api/reset") {
      if (session?.battle) session.battle.close();
      session = null; resolveDecision = null; diagnosticsCache = null;
      return json(res, 200, snapshot());
    }
    let relative;
    try { relative = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1)); }
    catch { return json(res, 400, { error: "Invalid URL path encoding." }); }
    const file = path.resolve(ROOT, relative);
    const relativeFile = path.relative(ROOT, file);
    if (relativeFile === ".." || relativeFile.startsWith(`..${path.sep}`) || path.isAbsolute(relativeFile)) {
      return json(res, 403, { error: "Forbidden" });
    }
    const allowedStatic = ["index.html", "app.js", "app.mjs", "style.css"].includes(relativeFile) ||
      relativeFile.startsWith(`modules${path.sep}`) || relativeFile.startsWith(`styles${path.sep}`) ||
      relativeFile.startsWith(`assets${path.sep}`);
    if (!allowedStatic) return json(res, 404, { error: "Not found" });
    fs.readFile(file, (error, data) => {
      if (error) {
        // Missing shared portraits/icons use a silhouette. Missing profile art remains a 404
        // so the client can try the matching shared fallback asset.
        const sharedPortraits = `assets${path.sep}shared${path.sep}characters${path.sep}portraits${path.sep}`;
        const sharedIcons = `assets${path.sep}shared${path.sep}units${path.sep}icons${path.sep}`;
        if ((relativeFile.startsWith(sharedPortraits) || relativeFile.startsWith(sharedIcons)) && path.extname(file) === ".webp") {
          return fs.readFile(path.join(ROOT, "assets", "shared", "placeholder.svg"), (fallbackError, fallback) => {
            if (fallbackError) return json(res, 404, { error: "Not found" });
            res.writeHead(200, { "content-type": staticTypes[".svg"], "cache-control": "no-cache", "x-portrait-fallback": "1" });
            res.end(fallback);
          });
        }
        return json(res, 404, { error: "Not found" });
      }
      res.writeHead(200, { "content-type": staticTypes[path.extname(file)] || "application/octet-stream", "cache-control": "no-cache" });
      res.end(data);
    });
  } catch (error) {
    const status = Number.isInteger(error.statusCode) ? error.statusCode : 500;
    json(res, status, { error: error.message || "Internal server error." });
  }
});
server.listen(PORT, "127.0.0.1", () => console.log(`Combat Lab is running (${profile.name} profile) at http://127.0.0.1:${PORT}`));
