import { KEYWORDS } from '../../card/card-keywords';
import type { AnyCard } from '../../card/entities/card.entity';
import type { MinionCard } from '../../card/entities/minion.entity';
import { MinionBackstabEvent } from '../../card/events/minion.events';
import type { Game } from '../../game/game';
import { GAME_EVENTS } from '../../game/game.events';
import { GameEventModifierMixin } from '../mixins/game-event.mixin';
import { MinionInterceptorModifierMixin } from '../mixins/interceptor.mixin';
import { KeywordModifierMixin } from '../mixins/keyword.mixin';
import type { ModifierMixin } from '../modifier-mixin';
import { Modifier } from '../modifier.entity';

export class BackstabModifier<T extends MinionCard> extends Modifier<T> {
  // the target's exhaustion is captured before the damage is dealt, as on-damage effects could ready it
  private backstabbedTarget: MinionCard | null = null;

  constructor(
    game: Game,
    source: AnyCard,
    { amount, mixins }: { amount: number; mixins?: ModifierMixin<MinionCard>[] }
  ) {
    super(KEYWORDS.BACKSTAB.id, game, source, {
      name: () => KEYWORDS.BACKSTAB.name.replace('X', this.stacks.toString()),
      description: () =>
        KEYWORDS.BACKSTAB.description.replace('X', this.stacks.toString()),
      isUnique: true,
      stacks: amount,
      mixins: [
        new KeywordModifierMixin(game, KEYWORDS.BACKSTAB),
        new MinionInterceptorModifierMixin(game, {
          key: 'dealtDamage',
          interceptor: (val, { target }) => {
            if (!target.isExhausted) return val;

            return val + this.stacks;
          }
        }),
        new GameEventModifierMixin(game, {
          eventName: GAME_EVENTS.CARD_BEFORE_DEAL_COMBAT_DAMAGE,
          filter: event =>
            event.data.card.equals(this.target) && event.data.target.isExhausted,
          handler: event => {
            this.backstabbedTarget = event.data.target;
          }
        }),
        new GameEventModifierMixin(game, {
          eventName: GAME_EVENTS.CARD_AFTER_DEAL_COMBAT_DAMAGE,
          filter: event => event.data.card.equals(this.target),
          handler: async () => {
            const target = this.backstabbedTarget;
            if (!target) return;
            this.backstabbedTarget = null;

            await game.emit(
              GAME_EVENTS.MINION_BACKSTAB,
              new MinionBackstabEvent({ card: this.target, target })
            );
          }
        }),
        ...(mixins ?? [])
      ]
    });
  }
}
