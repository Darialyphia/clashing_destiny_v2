import dedent from 'dedent';
import type { ArtifactBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { ArtifactCard } from '../../../entities/artifact.entity';
import { BurnModifier } from '../../../../modifier/modifiers/burn.modifier';
import { Modifier } from '../../../../modifier/modifier.entity';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import { FACTION_IDS } from '../../../factions/factions';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { artifactPersona } from '../../../../ai/artifact-personas';
import { evaluateDamage } from '../../../../ai/evaluation';
import { AbilityDamage } from '../../../../utils/damage';

const CONFIG = {
  BURN: 1,
  DURABILITY_LOSS: 1
};

export const emberCenser: ArtifactBlueprint = {
  id: 'ember-censer',
  name: 'Wildfire Ankh',
  description: dedent /*html*/ `
  <rt-timing>End of turn</rt-timing>: inflict <rt-keyword>Burn ${CONFIG.BURN}</rt-keyword> to all enemy minions. This loses ${CONFIG.DURABILITY_LOSS} durability.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/wildfire-ankh'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.RARE,
  manaCost: 5,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  durability: 2,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [],
  canPlay: () => true,
  async onInit(game, card) {
    await card.modifiers.add(
      new Modifier<ArtifactCard>('ember-censer-end-of-turn-burn', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.TURN_END,
            async handler() {
              if (!card.isOnBoard) return;

              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Wildfire Ankh effect triggered.'
                })
              );
              for (const enemy of [...card.player.enemyMinions]) {
                await enemy.modifiers.add(
                  new BurnModifier(game, card, { stacks: CONFIG.BURN })
                );
              }

              await card.loseDurability(CONFIG.DURABILITY_LOSS);
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  // Burn damages each enemy at the start of every turn: worth that damage for each turn the censer lasts
  aiHints: artifactPersona(
    (game, card) =>
      card.player.enemyMinions.reduce(
        (total, enemy) =>
          total +
          evaluateDamage(game, card.player, enemy, new AbilityDamage(CONFIG.BURN)),
        0
      ) * card.remainingDurability
  )
};
