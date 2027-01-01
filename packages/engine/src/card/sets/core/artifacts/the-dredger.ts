import dedent from 'dedent';
import type { ArtifactBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { ArtifactCard } from '../../../entities/artifact.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { AbilityDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { artifactPersona } from '../../../../ai/artifact-personas';
import { evaluateDamage } from '../../../../ai/evaluation';

const CONFIG = {
  DAMAGE: 2,
  DURABILITY_LOSS: 1
};

// a ready enemy can still act before the end of the turn, which exhausts it
const STAYS_READY_CHANCE = 0.5;

const getReadyEnemies = (card: ArtifactCard) =>
  card.player.enemyMinions.filter(enemy => !enemy.isExhausted);

export const theDredger: ArtifactBlueprint = {
  id: 'the-dredger',
  name: 'The Dredger',
  description: dedent /*html*/ `
  <rt-timing>End of turn</rt-timing>: deal ${CONFIG.DAMAGE} damage to all ready enemies. This loses ${CONFIG.DURABILITY_LOSS} durability.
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
      new Modifier<ArtifactCard>('the-dredger-end-of-turn-damage', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.TURN_END,
            filter: () => card.isOnBoard,
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'The Dredger damages the ready enemies.'
                })
              );
              for (const enemy of getReadyEnemies(card)) {
                await enemy.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
              }

              await card.loseDurability(CONFIG.DURABILITY_LOSS);
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  // it damages the ready enemies again for each turn it lasts
  aiHints: artifactPersona(
    (game, card) =>
      getReadyEnemies(card).reduce(
        (total, enemy) =>
          total +
          evaluateDamage(game, card.player, enemy, new AbilityDamage(CONFIG.DAMAGE)),
        0
      ) *
      STAYS_READY_CHANCE *
      card.remainingDurability
  )
};
