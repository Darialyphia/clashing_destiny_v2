import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { anywhereTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { SimpleSupplyModifier } from '../../../../modifier/modifiers/simple-supply-modifier';
import { AI_SCORE } from '../../../../ai/ai-score';
import {
  evaluateCardsGained,
  evaluateManaGained,
  isLastTurn
} from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';

const CONFIG = {
  CARDS_RESERVED: 1,
  SUPPLY: 1
};

const getCardsToReserve = (card: AnyCard) =>
  Math.min(CONFIG.CARDS_RESERVED, card.player.cardManager.remainingCardsInMainDeck);

const getReserveSizeAfter = (card: AnyCard) =>
  card.player.cardManager.reserve.size + getCardsToReserve(card);

export const innerOasis: SpellBlueprint = {
  id: 'inner-oasis',
  name: 'Inner Oasis',
  description: dedent /*html*/ `
  <rt-keyword>Reserve</rt-keyword> a card, then give all cards in your Reserve +${CONFIG.SUPPLY} Supply.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/inner-oasis'),
  sounds: {
    play: 'sfx_spell_tranquility'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (_game, card) => getReserveSizeAfter(card) > 0,
  getTargets: (game, card) =>
    anywhereTargetRules.getTargets({
      game,
      card,
      canCancel: true,
      aiHints: { shouldPick: () => 1 }
    }),
  async onInit() {},
  async onPlay(game, card) {
    const { cardManager } = card.player;
    await cardManager.drawIntoReserve(CONFIG.CARDS_RESERVED);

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
      evaluateManaGained(player, player, getReserveSizeAfter(card) * CONFIG.SUPPLY)
    );
  })
};
