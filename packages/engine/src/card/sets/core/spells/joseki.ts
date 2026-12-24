import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { anywhereTargetRules, defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateCardsGained } from '../../../../ai/evaluation';
import { spellPersona } from '../../../../ai/spell-personas';

const CONFIG = {
  MAX_CARDS: 2
};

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
  Put up to ${CONFIG.MAX_CARDS} cards from your hand in your <rt-keyword>Reserve</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/joseki'),
  sounds: {
    play: 'sfx_spell_flashreincarnation'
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
  async onInit() {},
  async onPlay(game, card) {
    const cards = getOtherCardsInHand(card);
    if (!cards.length) return;

    const choice = await game.interaction.chooseCards<AnyCard, false>({
      canCancel: false,
      players: {
        [card.player.id]: {
          label: `Choose up to ${CONFIG.MAX_CARDS} cards to put in your Reserve`,
          minChoiceCount: 0,
          maxChoiceCount: Math.min(CONFIG.MAX_CARDS, cards.length),
          // the costliest first: they are the hardest to play this turn
          choices: cards.map(other => ({
            card: other,
            aiHints: { shouldPick: () => other.manaCost }
          })),
          timeoutFallback: []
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
      Math.min(CONFIG.MAX_CARDS, getStuckCards(card).length)
    )
  )
};
