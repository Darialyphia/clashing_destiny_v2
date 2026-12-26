import dedent from 'dedent';
import type { ArtifactBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { ArtifactCard } from '../../../entities/artifact.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { REMOVE_STUN_ABILITY_ID } from '../../../../modifier/modifiers/stunned.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { artifactPersona } from '../../../../ai/artifact-personas';
import { evaluateCardsGained } from '../../../../ai/evaluation';

const CONFIG = {
  CARDS_RESERVED: 1,
  DURABILITY_LOSS: 1
};

// the opponent can leave their minions Stunned instead of paying
const STUN_REMOVAL_LIKELIHOOD = 0.5;

export const theDredger: ArtifactBlueprint = {
  id: 'the-dredger',
  name: 'The Dredger',
  description: dedent /*html*/ `
  When your opponent removes the stun of a <rt-keyword>Stunned</rt-keyword> minion, <rt-keyword>Reserve</rt-keyword> a card and this loses ${CONFIG.DURABILITY_LOSS} durability.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/the-dredger'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  durability: 3,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [],
  canPlay: () => true,
  async onInit(game, card) {
    await card.modifiers.add(
      new Modifier<ArtifactCard>('the-dredger-stun-removal', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.ABILITY_AFTER_USE,
            filter: event =>
              card.isOnBoard &&
              event.data.abilityId === REMOVE_STUN_ABILITY_ID &&
              event.data.card.isEnemy(card),
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'The Dredger reserves a card.'
                })
              );
              await card.player.cardManager.drawIntoReserve(CONFIG.CARDS_RESERVED);
              await card.loseDurability(CONFIG.DURABILITY_LOSS);
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  // a card each time the opponent pays, as long as it lasts
  aiHints: artifactPersona((_game, card) => {
    const triggers = Math.floor(card.remainingDurability / CONFIG.DURABILITY_LOSS);
    return (
      evaluateCardsGained(card.player, card.player, triggers * CONFIG.CARDS_RESERVED) *
      STUN_REMOVAL_LIKELIHOOD
    );
  })
};
