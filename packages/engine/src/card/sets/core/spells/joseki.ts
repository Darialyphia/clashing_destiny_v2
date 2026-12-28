import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { anywhereTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateCardsGained } from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';
import {
  EnhanceModifier,
  isEnhanced
} from '../../../../modifier/modifiers/enhance.modifier';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  MAX_CARDS: 1,
  MAX_ENHANCED_CARDS: 2,
  ENHANCE_COST: 5
};

const getMaxCards = (card: AnyCard) =>
  isEnhanced(card) ? CONFIG.MAX_ENHANCED_CARDS : CONFIG.MAX_CARDS;

const getOtherCardsInHand = (card: AnyCard) =>
  card.player.cardManager.hand.filter(other => !other.equals(card));

// the cards the player could not play this turn anyway: every one put away is one more card drawn next turn
const getStuckCards = (card: AnyCard) =>
  getOtherCardsInHand(card).filter(
    other => other.manaCost > card.player.mana - card.manaCost
  );

export const joseki: SpellBlueprint = {
  id: 'joseki',
  name: 'Joseki',
  description: dedent /*html*/ `
  Put ${CONFIG.MAX_CARDS} card from your hand in your <rt-keyword>Reserve</rt-keyword>.
  <rt-keyword>Enhance ${CONFIG.ENHANCE_COST}</rt-keyword>: put up to ${CONFIG.MAX_ENHANCED_CARDS} cards instead.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/joseki'),
  sounds: {
    play: 'sfx_spell_flashreincarnation'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_fireslash', animation: 'default', offset: { x: 0, y: -10 } },
        {
          sprite: 'fx_fireslash',
          animation: 'default',
          offset: { x: 0, y: 30 },
          flipX: true
        }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.RARE,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (_game, card) => getOtherCardsInHand(card).length > 0,
  getTargets: (game, card) =>
    anywhereTargetRules.getTargets({
      game,
      card,
      canCancel: true,
      aiHints: { shouldPick: () => 1 }
    }),
  async onInit(game, card) {
    await card.modifiers.add(
      new EnhanceModifier(game, card, { amount: CONFIG.ENHANCE_COST })
    );
  },
  async onPlay(game, card) {
    const cards = getOtherCardsInHand(card);
    if (!cards.length) return;
    const enhanced = isEnhanced(card);
    const maxCards = getMaxCards(card);

    const choice = await game.interaction.chooseCards<AnyCard, false>({
      canCancel: false,
      players: {
        [card.player.id]: {
          label: enhanced
            ? `Choose up to ${maxCards} cards to put in your Reserve`
            : 'Choose a card to put in your Reserve',
          // only the enhanced version says "up to"
          minChoiceCount: enhanced ? 0 : maxCards,
          maxChoiceCount: Math.min(maxCards, cards.length),
          // the costliest first: they are the hardest to play this turn
          choices: cards.map(other => ({
            card: other,
            aiHints: { shouldPick: () => other.manaCost }
          })),
          timeoutFallback: enhanced ? [] : cards.slice(0, maxCards)
        }
      }
    });

    for (const reserved of choice.result[card.player.id].cards) {
      await reserved.addToReserve();
    }
  },
  aiHints: spellPersona((_game, card) =>
    evaluateCardsGained(
      card.player,
      card.player,
      Math.min(getMaxCards(card), getStuckCards(card).length)
    )
  )
};
