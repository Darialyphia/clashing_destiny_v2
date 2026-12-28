import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { battlefieldTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { Game } from '../../../../game/game';
import {
  BATTLEFIELD_ZONES,
  evaluateMinionRecalled,
  evaluateMinionsLeaving,
  type BattlefieldZone
} from '../../../../ai/evaluation';
import { getMinionsAt } from '../../../../ai/minion-traits';
import { spellPersona } from '../../../../ai/spell-personas';
import { chosenBattlefield, spriteFx } from '../../../sprite-fx';

// the other ones stay where they are: the hand of their owner has no room left for them
const getRecalledMinions = (card: AnyCard, zone: BattlefieldZone) =>
  [card.player, card.player.opponent].flatMap(owner =>
    [...getMinionsAt(card.player, zone), ...getMinionsAt(card.player.opponent, zone)]
      .filter(minion => minion.owner.equals(owner))
      .slice(0, owner.cardManager.getRoomInHand(card))
  );

// recalls allies too: those count against it
const evaluateReiki = (game: Game, card: AnyCard, zone: BattlefieldZone) => {
  const recalled = getRecalledMinions(card, zone);
  return (
    evaluateMinionsLeaving(game, card.player, zone, recalled) +
    recalled.reduce(
      (total, minion) => total + evaluateMinionRecalled(game, card.player, minion),
      0
    )
  );
};

export const twilightReiki: SpellBlueprint = {
  id: 'twilight-reiki',
  name: 'Twilight Reiki',
  description: dedent /*html*/ `
  <rt-keyword>Recall</rt-keyword> all minions at target battlefield.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/twilight-reiki'),
  sounds: {
    play: 'sfx_spell_immolation_a'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f2_twilightreiki', animation: 'default', offset: { x: 0, y: 10 } },
        { type: 'light', color: '#ffffff', duration: 2560 }
      ],
      castAt: chosenBattlefield
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 5,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (_game, card) =>
    BATTLEFIELD_ZONES.some(zone => getRecalledMinions(card, zone).length > 0),
  getTargets: (game, card) =>
    battlefieldTargetRules.getTargets({
      game,
      card,
      label: 'Select a battlefield',
      canCancel: true,
      predicate: ({ space }) =>
        getRecalledMinions(card, space.position.zone as BattlefieldZone).length > 0,
      aiHints: {
        shouldPick: space =>
          evaluateReiki(game, card, space.position.zone as BattlefieldZone)
      }
    }),
  async onInit() {},
  async onPlay(_game, card, targets) {
    const [space] = targets.spaces;
    if (!space) return;

    const zone = space.position.zone as BattlefieldZone;
    for (const minion of getRecalledMinions(card, zone)) {
      // the effects of the other ones leaving may have moved or destroyed it
      if (minion.location !== zone) continue;
      await minion.addToHand();
    }
  },
  aiHints: spellPersona((game, card) =>
    Math.max(...BATTLEFIELD_ZONES.map(zone => evaluateReiki(game, card, zone)))
  )
};
