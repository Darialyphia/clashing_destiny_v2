import { KEYWORDS } from '../../card/card-keywords';
import { isSpell } from '../../card/card-utils';
import type { AnyCard } from '../../card/entities/card.entity';
import type { MinionCard } from '../../card/entities/minion.entity';
import type { Game } from '../../game/game';
import { GAME_EVENTS } from '../../game/game.events';
import { GameEventModifierMixin } from '../mixins/game-event.mixin';
import { MinionInterceptorModifierMixin } from '../mixins/interceptor.mixin';
import { KeywordModifierMixin } from '../mixins/keyword.mixin';
import { RemoveOnDestroyedMixin } from '../mixins/remove-on-destroyed';
import { Modifier } from '../modifier.entity';

export class BurnModifier<T extends MinionCard> extends Modifier<T> {
  constructor(game: Game, source: AnyCard, { stacks = 1 }: { stacks?: number } = {}) {
    super(KEYWORDS.BURN.id, game, source, {
      name: KEYWORDS.BURN.name,
      description: KEYWORDS.BURN.description,
      icon: 'icons/keyword-burn',
      isUnique: true,
      stacks,
      mixins: [
        new KeywordModifierMixin(game, KEYWORDS.BURN),
        new RemoveOnDestroyedMixin(game),
        new MinionInterceptorModifierMixin(game, {
          key: 'canScore',
          interceptor: value => {
            if (!value) return value;

            const cost = this.stacks;
            return this.target.player.mana >= cost;
          }
        }),
        new GameEventModifierMixin(game, {
          eventName: GAME_EVENTS.BEFORE_SCORE,
          filter: event => event.data.card.equals(this.target),
          handler: async () => {
            await this.target.player.spendMana(this.stacks);
          }
        })
      ]
    });
  }
}
