import { KEYWORDS } from '../../card/card-keywords';
import { CardEffectTriggeredEvent } from '../../card/card.events';
import type { AnyCard } from '../../card/entities/card.entity';
import type { MinionCard } from '../../card/entities/minion.entity';
import type { Game } from '../../game/game';
import { GAME_EVENTS } from '../../game/game.events';
import { GameEventModifierMixin } from '../mixins/game-event.mixin';
import { MinionInterceptorModifierMixin } from '../mixins/interceptor.mixin';
import { KeywordModifierMixin } from '../mixins/keyword.mixin';
import type { ModifierMixin } from '../modifier-mixin';
import { WhileOnBoardModifier } from './while-on-board.modifier';

/**
 * Double Attack: the first time the minion attacks each turn, it is readied after the combat,
 * but it cannot score or use abilities for the rest of the turn, even if something else readies it again
 */
export class DoubleAttackModifier extends WhileOnBoardModifier<MinionCard> {
  // the turn of the minion's last first attack, shared by every source of Double Attack it has
  private firstAttackTurn: number | null = null;

  constructor(
    game: Game,
    source: AnyCard,
    options: { mixins?: ModifierMixin<MinionCard>[] } = { mixins: [] }
  ) {
    super(KEYWORDS.DOUBLE_ATTACK.id, game, source, {
      name: KEYWORDS.DOUBLE_ATTACK.name,
      description: KEYWORDS.DOUBLE_ATTACK.description,
      isUnique: true,
      mixins: [
        new KeywordModifierMixin(game, KEYWORDS.DOUBLE_ATTACK),
        new GameEventModifierMixin(game, {
          eventName: GAME_EVENTS.AFTER_RESOLVE_COMBAT,
          filter: event => event.data.attacker.equals(this.target),
          handler: async () => {
            if (this.hasAttackedThisTurn) return;
            this.firstAttackTurn = this.game.turnSystem.elapsedTurns;
            if (!this.target.isAlive) return;

            await this.game.emit(
              GAME_EVENTS.CARD_EFFECT_TRIGGERED,
              new CardEffectTriggeredEvent({
                card: this.target,
                message: `${this.target.blueprint.name} readies itself with Double Attack.`
              })
            );
            await this.target.wakeUp();
          }
        }),
        new MinionInterceptorModifierMixin(game, {
          key: 'canScore',
          interceptor: value => value && !this.hasAttackedThisTurn
        }),
        new MinionInterceptorModifierMixin(game, {
          key: 'canUseAbility',
          interceptor: value => value && !this.hasAttackedThisTurn
        }),
        ...(options.mixins || [])
      ]
    });
  }

  /**
   * whether the minion already made its first attack this turn:
   * its next attack does not ready it, and it cannot score or use abilities
   */
  get hasAttackedThisTurn() {
    return this.firstAttackTurn === this.game.turnSystem.elapsedTurns;
  }
}
