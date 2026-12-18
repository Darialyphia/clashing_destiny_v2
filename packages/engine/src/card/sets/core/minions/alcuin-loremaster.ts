import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isSpell } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { SimpleManacostModifier } from '../../../../modifier/modifiers/simple-manacost-modifier';
import type { SpellCard } from '../../../entities/spell.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { evaluateCardsGained } from '../../../../ai/evaluation';
import { CardEffectTriggeredEvent } from '../../../card.events';

export const alcuinLoremaster: MinionBlueprint = {
  id: 'alcuin-loremaster',
  name: 'Alcuin Loremaster',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location> When an enemy scores here, <rt-keyword>Reserve</rt-keyword> a card.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/alcuin-loremaster'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_neutral_alcuinloremaster_attack_swing',
    dealDamage: 'sfx_neutral_alcuinloremaster_attack_impact',
    takeDamage: 'sfx_neutral_alcuinloremaster_hit',
    death: 'sfx_neutral_alcuinloremaster_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('alcuin-loremaster', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.AFTER_SCORE,
            filter: event =>
              card.isEnemy(event.data.card) && card.location === event.data.card.location,
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Alcuin Loremaster triggered.'
                })
              );
              await card.player.cardManager.drawIntoReserve(1);
            }
          }),
          new AIEvaluationInterceptorMixin(game, {
            key: 'score',
            interceptor(value, { player, minion }) {
              if (!minion.isEnemy(card) || minion.location !== card.location) {
                return value;
              }
              return value + evaluateCardsGained(card.player, player);
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
