async function selectPlayerRoster({ state, selectPartyCharacters, selectPartyFaction, partyFactory, partyOrder, deploymentSelector, content, sideId, statSet, say }) {
    let allyRoster;
    let selectedParty;
    if (selectPartyCharacters) {
      const availableRoster = content.createPlayableRoster({ side: "ally", sideId, statSet });
      selectedParty = await deploymentSelector.selectMixedFormation(availableRoster, {
        activeCount: state.party.maxActive,
        maxPartySize: 5,
      });
      // Only selected members are initialized and receive battle-start passives.
      allyRoster = selectedParty;
      say(`Formation assembled from ${[...new Set(selectedParty.map((actor) => actor.faction))].join(" + ")}.`);
    } else {
      let selectedPartyFactory = partyFactory;
      if (!selectedPartyFactory && !selectPartyFaction) {
        throw new TypeError("No player party: pass partyFactory, or enable selectPartyCharacters / selectPartyFaction.");
      }
      if (selectPartyFaction) {
        const faction = await deploymentSelector.selectFaction(
          content.playableFactions.map(({ id, label }) => ({ id, label })),
        );
        selectedPartyFactory = content.playableFactions.find((entry) => entry.id === faction)?.factory;
        if (!selectedPartyFactory) throw new Error(`Selected faction "${faction}" is not registered.`);
        say(`Selected faction: ${content.playableFactions.find((entry) => entry.id === faction).label}.`);
      }
      allyRoster = selectedPartyFactory({ side: "ally", sideId, statSet });
      if (!Array.isArray(allyRoster) || allyRoster.length < 1) {
        throw new TypeError("partyFactory must return at least one combatant.");
      }
      selectedParty = partyOrder
        ? orderRoster(allyRoster, partyOrder)
        : await deploymentSelector.selectFormation(allyRoster, state.party.maxActive);
    }
  return { allyRoster, selectedParty };
}

function orderRoster(roster, ids) {
  const byId = new Map(roster.map((actor) => [actor.id, actor]));
  const unique = new Set(ids);
  if (unique.size !== ids.length || ids.length !== roster.length || !ids.every((id) => byId.has(id))) {
    throw new Error(`partyOrder must list each roster member exactly once (${roster.map((actor) => actor.id).join(", ")}).`);
  }
  return ids.map((id) => byId.get(id));
}

module.exports = { selectPlayerRoster, orderRoster };
