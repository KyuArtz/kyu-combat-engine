const test = require("node:test");
const assert = require("node:assert/strict");
const { loadProfile } = require("../content/profiles/index.js");
const { createHeadlessUI } = require("../core/headlessUI");
const { createEventBus } = require("../core/eventBus");

test("Meo-9 is summoned with 1000 HP so a single enemy hit cannot delete it", async () => {
  const profile = loadProfile("fod");
  const ids = ["elishia", "jazen", "zackry"];
  const events = createEventBus({ record: true });
  let summonedHp = null;
  events.on("ActorSummoned", (event) => {
    const summon = battle.state.actors.find(
      (actor) => actor.id === event.actorId,
    );
    if (summon?.name === "Meo-9")
      summonedHp = { hp: summon.hp, max: summon.stats.HP };
  });
  const battle = profile.createBattle({
    ui: createHeadlessUI(),
    output: { log() {} },
    events,
    seed: 2,
    maxTurns: 24,
    partyFactory: () => ids.map((id) => profile.createActor(id, "ally")),
    partyOrder: ids,
    maxActive: 3,
    controllers: {
      player: {
        chooseAction(view) {
          const meo =
            view.actor.id === "elishia" &&
            view.actions.find(
              (a) => a.type === "skill" && a.key === "skill3" && a.usable,
            );
          if (meo) return { type: "skill", skillKey: meo.key };
          const basic = view.actions.find((a) => a.type === "basic");
          return { type: "basic", targetId: basic.targets[0] };
        },
      },
    },
  });
  try {
    await battle.run();
  } catch (error) {
    if (error.code !== "BATTLE_TURN_LIMIT") throw error;
  }
  battle.close();
  assert.deepEqual(summonedHp, { hp: 1000, max: 1000 });
});
