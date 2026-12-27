import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { cardsInAllyDiscardPile, defaultCardArt, isMinion } from '../../../card-utils';
import type { MinionCard } from '../../../entities/minion.entity';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { onEnterTrait } from '../../../../ai/minion-traits';
import {
  evaluateCardsGained,
  evaluateMinionStatsInHand
} from '../../../../ai/evaluation';

const CONFIG = {
  CARDS_MILLED: 3
};

export const skullProphet: MinionBlueprint = {
  id: 'skull-prophet',
  name: 'Skull Prophet',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> <rt-keyword>Mill ${CONFIG.CARDS_MILLED}</rt-keyword>, then you may <rt-keyword>Reserve</rt-keyword> a minion from your discard pile.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/skull-prophet'),
  sounds: {
    play: 'sfx_unit_deploy_2',
    attack: 'sfx_neutral_dragonlark_attack_swing',
    dealDamage: 'sfx_neutral_dragonlark_attack_impact',
    takeDamage: 'sfx_neutral_dragonlark_hit',
    death: 'sfx_neutral_dragonlark_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          await card.player.cardManager.mill(CONFIG.CARDS_MILLED);
          if (!cardsInAllyDiscardPile.canPlay(game, card, { predicate: isMinion }))
            return;

          const result = await cardsInAllyDiscardPile.getTargets<MinionCard, false>(
            game,
            card,
            {
              player: card.player,
              predicate: isMinion,
              minChoiceCount: 0,
              maxChoiceCount: 1,
              label: 'You may choose a minion to Reserve',
              timeoutFallback: [],
              canCancel: false,
              aiHints: {
                shouldPick: (_game, _player, candidate) =>
                  evaluateMinionStatsInHand(candidate as MinionCard)
              }
            }
          );
          if (result.cancelled) return;

          const [minion] = result.result[card.player.id].cards;
          await minion?.addToReserve();
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEnterTrait((_game, card) => {
      const { discardPile, mainDeck } = card.player.cardManager;
      const canFindMinion = mainDeck.remaining > 0 || [...discardPile].some(isMinion);
      return canFindMinion ? evaluateCardsGained(card.player, card.player) : 0;
    })
  )
};
