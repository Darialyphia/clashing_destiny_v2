import { KEYWORDS } from '../../card/card-keywords';
import type { CardAfterDestroyEvent } from '../../card/card.events';
import type { AnyCard } from '../../card/entities/card.entity';
import type { Game } from '../../game/game';
import { GAME_EVENTS } from '../../game/game.events';
import { GameEventModifierMixin } from '../mixins/game-event.mixin';
import { KeywordModifierMixin } from '../mixins/keyword.mixin';
import type { ModifierMixin } from '../modifier-mixin';
import { Modifier } from '../modifier.entity';

export class OnKillModifier<T extends AnyCard> extends Modifier<T> {
  constructor(
    game: Game,
    source: AnyCard,
    private options: {
      mixins?: ModifierMixin<T>[];
      handler: (event: CardAfterDestroyEvent, modifier: Modifier<T>) => void;
    }
  ) {
    super(KEYWORDS.ON_KILL.id, game, source, {
      mixins: [
        new KeywordModifierMixin(game, KEYWORDS.ON_KILL),
        new GameEventModifierMixin(game, {
          eventName: GAME_EVENTS.CARD_AFTER_DESTROY,
          filter: event => event.data.source.equals(this.target),
          handler: event => this.options.handler(event, this)
        }),
        ...(options.mixins || [])
      ]
    });
  }
}
