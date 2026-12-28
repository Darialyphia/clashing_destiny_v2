import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { anywhereTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import {
  EnhanceModifier,
  isEnhanced
} from '../../../../modifier/modifiers/enhance.modifier';
import { SimpleSupplyModifier } from '../../../../modifier/modifiers/simple-supply-modifier';
import { AI_SCORE } from '../../../../ai/ai-score';
import {
  evaluateCardsGained,
  evaluateManaGained,
  isLastTurn
} from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  SUPPLY: 1,
  ENHANCE: 4,
  ENHANCED_RESERVED_CARDS: 1
};

// what the enhanced version reserves before giving the Supply: nothing with an empty deck
const getCardsToReserve = (card: AnyCard) =>
  isEnhanced(card)
    ? Math.min(
        CONFIG.ENHANCED_RESERVED_CARDS,
        card.player.cardManager.remainingCardsInMainDeck
      )
    : 0;

const getBoostedCardsCount = (card: AnyCard) =>
  card.player.cardManager.reserve.size + getCardsToReserve(card);

export const innerOasis: SpellBlueprint = {
  id: 'inner-oasis',
  name: 'Inner Oasis',
  description: dedent /*html*/ `
  <rt-keyword>Enhance ${CONFIG.ENHANCE}</rt-keyword>: Reserve a card.
  Give all cards in your <rt-keyword>Reserve</rt-keyword> +${CONFIG.SUPPLY} Supply.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/inner-oasis'),
  sounds: {
    play: 'sfx_spell_tranquility'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          sprite: 'fx_f1_divinebond',
          animation: 'default',
          offset: { x: 0, y: 10 },
          tint: '#c86400',
          reverse: true
        },
        { sprite: 'fx_cleanse', animation: 'ripples', offset: { x: 0, y: -25 } },
        { sprite: 'fx_swirl', animation: 'swirlloop', offset: { x: 0, y: 62.5 } },
        {
          sprite: 'fx_bluewatersplash',
          animation: 'default',
          offset: { x: 0, y: -17.5 }
        }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (_game, card) => getBoostedCardsCount(card) > 0,
  getTargets: (game, card) =>
    anywhereTargetRules.getTargets({
      game,
      card,
      canCancel: true,
      aiHints: { shouldPick: () => 1 }
    }),
  async onInit(game, card) {
    await card.modifiers.add(new EnhanceModifier(game, card, { amount: CONFIG.ENHANCE }));
  },
  async onPlay(game, card) {
    const { cardManager } = card.player;
    // reserved first, so that it gets the Supply too
    await cardManager.drawIntoReserve(getCardsToReserve(card));

    for (const reservedCard of cardManager.reserve) {
      await reservedCard.modifiers.add(
        new SimpleSupplyModifier('inner-oasis', game, card, { amount: CONFIG.SUPPLY })
      );
    }
  },
  aiHints: spellPersona((game, card) => {
    // it only pays off next turn
    if (isLastTurn(game)) return AI_SCORE.PASS;
    const { player } = card;
    return (
      evaluateCardsGained(player, player, getCardsToReserve(card)) +
      evaluateManaGained(player, player, getBoostedCardsCount(card) * CONFIG.SUPPLY)
    );
  })
};
