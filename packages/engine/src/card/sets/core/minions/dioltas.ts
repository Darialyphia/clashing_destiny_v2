import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { CleaveModifier } from '../../../../modifier/modifiers/cleave.modifier';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { fromPerspectiveOf } from '../../../../ai/evaluation';
import { stats } from '../../../../ai/ai-score';

const CONFIG = {
  CLEAVE: 2,
  INFLUENCE_GAINED: 1
};

export const dioltas: MinionBlueprint = {
  id: 'dioltas',
  name: 'Dioltas',
  description: dedent /*html*/ `
  <rt-keyword>Cleave ${CONFIG.CLEAVE}</rt-keyword>.
  <rt-location locations="battlefield"></rt-location> When another minion dies here, gain ${CONFIG.INFLUENCE_GAINED} influence here.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/dioltas'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_f6_icebeetle_attack_swing',
    dealDamage: 'sfx_neutral_spelljammer_attack_impact',
    takeDamage: 'sfx_neutral_spelljammer_hit',
    death: 'sfx_neutral_spelljammer_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 6,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 5,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new CleaveModifier(game, card, { amount: CONFIG.CLEAVE }));

    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('dioltas-soul-harvest', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            // the dying minion is still on the battlefield before it is destroyed
            eventName: GAME_EVENTS.CARD_BEFORE_DESTROY,
            filter: event => {
              const dying = event.data.card;
              return (
                isMinion(dying) &&
                !dying.equals(card) &&
                card.isOnSameBattlefieldAs(dying)
              );
            },
            async handler() {
              const battlefield = card.battlefield;
              if (!battlefield) return;

              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: `Dioltas gains ${CONFIG.INFLUENCE_GAINED} influence.`
                })
              );
              await battlefield.gainScore(CONFIG.INFLUENCE_GAINED);
            }
          }),
          // destroying another minion here also gives me influence
          new AIEvaluationInterceptorMixin(game, {
            key: 'destroy',
            interceptor(value, { player, target }) {
              if (target.equals(card) || !card.isOnSameBattlefieldAs(target))
                return value;
              // a flat estimate: projecting the battlefield would read the owner's hidden hand
              return (
                value +
                fromPerspectiveOf(card.player, player, stats(CONFIG.INFLUENCE_GAINED))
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
