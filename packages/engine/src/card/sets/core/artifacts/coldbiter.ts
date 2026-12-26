import dedent from 'dedent';
import type { ArtifactBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { ArtifactCard } from '../../../entities/artifact.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { artifactPersona } from '../../../../ai/artifact-personas';
import { evaluateDamage, isStunned } from '../../../../ai/evaluation';
import { AbilityDamage } from '../../../../utils/damage';

const CONFIG = {
  DAMAGE: 1,
  STUNNED_DAMAGE: 3,
  DURABILITY_LOSS: 1
};

// stuns end with the turn too: this has to resolve before them
const BEFORE_STUNS_END_PRIORITY = 1;

const getEnemiesAtBattlefields = (card: ArtifactCard) =>
  card.player.enemyMinions.filter(enemy => enemy.isOnBattlefield);

const makeDamage = (enemy: MinionCard) =>
  new AbilityDamage(isStunned(enemy) ? CONFIG.STUNNED_DAMAGE : CONFIG.DAMAGE);

export const coldbiter: ArtifactBlueprint = {
  id: 'coldbiter',
  name: 'Coldbiter',
  description: dedent /*html*/ `
  <rt-timing>End of turn</rt-timing>: deal ${CONFIG.DAMAGE} damage to all enemies at battlefields, or ${CONFIG.STUNNED_DAMAGE} to those that are <rt-keyword>Stunned</rt-keyword>. This loses ${CONFIG.DURABILITY_LOSS} durability.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/coldbiter'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  durability: 2,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [],
  canPlay: () => true,
  async onInit(game, card) {
    await card.modifiers.add(
      new Modifier<ArtifactCard>('coldbiter-end-of-turn-damage', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.TURN_END,
            priority: BEFORE_STUNS_END_PRIORITY,
            filter: () => card.isOnBoard,
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Coldbiter damages the enemies at battlefields.'
                })
              );
              for (const enemy of getEnemiesAtBattlefields(card)) {
                await enemy.takeDamage(card, makeDamage(enemy));
              }

              await card.loseDurability(CONFIG.DURABILITY_LOSS);
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  // it damages the enemies again for each turn it lasts
  aiHints: artifactPersona(
    (game, card) =>
      getEnemiesAtBattlefields(card).reduce(
        (total, enemy) =>
          total + evaluateDamage(game, card.player, enemy, makeDamage(enemy)),
        0
      ) * card.remainingDurability
  )
};
