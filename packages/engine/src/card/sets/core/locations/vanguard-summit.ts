import dedent from 'dedent';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { LocationCard } from '../../../entities/location.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { evaluateManaGained, getCommandmentAt } from '../../../../ai/evaluation';

const CONFIG = {
  INFLUENCE_THRESHOLD: 4,
  MANA_GAINED: 2
};

// the player who reached the threshold: checked on every influence change, so the first one is found alone
const getLeader = (card: LocationCard) => {
  const battlefield = card.battlefield;
  if (!battlefield) return null;
  if (battlefield.commandmentScore >= CONFIG.INFLUENCE_THRESHOLD) return card.player;
  if (battlefield.opponentCommandmentScore >= CONFIG.INFLUENCE_THRESHOLD) {
    return card.player.opponent;
  }
  return null;
};

export const vanguardSummit: LocationBlueprint = {
  id: 'vanguard-summit',
  kind: CARD_KINDS.LOCATION,
  collectable: true,
  name: 'Vanguard Summit',
  description: dedent /*html*/ `
    The first player to reach ${CONFIG.INFLUENCE_THRESHOLD} influence here each turn gains ${CONFIG.MANA_GAINED} mana.
  `,
  setId: CARD_SETS.CORE,
  rarity: RARITIES.COMMON,
  art: defaultCardArt('locations/vanguard-summit'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>('vanguard-summit', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.SCORE_CHANGE,
            frequencyPerGameTurn: 1,
            filter: () => !!getLeader(card),
            async handler() {
              const leader = getLeader(card)!;
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Vanguard Summit effect triggered'
                })
              );
              await leader.gainMana(CONFIG.MANA_GAINED);
            }
          }),
          new AIEvaluationInterceptorMixin(game, {
            key: 'score',
            interceptor(value, { player, minion }) {
              if (!card.isOnSameBattlefieldAs(minion) || getLeader(card)) return value;
              const battlefield = minion.battlefield!;
              const influence =
                battlefield.commandmentScore +
                getCommandmentAt(game, player, minion, battlefield.zone);
              if (influence < CONFIG.INFLUENCE_THRESHOLD) return value;
              return (
                value + evaluateManaGained(minion.player, player, CONFIG.MANA_GAINED)
              );
            }
          })
        ]
      })
    );
  },
  async onPlay() {}
};
