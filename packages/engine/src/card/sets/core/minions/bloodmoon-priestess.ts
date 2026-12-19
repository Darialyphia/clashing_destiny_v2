import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { wraithling } from './wraithling';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';
import { channelTrait, countAlliesAtRisk } from '../../../../ai/minion-traits';
import { FACTION_IDS } from '../../../factions/factions';

export const bloodmoonPriestess: MinionBlueprint = {
  id: 'bloodmoon-priestess',
  name: 'Bloodmoon Priestess',
  description: dedent /*html*/ `
  While I am ready, when an ally dies, summon a <rt-card>Wraithling</rt-card> in your base exhausted.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/bloodmoon-priestess'),
  sounds: {
    play: 'sfx_f4_blacksolus_attack_swing',
    attack: 'sfx_f3_aymarahealer_attack_swing',
    dealDamage: 'sfx_f3_aymarahealer_impact',
    takeDamage: 'sfx_f3_aymarahealer_hit',
    death: 'sfx_f3_aymarahealer_death'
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
    const canReplace = (other: AnyCard) =>
      isMinion(other) &&
      other.isAlly(card) &&
      !other.equals(card) &&
      card.player.boardSide.base.some(space => space.isEmpty) &&
      !card.isExhausted;

    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('bloodmoon-priestess', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_DESTROY,
            filter: event => canReplace(event.data.card),
            async handler() {
              const space = card.player.boardSide.base.find(space => space.isEmpty);
              if (!space) return;

              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Bloodmoon Priestess summons a Wraithling.'
                })
              );
              const token = await card.player.generateCard<MinionCard>(
                wraithling.id,
                card.isFoil,
                card.foilEffectId
              );
              await token.playImmediatelyAt(space, { shouldExhaust: true });
            }
          }),
          // losing another ally is softened by the Wraithling replacing it
          new AIEvaluationInterceptorMixin(game, {
            key: 'destroy',
            interceptor: (value, { player, target }) =>
              canReplace(target)
                ? value +
                  evaluateMinionSummoned(card.player, player, wraithling, {
                    exhausted: true
                  })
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
    channelTrait((game, card) => {
      const emptySpaces = card.player.boardSide.base.filter(space => space.isEmpty);
      return (
        Math.min(countAlliesAtRisk(card), emptySpaces.length) *
        evaluateMinionSummoned(card.player, card.player, wraithling, { exhausted: true })
      );
    })
  )
};
