import { KEYWORDS } from '../../card/card-keywords';
import { CARD_LOCATIONS } from '../../card/card.enums';
import { CardAfterMoveEvent, CardEffectTriggeredEvent } from '../../card/card.events';
import type { AnyCard } from '../../card/entities/card.entity';
import type { MinionCard } from '../../card/entities/minion.entity';
import type { Game } from '../../game/game';
import { GAME_EVENTS } from '../../game/game.events';
import { GameEventModifierMixin } from '../mixins/game-event.mixin';
import { KeywordModifierMixin } from '../mixins/keyword.mixin';
import type { ModifierMixin } from '../modifier-mixin';
import { Modifier, type ModifierOptions } from '../modifier.entity';

export class OnMoveModifier extends Modifier<MinionCard> {
  constructor(
    game: Game,
    source: AnyCard,
    // the name and description are for an effect given by another card, to tell players what it does
    private options: Pick<ModifierOptions<MinionCard>, 'name' | 'description'> & {
      mixins?: ModifierMixin<MinionCard>[];
      handler: (event: CardAfterMoveEvent, modifier: Modifier<MinionCard>) => void;
      location?: 'base' | 'battlefield' | 'both';
      fromlocation?: 'base' | 'battlefield' | 'both';
      frequencyPerGameTurn?: number;
    }
  ) {
    super(KEYWORDS.ON_MOVE.id, game, source, {
      name: options.name ?? KEYWORDS.ON_MOVE.name,
      description: options.description ?? KEYWORDS.ON_MOVE.description,
      mixins: [
        new KeywordModifierMixin(game, KEYWORDS.ON_MOVE),
        new GameEventModifierMixin(game, {
          eventName: GAME_EVENTS.CARD_AFTER_MOVE,
          frequencyPerGameTurn: options.frequencyPerGameTurn,
          filter: event => {
            if (!event.data.card.equals(this.target)) return false;

            const fromLocationValid = this.checkFromLocation(event);
            if (!fromLocationValid) return false;

            if (this.options.location === 'base') {
              return event.data.to.position.zone === CARD_LOCATIONS.BASE;
            }
            if (this.options.location === 'battlefield') {
              return (
                event.data.to.position.zone === CARD_LOCATIONS.LEFT_BATTLEFIELD ||
                event.data.to.position.zone === CARD_LOCATIONS.RIGHT_BATTLEFIELD
              );
            }
            return true;
          },
          handler: event => this.onMove(event)
        }),
        ...(options.mixins || [])
      ]
    });
  }

  private checkFromLocation(event: CardAfterMoveEvent): boolean {
    if (
      this.options.fromlocation === 'base' &&
      event.data.from.position.zone !== CARD_LOCATIONS.BASE
    ) {
      return false;
    }
    if (
      this.options.fromlocation === 'battlefield' &&
      event.data.from.position.zone !== CARD_LOCATIONS.LEFT_BATTLEFIELD &&
      event.data.from.position.zone !== CARD_LOCATIONS.RIGHT_BATTLEFIELD
    ) {
      return false;
    }
    return true;
  }

  private async onMove(event: CardAfterMoveEvent) {
    await this.game.emit(
      GAME_EVENTS.CARD_EFFECT_TRIGGERED,
      new CardEffectTriggeredEvent({
        card: this.target,
        message: `${this.target.blueprint.name} triggers its On Move effect.`
      })
    );
    await this.options.handler(event, this);
  }
}
