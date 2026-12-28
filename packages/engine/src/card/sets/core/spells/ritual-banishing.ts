import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  singleAllyMinionTargetRules,
  singleEnemyMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateDestroy, evaluateMinionThreatOnBoard } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';
import { spriteFx } from '../../../sprite-fx';

const isTarget = (minion: MinionCard) => minion.isOnBattlefield;

// the enemy is picked first: banishing it has to be worth the cheapest sacrifice
const banishing: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleAllyMinionTargetRules.canPlay(game, card)
      ? singleEnemyMinionTargetRules.getCandidates(game, card, isTarget)
      : [],
  evaluate: (game, card, target) =>
    // banished, not destroyed: the effects triggered by its destruction do not happen
    evaluateMinionThreatOnBoard(game, target) +
    Math.max(
      ...singleAllyMinionTargetRules
        .getCandidates(game, card)
        .map(ally => evaluateDestroy(game, card.player, ally))
    )
};

export const ritualBanishing: SpellBlueprint<MinionCard> = {
  id: 'ritual-banishing',
  name: 'Ritual Banishing',
  description: dedent /*html*/ `
  Destroy an ally minion to banish an enemy minion at a battlefield.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/ritual-banishing'),
  sounds: {
    play: 'sfx_f2tank_death'
  },
  fx: {
    play: spriteFx({
      cast: [{ type: 'light', color: '#e100ff', duration: 1000 }],
      applied: [
        { sprite: 'fx_f4_darkfiresacrifice', animation: 'default', reverse: true },
        {
          sprite: 'fx_f2_eightgates_purpleflame',
          animation: 'default',
          offset: { x: -5, y: 37.5 }
        }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) =>
    singleAllyMinionTargetRules.canPlay(game, card) &&
    singleEnemyMinionTargetRules.canPlay(game, card, isTarget),
  getTargets: async (game, card) => {
    const enemy = await singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      label: 'Select an enemy minion to banish',
      predicate: isTarget,
      timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isTarget
      ),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(banishing) }
    });
    if (enemy.cancelled) return { cancelled: true, result: null };

    const ally = await singleAllyMinionTargetRules.getTargets({
      game,
      card,
      label: 'Select an ally minion to destroy',
      timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      // always above passing, the cheapest sacrifice first: the AI already weighed it when it picked the enemy
      aiHints: {
        shouldPick: candidate => {
          const value = evaluateDestroy(game, card.player, candidate as MinionCard);
          return value > 0 ? 1 + value : 1 / (1 - value);
        }
      }
    });
    if (ally.cancelled) return { cancelled: true, result: null };

    return {
      cancelled: false,
      result: {
        cards: [...enemy.result.cards, ...ally.result.cards],
        spaces: [],
        effect: null
      }
    };
  },
  async onInit() {},
  async onPlay(_game, card, targets) {
    const [enemy, ally] = targets.cards;
    if (!enemy || !ally) return;

    await ally.destroy(card);
    // the sacrifice can trigger effects that got rid of it already
    if (!enemy.isOnBoard) return;
    await enemy.sendToBanishPile();
  },
  aiHints: targetedSpellPersona(banishing)
};
