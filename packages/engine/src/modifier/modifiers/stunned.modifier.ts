import { KEYWORDS } from '../../card/card-keywords';
import type { AnyCard } from '../../card/entities/card.entity';
import type { MinionCard } from '../../card/entities/minion.entity';
import type { Game } from '../../game/game';
import { GAME_EVENTS } from '../../game/game.events';
import { GameEventModifierMixin } from '../mixins/game-event.mixin';
import { MinionInterceptorModifierMixin } from '../mixins/interceptor.mixin';
import { KeywordModifierMixin } from '../mixins/keyword.mixin';
import { RemoveOnLeaveBoardModifierMixin } from '../mixins/remove-on-destroyed';
import type { ModifierMixin } from '../modifier-mixin';
import { Modifier } from '../modifier.entity';

/**
 * the minion does not ready at the next start of turn: until then it can act as usual, and effects can still ready it
 * stunned several times, it still only misses one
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
          key: 'shouldWakeUpAtTurnStart',
          interceptor: () => false
        }),
        new GameEventModifierMixin(game, {
          // minions ready right before this event
          eventName: GAME_EVENTS.TURN_START,
          // first: a stun from another start of turn effect (Ice Barrier...) is a new one, for the next turn
          priority: Number.MAX_SAFE_INTEGER,
          handler: () => this.remove()
        }),
        new RemoveOnLeaveBoardModifierMixin(game),
        ...(options.mixins ?? [])
      ]
    });
  }

  protected override getMergedStacks() {
    return this._stacks;
  }
}
