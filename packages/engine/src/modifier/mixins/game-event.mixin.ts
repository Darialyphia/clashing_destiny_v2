import { isDefined } from '@game/shared';
import type { AnyCard } from '../../card/entities/card.entity';
import type { Game } from '../../game/game';
import { GAME_EVENTS, type GameEventMap } from '../../game/game.events';
import type { EventMapWithStarEvent } from '../../utils/typed-emitter';
import { ModifierMixin } from '../modifier-mixin';
import type { Modifier, ModifierTarget } from '../modifier.entity';

export class GameEventModifierMixin<
  TEvent extends keyof EventMapWithStarEvent<GameEventMap>,
  TTarget extends ModifierTarget = AnyCard
> extends ModifierMixin<TTarget> {
  private occurencesThisPlayerTurn = 0;

  private occurencesThisGameTurn = 0;

  private modifier!: Modifier<TTarget>;

  constructor(
    game: Game,
    private options: {
      eventName: TEvent;
      handler: (
        event: EventMapWithStarEvent<GameEventMap>[TEvent],
        modifier: Modifier<TTarget>
      ) => void;
      filter?: (event: EventMapWithStarEvent<GameEventMap>[TEvent]) => boolean;
      frequencyPerGameTurn?: number;
      priority?: number;
    }
  ) {
    super(game);
    this.wrappedHandler = this.wrappedHandler.bind(this);
    this.onGameTurnEnd = this.onGameTurnEnd.bind(this);
  }

  get eventName() {
    return this.options.eventName;
  }

  /**
   * whether the handler already ran as many times as it can this turn
   */
  get isUsedUp() {
    return (
      isDefined(this.options.frequencyPerGameTurn) &&
      this.occurencesThisGameTurn >= this.options.frequencyPerGameTurn
    );
  }

  private wrappedHandler(event: EventMapWithStarEvent<GameEventMap>[TEvent]) {
    if (this.options.filter && !this.options.filter(event)) {
      return;
    }

    if (this.isUsedUp) return;

    this.occurencesThisPlayerTurn++;
    this.occurencesThisGameTurn++;

    return this.options.handler(event, this.modifier);
  }

  private onGameTurnEnd() {
    this.occurencesThisGameTurn = 0;
  }

  onApplied(target: TTarget, modifier: Modifier<TTarget>): void {
    this.modifier = modifier;
    this.game.on(
      this.options.eventName,
      this.wrappedHandler as any,
      this.options.priority
    );

    if (isDefined(this.options.frequencyPerGameTurn)) {
      this.game.on(GAME_EVENTS.TURN_END, this.onGameTurnEnd);
    }
  }

  onRemoved(): void {
    this.game.off(this.options.eventName, this.wrappedHandler as any);

    if (isDefined(this.options.frequencyPerGameTurn)) {
      this.game.off(GAME_EVENTS.TURN_END, this.onGameTurnEnd);
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  async onReapplied() {}
}
