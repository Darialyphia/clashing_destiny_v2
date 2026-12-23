import { KEYWORDS } from '../../card/card-keywords';
import type { AnyCard } from '../../card/entities/card.entity';
import type { MinionCard } from '../../card/entities/minion.entity';
import type { Game } from '../../game/game';
import { GAME_EVENTS } from '../../game/game.events';
import { GameEventModifierMixin } from '../mixins/game-event.mixin';
import { MinionInterceptorModifierMixin } from '../mixins/interceptor.mixin';
import { KeywordModifierMixin } from '../mixins/keyword.mixin';
import { RemoveOnLeaveBoardModifierMixin } from '../mixins/remove-on-destroyed';
import { UntilEndOfTurnModifierMixin } from '../mixins/until-end-of-turn.mixin';
import type { ModifierMixin } from '../modifier-mixin';
import { Modifier } from '../modifier.entity';

/**
 * the minion cannot act by itself: effects can still move it, and it still retaliates
 */
export class StunnedModifier extends Modifier<MinionCard> {
  constructor(
    game: Game,
    source: AnyCard,
    options: { mixins?: ModifierMixin<MinionCard>[] } = {}
  ) {
    super(KEYWORDS.STUNNED.id, game, source, {
      name: KEYWORDS.STUNNED.name,
      description: KEYWORDS.STUNNED.description,
      icon: 'icons/keyword-stunned',
      isUnique: true,
      mixins: [
        new KeywordModifierMixin(game, KEYWORDS.STUNNED),
        new MinionInterceptorModifierMixin(game, {
          key: 'canMoveManually',
          interceptor: () => false
        }),
        new MinionInterceptorModifierMixin(game, {
          key: 'canAttack',
          interceptor: () => false
        }),
        new MinionInterceptorModifierMixin(game, {
          key: 'canScore',
          interceptor: () => false
        }),
        new MinionInterceptorModifierMixin(game, {
          key: 'canUseAbility',
          interceptor: () => false
        }),
        new GameEventModifierMixin(game, {
          eventName: GAME_EVENTS.CARD_AFTER_TAKE_DAMAGE,
          // damage that was entirely prevented (Shield, Tough...) is not damage taken
          filter: event => event.data.card.equals(this.target) && event.data.amount > 0,
          handler: () => this.remove()
        }),
        new UntilEndOfTurnModifierMixin(game),
        new RemoveOnLeaveBoardModifierMixin(game),
        ...(options.mixins ?? [])
      ]
    });
  }
}
