"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const { readUiStyles } = require('./helpers/uiStyles.js');

const readUi = () => [ 'adapters/browser/app.mjs', ...require('node:fs').readdirSync('adapters/browser/modules').map((n) => 'adapters/browser/modules/' + n) ].map((p) => require('node:fs').readFileSync(p, 'utf8')).join('\n').replace(/ctx\./g, '');
test("arena cards expose only HP and MP resource bars and values", () => {
  const ui = read("adapters/browser/modules/combatPresentation.mjs");
  assert.match(ui, /bar\(unit\.hp, unit\.maxHp\)[\s\S]*?\$\{bar\(unit\.mp, unit\.maxMp, "mp"\)\}/);
  assert.doesNotMatch(ui, /unit-statline/);
  assert.match(ui, /roleBadges\(/);
});

test("role badges use profile artwork instead of generated inline SVG", () => {
  const roles = read("adapters/browser/modules/roleIcons.mjs");
  const legacyRoles = read("ui/web/modules/roleIcons.mjs");
  const assets = read("adapters/browser/modules/contentAssets.mjs");
  const presentation = read("adapters/browser/modules/combatPresentation.mjs");
  const deployment = read("adapters/browser/modules/deployment.mjs");
  assert.doesNotMatch(roles, /<svg/);
  assert.doesNotMatch(legacyRoles, /<svg/);
  assert.match(roles, /assetIconList/);
  assert.match(assets, /factions/);
  assert.match(assets, /masteries/);
  assert.doesNotMatch(presentation, /unit-faction-icons|factionArt/);
  assert.match(presentation, /unit-mastery-icons/);
  assert.match(read("adapters/browser/app.mjs"), /lineup-faction-icons/);
  assert.match(deployment, /hero-asset-rail/);
});

test("Lineup and arena status share the same character icon asset path", () => {
  const assets = read("adapters/browser/modules/contentAssets.mjs");
  const presentation = read("adapters/browser/modules/combatPresentation.mjs");
  const initiative = read("adapters/browser/modules/initiative.mjs");
  const app = read("adapters/browser/app.mjs");
  assert.match(assets, /export function unitIconUrl\(unitId\)/);
  assert.match(presentation, /const iconPath = unitIconUrl\(unit\.id\)/);
  assert.match(initiative, /const source = unitIconUrl\(id\)/);
  assert.match(app, /src="\$\{esc\(unitIconUrl\(unit\.id\)\)\}"/);
  assert.doesNotMatch(presentation + app, /\/unit-icons\//);
});


test("LOTC faction labels resolve to supplied emblem filenames", async () => {
  const { contentAssetUrl } = await import("../adapters/browser/modules/contentAssets.mjs");
  const expected = {
    "dracona": "dracona",
    "lightHarbinger": "lightharbingers",
    "Light Harbingers": "lightharbingers",
    "Forgesteel Concord": "forgesteel",
    "Abyssal Order": "abyssal",
    "Umbrakith Dominion": "umbrakith",
    "Former Solaraenian Kingdom": "solaraenian",
    "Bloomforge Order": "bloomforge",
    "Tidecaller's Covenant": "tidecallers",
    "magellion": "magellion",
    "solaraenian": "solaraenian",
    "tidecallers": "tidecallers",
    "umbrakith": "umbrakith",
    "vulpheirian": "vulpheirian",
  };
  for (const [label, filename] of Object.entries(expected)) {
    assert.equal(contentAssetUrl("lotc", "factions", label), `/assets/profiles/lotc/factions/${filename}.webp`, label);
  }
});

test("roster portrait CSS does not override nested faction, role or mastery icons", () => {
  const css = read("adapters/browser/styles/arena.css");
  assert.match(css, /\.hero-art\s*>\s*img/);
  assert.doesNotMatch(css, /\.hero-art\s+img/);
  assert.match(css, /\.hero-card:hover\s+\.hero-art\s*>\s*img/);
});

test("FOD faction labels resolve to the supplied Phantom, GAT and Serpent emblems", async () => {
  const { contentAssetUrl } = await import("../adapters/browser/modules/contentAssets.mjs");
  assert.equal(contentAssetUrl("fod", "factions", "Phantom Rebellion"), "/assets/profiles/fod/factions/phantom.webp");
  assert.equal(contentAssetUrl("fod", "factions", "Serpent Syndicate"), "/assets/profiles/fod/factions/serpent.webp");
  assert.equal(contentAssetUrl("fod", "factions", "G.A.T"), "/assets/profiles/fod/factions/gat.webp");
});

test("formation composition uses readable role, faction and mastery labels instead of icon badges", () => {
  const composition = read("adapters/browser/modules/composition.mjs");
  const css = read("adapters/browser/styles/analysis.css");
  assert.match(composition, /composition-option-meta-line/);
  assert.match(composition, /ROLE/);
  assert.match(composition, /FACTION/);
  assert.match(composition, /MASTERY/);
  assert.doesNotMatch(composition, /roleBadges|assetIconList|composition-option-assets/);
  assert.match(css, /\.composition-option-meta-line/);
});

test("Lineup skill art resolves from key, category or skill order", () => {
  const app = read("adapters/browser/app.mjs");
  assert.match(app, /function resolveLineupSkillSlot\(skill, index\)/);
  assert.match(app, /category\.includes\("ultimate"\)/);
  assert.match(app, /category\.match\(\/skill/);
  assert.match(app, /lineupArt\(slot, "lineup-ability-art"\)/);
});

test("lineup modal is wired beside the battle log and split by team", () => {
  const html = read("adapters/browser/index.html");
  const app = readUi();
  assert.match(html, /id="lineup-toggle"/);
  assert.match(html, /id="lineup-modal"/);
  assert.match(app, /renderTeam\("Ally lineup"/);
  assert.match(app, /renderTeam\("Enemy lineup"/);
  assert.match(app, /lineup-close/);
});

test("battle snapshots provide ability descriptions to the lineup reference", () => {
  const server = read("adapters/browser/server.js");
  assert.match(server, /passiveDescription,/);
  assert.match(server, /skills: characterSkills\.length \? characterSkills : enemySkills/);
  assert.match(server, /enemyDefinition\.passive/);
  assert.match(server, /description: skill\.description \|\| skill\.desc/);
});

test("defeated units are retained briefly for combat impact animation", () => {
  const app = readUi();
  const presentation = read("adapters/browser/modules/combatPresentation.mjs");
  assert.match(app, /retainedDefeated\.set\(defeatedId/);
  assert.match(app, /while \(fxRunning \|\| fxQueue\.length\)/);
  assert.match(presentation, /isRetained\(unit\.id\)/);
});

test("status feedback uses color-coded edge glows and respects reduced motion", () => {
  const css = readUiStyles(root);
  assert.match(css, /\.unit-portrait\.status-feedback\.buff/);
  assert.match(css, /\.unit-portrait\.status-feedback\.debuff/);
  assert.match(css, /@keyframes status-edge-glow/);
  assert.match(css, /@keyframes status-elemental-wash/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.doesNotMatch(css, /@keyframes status-shimmer/);
  assert.match(css, /\.summon-card\s*\{[^}]*outline:\s*0\s*!important/s);
});


test("combat input stays locked while turns resolve and only restores targetable controls", () => {
  const app = read("adapters/browser/app.mjs");
  assert.match(app, /MIN_TURN_INPUT_LOCK_MS/);
  assert.match(app, /function setTurnInputLock\(locked\)/);
  assert.match(app, /data\.pending\)\s*\{\s*busy = Boolean\(lastDecisionAt/);
  assert.match(app, /button\.dataset\.turnLockWasEnabled/);
  assert.match(app, /card\.disabled = locked \|\| !card\.classList\.contains\("targetable"\)/);
});

test("arena character identity is overlaid on the portrait with a bottom fade", () => {
  const presentation = read("adapters/browser/modules/combatPresentation.mjs");
  const css = read("adapters/browser/styles/arena.css");
  assert.match(presentation, /class="unit-identity"/);
  assert.match(presentation, /class="unit-role-label"/);
  assert.match(css, /\.unit-portrait::after[\s\S]*?linear-gradient\([\s\S]*?#101722/s);
  assert.match(css, /\.unit-identity\s*\{/);
});


test("roster selection hero info is layered over the portrait artwork", () => {
  const deployment = read("adapters/browser/modules/deployment.mjs");
  const css = read("adapters/browser/styles/arena.css");
  assert.match(deployment, /<div class="hero-art">[\s\S]*?<div class="hero-info">[\s\S]*?<div class="hero-name">/);
  assert.match(css, /\.hero-info\s*\{[\s\S]*?position:\s*absolute/);
  assert.match(css, /\.hero-art::after\s*\{[\s\S]*?linear-gradient\([\s\S]*?#101722/s);
  assert.match(css, /\.hero-card\.selected\s*\{/);
});

test("profile selector has no redundant caption and fullscreen stays icon-only", () => {
  const html = read("adapters/browser/index.html");
  const header = html.slice(html.indexOf('<header class="topbar">'), html.indexOf("</header>"));
  const fullscreen = html.match(/<button[^>]*id="arena-fullscreen"[^>]*>[\s\S]*?<\/button>/)?.[0] || "";
  const workspace = read("adapters/browser/modules/workspace.mjs");
  const css = read("adapters/browser/styles/shared-ui.css");
  assert.doesNotMatch(header, /<label[^>]*for="profile-select"/i);
  assert.doesNotMatch(header, />\s*CONTENT PROFILE\s*</i);
  assert.match(header, /id="profile-select"/);
  assert.match(fullscreen, /aria-label="Enter fullscreen"/);
  assert.match(fullscreen, />⛶<\/button>/);
  assert.doesNotMatch(fullscreen, /FULLSCREEN/);
  assert.match(workspace, /active \? "Exit fullscreen" : "Enter fullscreen"/);
  assert.match(css, /grid-template-columns: minmax\(140px, 220px\)/);
});


test("ultimate cinematic keeps character artwork opaque while the backdrop remains translucent", () => {
  const css = read("adapters/browser/styles/arena.css");
  const overrides = read("adapters/browser/styles/asset-overrides.css");
  const app = read("adapters/browser/app.mjs");
  assert.match(css, /\.ultimate-cinematic\.is-active\s*\{[^}]*opacity:\s*1/s);
  assert.match(overrides, /\.ultimate-art-wrap img\s*\{[^}]*opacity:\s*1/s);
  assert.match(overrides, /\.ultimate-cinematic-backdrop\s*\{[^}]*opacity:\s*1/s);
  assert.match(overrides, /rgba\(7, 12, 22, \.16\)/);
  assert.match(overrides, /rgba\(7, 12, 22, \.30\)/);
  assert.match(overrides, /@keyframes ultimate-fullscreen-enter\s*\{\s*from \{ transform:/);
  assert.doesNotMatch(overrides, /@keyframes ultimate-fullscreen-enter[\s\S]*?opacity:/);
  assert.match(overrides, /background:\s*none/);
  assert.match(app, /overlay\.classList\.add\("is-active"\)/);
});


test("ultimate cut-in shows one portrait and a skill name for ally or enemy ultimates", () => {
  const html = read("adapters/browser/index.html");
  const app = read("adapters/browser/app.mjs");
  const css = read("adapters/browser/styles/arena.css");
  const server = read("adapters/browser/server.js");
  const banner = html.slice(html.indexOf('id="ultimate-cinematic"'), html.indexOf('id="toast"'));
  const handler = app.slice(app.indexOf("function processPresentationEvents"), app.indexOf("function renderBattle"));
  assert.equal((banner.match(/id="ultimate-portrait"/g) || []).length, 1);
  assert.doesNotMatch(banner, /ultimate-portrait-right|ultimate-actor|ultimate-description|ultimate-kicker/);
  assert.match(banner, /id="ultimate-title"/);
  assert.match(handler, /skillCategory\.includes\("ultimate"\)/);
  assert.match(handler, /skillName\.startsWith\("ultimate:"\)/);
  assert.match(handler, /if \(actor && isUltimate\) showUltimateCinematic\(actor, skill\)/);
  assert.doesNotMatch(handler, /actor\?\.side === "ally"/);
  assert.match(app, /fullscreenHost\.append\(overlay\)/);
  assert.match(app, /document\.addEventListener\("fullscreenchange", syncUltimateOverlayFullscreenHost\)/);
  assert.match(app, /stage\?\.classList\.contains\("fullscreen-fallback"\)/);
  assert.match(app, /characters\/covers\//);
  assert.match(app, /assets\/shared\/units\/icons\//);
  assert.match(server, /isUltimate: Boolean\(skill\.isUltimate\)/);
  assert.match(css, /\.battle-stage:fullscreen \.ultimate-cinematic,\s*\.battle-stage\.fullscreen-fallback \.ultimate-cinematic\s*\{/);
  assert.doesNotMatch(css, /ultimate-art-right|ultimate-portrait-right/);
});


test("ultimate banner fills the viewport with a translucent fade and side-aware skill title", () => {
  const app = read("adapters/browser/app.mjs");
  const css = read("adapters/browser/styles/arena.css");
  const finalStyles = css.slice(css.indexOf("/* Full-screen ultimate presentation."));
  assert.match(app, /overlay\.classList\.toggle\("ultimate-cinematic--enemy", actor\.side === "enemy"\)/);
  assert.match(app, /actor\.skillSet \|\| actor\.id/);
  assert.match(finalStyles, /width: 100vw/);
  assert.match(finalStyles, /height: 100dvh/);
  assert.match(finalStyles, /rgba\(7, 12, 22, \.18\)/);
  assert.match(read("adapters/browser/styles/asset-overrides.css"), /opacity:\s*1\s*!important/);
  assert.match(finalStyles, /\.ultimate-cinematic--enemy \.ultimate-copy/);
  assert.match(finalStyles, /clip-path: none !important/);
  assert.match(finalStyles, /overflow: visible !important/);
});


test("profile art is separated into splash covers and card portraits", () => {
  const app = read("adapters/browser/app.mjs");
  const server = read("adapters/browser/server.js");
  const assets = read("adapters/browser/assets/README.md");
  assert.match(app, /characters\/covers/);
  assert.match(app, /characters\/portraits/);
  assert.match(server, /contentProfile: \{ id: profile\.id/);
  assert.match(assets, /characters\/covers/);
  assert.match(assets, /skills/);
  assert.match(assets, /factions/);
  assert.match(assets, /roles/);
  assert.match(assets, /masteries/);
});

test("both profiles have the complete organized UI asset category layout", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const root = path.resolve(__dirname, "..", "adapters", "browser", "assets", "profiles");
  for (const profile of ["lotc", "fod"]) {
    for (const folder of [
      "characters/covers",
      "characters/portraits",
      "skills",
      "factions",
      "roles",
      "masteries",
    ]) {
      assert.ok(fs.existsSync(path.join(root, profile, folder)), `${profile}/${folder} should exist`);
    }
  }
});
