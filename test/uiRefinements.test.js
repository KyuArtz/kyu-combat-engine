"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const { readUiStyles } = require('./helpers/uiStyles.js');

test("Combat Lab displays the package release version", () => {
  const version = require("../package.json").version;
  assert.ok(read("adapters/browser/index.html").includes(`<b>${version}</b>`));
});

const readUi = () => [ 'adapters/browser/app.mjs', ...require('node:fs').readdirSync('adapters/browser/modules').map((n) => 'adapters/browser/modules/' + n) ].map((p) => require('node:fs').readFileSync(p, 'utf8')).join('\n').replace(/ctx\./g, '');
test("arena cards expose only HP and MP resource bars and values", () => {
  const ui = read("adapters/browser/modules/combatPresentation.mjs");
  assert.match(ui, /bar\(unit\.hp, unit\.maxHp\)[\s\S]*?\$\{bar\(unit\.mp, unit\.maxMp, "mp"\)\}/);
  assert.doesNotMatch(ui, /unit-statline/);
  assert.doesNotMatch(ui, /roleBadges\(|assetIconList\(/);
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
  assert.doesNotMatch(presentation, /unit-mastery-icons|unit-asset-rail/);
  assert.match(read("adapters/browser/app.mjs"), /visualGroups\(unit/);
  assert.match(deployment, /hero-info-button/);
  assert.doesNotMatch(deployment, /hero-asset-rail|hero-ability|hero-stats/);
});

test("reference views group roles, factions and masteries", async () => {
  const { visualGroups } = await import("../adapters/browser/modules/visualGroups.mjs");
  const markup = visualGroups({ roles: ["mage"], factions: ["dracona"], masteries: ["fire"] }, "lotc", String);
  for (const category of ["Roles", "Factions", "Masteries"]) assert.match(markup, new RegExp(category));
  assert.match(markup, /roles\/mage/);
  assert.match(markup, /factions\/dracona/);
  assert.match(markup, /masteries\/fire/);
  assert.doesNotMatch(markup, /<p>/);
  assert.equal(visualGroups({}, "lotc", String), "");
});

test("unknown profiles use the shared image placeholder", async () => {
  const { assetIconList, FALLBACK_IMAGE_URL, unitIconUrl } = await import("../adapters/browser/modules/contentAssets.mjs");
  assert.ok(assetIconList(["mage"], "roles", "unknown", String).includes(FALLBACK_IMAGE_URL));
  assert.equal(unitIconUrl(""), FALLBACK_IMAGE_URL);
});

test("character accents resolve full faction names and aliases", async () => {
  const { colorFor } = await import("../adapters/browser/modules/factionColors.mjs");
  assert.deepEqual(colorFor("Light Harbingers"), colorFor("lightHarbinger"));
  assert.deepEqual(colorFor("Forgesteel Concord"), colorFor("forgesteel"));
  assert.deepEqual(colorFor("Phantom Rebellion"), colorFor("phantom"));
  assert.notDeepEqual(colorFor("Falcon Company"), colorFor("Unknown"));
});


test("role badges split comma- and slash-separated roles into distinct icons", async () => {
  const { roleBadges } = await import("../adapters/browser/modules/roleIcons.mjs");
  const markup = roleBadges(["versatile, mage"], (value) => value, "lotc");
  assert.match(markup, /assets\/profiles\/lotc\/roles\/versatile\.webp/);
  assert.match(markup, /assets\/profiles\/lotc\/roles\/mage\.webp/);
  assert.equal((markup.match(/class="asset-icon-badge role-badge"/g) || []).length, 2);
  assert.doesNotMatch(markup, /versatilemage/);
});

test("character role icons match their declared roles and all role artwork exists", async () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const { contentAssetUrl } = await import("../adapters/browser/modules/contentAssets.mjs");
  const lotc = JSON.parse(read("content/lotc/characterLotcData.json"));
  const fod = JSON.parse(read("content/fod/characterFodData.json"));
  const byId = (data, profile, id) => data.rosters[profile].find((entry) => entry.id === id);
  const iconNames = (entry) => entry.roleIcons.map((value) => path.basename(value).replace(/\.webp$/i, ""));

  const zenyxia = byId(lotc, "lotc", "zenyxia");
  assert.deepEqual(zenyxia.roles, ["versatile", "mage"]);
  assert.deepEqual(iconNames(zenyxia), ["versatile", "mage"]);
  assert.equal(lotc.charactersInfo.zenyxia.role, "Versatile / Mage");

  const blessica = byId(lotc, "lotc", "blessica");
  assert.deepEqual(iconNames(blessica), ["guardian", "healer"]);

  const lucaz = byId(fod, "fod", "lucaz");
  assert.deepEqual(iconNames(lucaz), ["juggernaut"]);

  for (const [profile, data] of [["lotc", lotc], ["fod", fod]]) {
    for (const character of data.rosters[profile]) {
      const declaredRoles = (character.roles || []).flatMap((role) => String(role).split(/[,/]/).map((part) => part.trim()).filter(Boolean));
      for (const role of declaredRoles) {
        const assetPath = path.join(root, "adapters/browser", contentAssetUrl(profile, "roles", role).replace(/^\//, ""));
        assert.ok(fs.existsSync(assetPath), `${profile}/${character.id} is missing role artwork for ${role}`);
      }
    }
  }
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

test("formation composition groups candidate icons and supports searching and clearing", () => {
  const composition = read("adapters/browser/modules/composition.mjs");
  const html = read("adapters/browser/index.html");
  const groups = read("adapters/browser/modules/visualGroups.mjs");
  assert.match(composition, /visualGroups\(c, ctx\.getProfileId\(\), ctx\.esc\)/);
  assert.match(composition, /filterCompositionPool/);
  assert.match(composition, /compositionCandidates\.clear\(\)/);
  assert.match(html, /id="composition-search"/);
  assert.match(html, /id="composition-clear"/);
  for (const label of ["Roles", "Factions", "Masteries"]) assert.ok(groups.includes(label));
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

test("status feedback uses border pulses and summon cards have no outline border", () => {
  const css = readUiStyles(root);
  const animations = read("adapters/browser/styles/animations.css");
  assert.match(animations, /@keyframes status-border-out/);
  assert.match(animations, /@keyframes status-border-in/);
  assert.doesNotMatch(animations, /@keyframes status-shimmer/);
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
  const transitions = read("adapters/browser/styles/arena.css");
  const app = read("adapters/browser/app.mjs");
  assert.match(css, /\.ultimate-cinematic\.is-active\s*\{[^}]*opacity:\s*1/s);
  assert.match(transitions, /\.ultimate-cinematic\.is-art-ready \.ultimate-art-wrap img\s*\{\s*opacity:\s*1/);
  assert.match(transitions, /transition:\s*opacity \.42s ease/);
  assert.match(transitions, /prefers-reduced-motion: reduce/);
  assert.match(css, /rgba\(7, 12, 22, \.18\)/);
  assert.match(css, /clip-path: none !important/);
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
  assert.match(css, /\.ultimate-cinematic\.is-active\s*\{\s*opacity:\s*1/);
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


test("attacker feedback uses a wave-banner hierarchy with readable damage and priority", async () => {
  const { formatAttackCaption: formatAdapter } = await import("../adapters/browser/modules/attackFx.mjs");
  const { formatAttackCaption: formatLegacy } = await import("../ui/web/modules/attackFx.mjs");
  const fx = { type: "damage", amount: 1234, absorbed: 50, why: "high threat, priority role" };
  const expected = {
    kicker: "",
    title: "Ren ▶ Vanguard",
    detail: "−1,234 DMG · 50 BLOCKED · PRIORITY: HIGH THREAT, PRIORITY ROLE",
  };
  assert.deepEqual(formatAdapter(fx, "Ren", "Vanguard", "ally"), { ...expected, detail: "1,234 · high threat, priority role" });
  assert.deepEqual(formatLegacy(fx, "Ren", "Vanguard", "ally"), { ...expected, kicker: "ALLY ATTACK" });
  assert.deepEqual(formatAdapter({ type: "damage", amount: 900, absorbed: 0 }, "Warden", "Feya", "enemy"), {
    kicker: "",
    title: "Warden ◀ Feya",
    detail: "900",
  });
  const adapterCss = read("adapters/browser/styles/analysis.css");
  const legacyCss = read("ui/web/styles/analysis.css");
  for (const css of [adapterCss, legacyCss]) {
    assert.match(css, /\.fx-caption-panel[\s\S]*?clip-path:\s*polygon\(/);
    const motion = css === adapterCss
      ? read("adapters/browser/styles/animations.css")
      : css;
    assert.match(motion, /\.fx-caption\.is-visible \.fx-caption-panel[\s\S]*?wave-banner-in/);
    assert.match(css, /\.fx-caption\.enemy \.fx-caption-panel[\s\S]*?background:/);
    assert.match(css, /@media \(max-width: 680px\)[\s\S]*?\.fx-caption-title/);
  }
  const attackFx = read("adapters/browser/modules/attackFx.mjs");
  assert.match(attackFx, /caption\.replaceChildren\(panel\)/);
  assert.match(attackFx, /captionCopy\.title/);
  assert.match(attackFx, /captionCopy\.detail/);
});


test("attacker banner restores directional Unicode arrows and keeps a compact wave-banner layout", async () => {
  const { formatAttackCaption } = await import("../adapters/browser/modules/attackFx.mjs");
  const fx = { type: "damage", amount: 1234, absorbed: 50, why: "HIGH THREAT" };
  const ally = formatAttackCaption(fx, "Ally", "Enemy", "ally");
  const enemy = formatAttackCaption(fx, "Enemy", "Ally", "enemy");
  assert.equal(ally.title, "Ally ▶ Enemy");
  assert.equal(enemy.title, "Enemy ◀ Ally");
  assert.equal(ally.detail, "1,234 · HIGH THREAT");
  assert.equal(enemy.detail, "1,234 · HIGH THREAT");

  for (const file of ["adapters/browser/styles/analysis.css", "ui/web/styles/analysis.css"]) {
    const css = read(file);
    assert.match(css, /\.fx-caption-panel\s*\{[^}]*flex-direction:\s*row/s);
    assert.match(css, /\.fx-caption-panel\s*\{[^}]*min-height:\s*30px/s);
    assert.match(css, /\.fx-caption-panel\s*\{[^}]*clip-path:\s*polygon/s);
    assert.doesNotMatch(css, /\.fx-caption-panel\s*\{[^}]*padding:\s*13px 24px 15px/s);
  }
});
