import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnDeathModifier } from '../../../../modifier/modifiers/on-death.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { Battlefield } from '../../../../board/battlefield';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { onDestroyedEvaluation, getMinionsAt } from '../../../../ai/minion-traits';
import { evaluateExhaust } from '../../../../ai/evaluation';

export const dustwailer: MinionBlueprint = {
  id: 'dustwailer',
  name: 'Dustwailer',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location><rt-trigger>On Destroyed</rt-trigger>, exhaust all enemy minions there.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/dustwailer'),
  sounds: {
    play: 'sfx_unit_deploy_2',
    attack: 'sfx_neutral_dragonlark_attack_swing',
    dealDamage: 'sfx_neutral_dragonlark_attack_impact',
    takeDamage: 'sfx_neutral_dragonlark_hit',
    death: 'sfx_neutral_dragonlark_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 3,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    // the minion has already left the board when On Destroyed triggers
    let battlefieldOfDeath: Battlefield | null = null;

    await card.modifiers.add(
      new OnDeathModifier<MinionCard>(game, card, {
        mixins: [
          onDestroyedEvaluation(game, card, player => {
            const zone = card.battlefield?.zone;
            if (!zone) return 0;
            return getMinionsAt(card.player.opponent, zone).reduce(
              (total, enemy) => total + evaluateExhaust(game, player, enemy),
              0
            );
          }),
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_BEFORE_DESTROY,
            filter: event => event.data.card.equals(card),
            handler: () => {
              battlefieldOfDeath = card.battlefield;
            }
          })
        ],
        async handler() {
          const battlefield = battlefieldOfDeath;
          battlefieldOfDeath = null;
          if (!battlefield) return;

          for (const space of battlefield.opponentSpaces) {
            const enemy = space.card;
            if (enemy && isMinion(enemy)) await enemy.exhaust();
          }
        }
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
