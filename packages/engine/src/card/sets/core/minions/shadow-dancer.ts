import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { fromPerspectiveOf } from '../../../../ai/evaluation';
import { stats } from '../../../../ai/ai-score';
import { channelTrait, countAlliesAtRisk } from '../../../../ai/minion-traits';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  INFLUENCE_GAINED: 1
};

export const shadowDancer: MinionBlueprint = {
  id: 'shadow-dancer',
  name: 'Shadow Dancer',
  description: dedent /*html*/ `
  <rt-location locations="battlefield"></rt-location> While I am ready When an ally dies at a battlefield, gain ${CONFIG.INFLUENCE_GAINED} influence there.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/shadow-dancer'),
  sounds: {
    play: 'sfx_f4_blacksolus_attack_swing',
    attack: 'sfx_f1_windbladecommander_attack_swing',
    dealDamage: 'sfx_f1_windbladecommander_attack_impact',
    takeDamage: 'sfx_f1_windbladecommander_hit',
    death: 'sfx_f1_elyxstormblade_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    const canTriggerEffect = (other: AnyCard): other is MinionCard =>
      !card.isExhausted &&
      isMinion(other) &&
      other.isAlly(card) &&
      !other.equals(card) &&
      other.isOnBattlefield;

    await card.modifiers.add(
      new WhileOnBattlefieldModifier<MinionCard>('shadow-dancer', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_BEFORE_DESTROY,
            filter: event => canTriggerEffect(event.data.card),
            async handler(event) {
              const { battlefield } = event.data.card as MinionCard;
              if (!battlefield) return;

              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: `Shadow Dancer gains ${CONFIG.INFLUENCE_GAINED} influence.`
                })
              );
              await battlefield.gainScore(CONFIG.INFLUENCE_GAINED);
            }
          }),
          new AIEvaluationInterceptorMixin(game, {
            key: 'destroy',
            interceptor: (value, { player, target }) =>
              canTriggerEffect(target)
                ? value +
                  fromPerspectiveOf(card.player, player, stats(CONFIG.INFLUENCE_GAINED))
                : value
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // like a Channel, the effect is given up by exhausting me
    channelTrait(
      (game, card) => countAlliesAtRisk(card) * stats(CONFIG.INFLUENCE_GAINED),
      { where: 'battlefield' }
    )
  )
};
