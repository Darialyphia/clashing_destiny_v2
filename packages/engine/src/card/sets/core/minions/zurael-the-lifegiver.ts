import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';

export const zuraelTheLifegiver: MinionBlueprint = {
  id: 'zurael-the-lifegiver',
  name: 'Zurael, the Lifegiver',
  description: dedent /*html*/ `
  <rt-timing>Once per turn</rt-timing> When another ally minion is destroyed, summon a copy of it in your base.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/zurael-the-lifegiver'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_neutral_zurael_attack_swing',
    dealDamage: 'sfx_neutral_zurael_attack_impact',
    takeDamage: 'sfx_neutral_zurael_hit',
    death: 'sfx_neutral_zurael_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 10,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 6,
  maxHp: 8,
  commandment: 3,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('zurael-the-lifegiver', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_DESTROY,
            filter(event) {
              const destroyed = event.data.card;
              if (!isMinion(destroyed)) return false;
              if (destroyed.equals(card)) return false;
              if (!destroyed.isAlly(card)) return false;

              return card.player.boardSide.base.some(space => space.isEmpty);
            },
            frequencyPerGameTurn: 1,
            async handler(event) {
              const space = card.player.boardSide.base.find(space => space.isEmpty);
              if (!space) return;

              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Zurael, the Lifegiver effect triggered.'
                })
              );

              const copy = await card.player.generateCard<MinionCard>(
                event.data.card.blueprintId,
                event.data.card.isFoil,
                event.data.card.foilEffectId
              );
              await copy.playImmediatelyAt(space, { shouldExhaust: false });
            }
          }),
          // losing an ally is softened by its copy coming back
          new AIEvaluationInterceptorMixin(game, {
            key: 'destroy',
            interceptor(value, { player, target }) {
              if (target.equals(card) || !target.isAlly(card)) return value;
              if (!card.player.boardSide.base.some(space => space.isEmpty)) return value;
              return (
                value + evaluateMinionSummoned(card.player, player, target.blueprint)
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
