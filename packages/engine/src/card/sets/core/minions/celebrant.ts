import dedent from 'dedent';
import {
  evaluateCardsGained,
  evaluateMinionSummoned,
  evaluatePredict
} from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { onEnterTrait } from '../../../../ai/minion-traits';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { predict } from '../../../card-actions-utils';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { ion } from './ion';

const CONFIG = {
  IONS: 4
};

// how many cards Predict shows
const CARDS_SEEN = 3;

/**
 * the Ions its own prediction is expected to find, each one a minion and a card
 */
const evaluateIonsSeen = (card: MinionCard) => {
  const deckSize = card.player.cardManager.mainDeck.remaining + CONFIG.IONS;
  const expectedIons = (CARDS_SEEN * CONFIG.IONS) / deckSize;
  return (
    expectedIons *
    (evaluateMinionSummoned(card.player, card.player, ion) +
      evaluateCardsGained(card.player, card.player))
  );
};

export const celebrant: MinionBlueprint = {
  id: 'celebrant',
  name: 'Celebrant',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Add ${CONFIG.IONS} <rt-card>Ion</rt-card> to your deck, then <rt-keyword>Predict</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/celebrant'),
  sounds: {
    play: 'sfx_unit_deploy',
    attack: 'sfx_neutral_bloodtearalchemist_attack_swing',
    dealDamage: 'sfx_neutral_bloodtearalchemist_attack_impact',
    takeDamage: 'sfx_neutral_bloodtearalchemist_hit',
    death: 'sfx_neutral_bloodtearalchemist_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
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
          for (let i = 0; i < CONFIG.IONS; i++) {
            const token = await card.player.generateCard<MinionCard>(
              ion.id,
              card.isFoil,
              card.foilEffectId
            );
            await token.shuffleIntoDeck();
          }
          await predict(game, card);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // the Ions left in the deck for later draws and predictions, and the room for them, are not evaluated
    onEnterTrait(
      (game, card) => evaluatePredict(card.player, card.player) + evaluateIonsSeen(card)
    )
  )
};
