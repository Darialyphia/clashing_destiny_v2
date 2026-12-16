import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { AbilityDamage } from '../../../../utils/damage';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { evaluateDamage } from '../../../../ai/evaluation';

const CONFIG = {
  DAMAGE: 1
};

export const sunriser: MinionBlueprint = {
  id: 'sunriser',
  name: 'Sunriser',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location> Whenever a damaged ally here is healed, deal ${CONFIG.DAMAGE} damage to enemies here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/sunriser'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_f1_sunriser_attack_swing',
    dealDamage: 'sfx_f1_sunriser_attack_impact',
    takeDamage: 'sfx_f1_sunriser_hit_noimpact',
    death: 'sfx_f1_sunriser_death_alt'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('sunriser-heal-trigger', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            // checked before the heal so a full-health minion does not trigger it
            eventName: GAME_EVENTS.MINION_BEFORE_HEAL,
            filter(event) {
              const healed = event.data.card;
              return (
                event.data.amount > 0 &&
                healed.isAlly(card) &&
                healed.location === card.location &&
                healed.remainingHp < healed.maxHp
              );
            },
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Sunriser effect triggered'
                })
              );

              const enemies = card.player.enemyMinions.filter(
                minion => minion.location === card.location
              );
              for (const enemy of enemies) {
                await enemy.takeDamage(card, new AbilityDamage(CONFIG.DAMAGE));
              }
            }
          }),
          // healing a damaged ally here is also worth the damage it deals to enemies here
          new AIEvaluationInterceptorMixin(game, {
            key: 'heal',
            interceptor(value, { player, target }) {
              if (!target.isAlly(card) || target.location !== card.location) {
                return value;
              }

              return card.player.enemyMinions
                .filter(enemy => enemy.location === card.location)
                .reduce(
                  (total, enemy) =>
                    total +
                    evaluateDamage(game, player, enemy, new AbilityDamage(CONFIG.DAMAGE)),
                  value
                );
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
