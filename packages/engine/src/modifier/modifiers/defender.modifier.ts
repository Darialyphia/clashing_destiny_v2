import { isFunction } from '@game/shared';
import type { Game } from '../..';
import { KEYWORDS } from '../../card/card-keywords';
import type { AnyCard } from '../../card/entities/card.entity';
import type { MinionCard } from '../../card/entities/minion.entity';
import { MinionInterceptorModifierMixin } from '../mixins/interceptor.mixin';
import type { ModifierMixin } from '../modifier-mixin';
import { Modifier } from '../modifier.entity';

export class DefenderModifier extends Modifier<MinionCard> {
  constructor(
    game: Game,
    source: AnyCard,
    options: {
      amount: number | (() => number);
      mixins?: Array<ModifierMixin<MinionCard>>;
    }
  ) {
    const getAmount = () =>
      (isFunction(options.amount) ? options.amount() : options.amount).toString();

    super(KEYWORDS.DEFENDER.id, game, source, {
      name: () => KEYWORDS.DEFENDER.name.replace('X', getAmount()),
      description: () => KEYWORDS.DEFENDER.description.replace('X', getAmount()),
      mixins: [
        new MinionInterceptorModifierMixin(game, {
          key: 'atk',
          interceptor: value => {
            if (this.game.turnSystem.initiativePlayer.equals(this.target.player)) {
              return value;
            }

            const amount = isFunction(options.amount) ? options.amount() : options.amount;
            return value + amount;
          }
        }),
        ...(options.mixins ?? [])
      ]
    });
  }
}
