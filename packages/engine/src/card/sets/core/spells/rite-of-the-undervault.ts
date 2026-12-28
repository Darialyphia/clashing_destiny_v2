import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { anywhereTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateCardsGained } from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';
import { SimpleSupplyModifier } from '../../../../modifier/modifiers/simple-supply-modifier';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  RESERVE_SIZE: 3
};

const getCardsToReserve = (card: AnyCard) => {
  const { reserve, remainingCardsInMainDeck } = card.player.cardManager;
  return Math.max(
    0,
    Math.min(CONFIG.RESERVE_SIZE - reserve.size, remainingCardsInMainDeck)
  );
};

export const riteOfTheUndervault: SpellBlueprint = {
  id: 'rite-of-the-undervault',
  name: 'Rite of the Undervault',
  description: dedent /*html*/ `
  <rt-keyword>Reserve</rt-keyword> cards until you have ${CONFIG.RESERVE_SIZE} in your Reserve, then give all cards in your reserve -1 Supply.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/rite-of-the-undervault'),
  sounds: {
    play: 'sfx_spell_manavortex'
  },
  fx: {
    play: spriteFx({
      cast: [
        {
          type: 'distortion',
          shape: 'vortex',
          radius: 70,
          duration: 2000,
          color: '#ff64ff',
          offset: { x: 0, y: 50 }
        },
        { sprite: 'fx_f4_riteundervault', animation: 'default', offset: { x: 0, y: 50 } },
        { type: 'light', color: '#e100ff', duration: 4640 }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 5,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (_game, card) => getCardsToReserve(card) > 0,
  getTargets: (game, card) =>
    anywhereTargetRules.getTargets({
      game,
      card,
      canCancel: true,
      aiHints: { shouldPick: () => 1 }
    }),
  async onInit() {},
  async onPlay(game, card) {
    await card.player.cardManager.drawIntoReserve(getCardsToReserve(card));

    for (const reservedCard of card.player.cardManager.reserve) {
      await reservedCard.modifiers.add(
        new SimpleSupplyModifier('rit-of-the-undervault', game, card, { amount: -1 })
      );
    }
  },
  aiHints: spellPersona((_game, card) =>
    evaluateCardsGained(card.player, card.player, getCardsToReserve(card))
  )
};
