import dedent from 'dedent';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import { evaluateStun } from '../../../../ai/evaluation';
import { getEnemyInFront, onDestroyedEvaluation } from '../../../../ai/minion-traits';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { OnDeathModifier } from '../../../../modifier/modifiers/on-death.modifier';
import { StunnedModifier } from '../../../../modifier/modifiers/stunned.modifier';
import { isWall, WallModifier } from '../../../../modifier/modifiers/wall.modifier';

const CONFIG = {
  STUN: 2
};

const EFFECT = /*html*/ `<rt-trigger>On Destroyed</rt-trigger> <rt-keyword>Stun ${CONFIG.STUN}</rt-keyword> the enemy in front of me.`;

export const iceBarrier: MinionBlueprint = {
  id: 'ice-barrier',
  name: 'Ice Barrier',
  description: dedent /*html*/ `
  <rt-keyword>Wall</rt-keyword>.
  ${EFFECT}
  `,
  // it can stop being a Wall
  dynamicDescription(_game, card) {
    return isWall(card as MinionCard) ? (this.description as string) : EFFECT;
  },
  collectable: false,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/ice-barrier'),
  sounds: {
    play: 'sfx_f6_ancientgrove_attack_impact',
    attack: 'sfx_neutral_golembloodshard_attack_swing',
    dealDamage: 'sfx_neutral_golembloodshard_attack_impact',
    takeDamage: 'sfx_neutral_golembloodshard_hit',
    death: 'sfx_neutral_golembloodshard_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 0,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 0,
  maxHp: 2,
  commandment: 0,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    const findEnemyInFront = () =>
      card.position ? getEnemyInFront(card, card.position) : null;

    // the minion has already left the board when On Destroyed triggers
    let enemyInFront: MinionCard | null = null;

    await card.modifiers.add(new WallModifier(game, card));
    await card.modifiers.add(
      new OnDeathModifier<MinionCard>(game, card, {
        mixins: [
          onDestroyedEvaluation(game, card, player => {
            const enemy = findEnemyInFront();
            return enemy ? evaluateStun(game, player, enemy, CONFIG.STUN) : 0;
          }),
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_BEFORE_DESTROY,
            filter: event => event.data.card.equals(card),
            handler: () => {
              enemyInFront = findEnemyInFront();
            }
          })
        ],
        async handler() {
          const enemy = enemyInFront;
          enemyInFront = null;
          if (!enemy?.isAlive) return;

          await enemy.modifiers.add(
            new StunnedModifier(game, card, { amount: CONFIG.STUN })
          );
        }
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
