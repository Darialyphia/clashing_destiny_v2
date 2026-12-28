import type { Modifier } from '../modifier.entity';
import { ModifierMixin } from '../modifier-mixin';
import type { Game } from '../../game/game';
import { GAME_EVENTS } from '../../game/game.events';
import type { MaybePromise } from '@game/shared';
import type { MinionCard } from '../../card/entities/minion.entity';
import type { MinionSummonedEvent } from '../../card/events/minion.events';

export type OnEnterHandler = (event: MinionSummonedEvent) => MaybePromise<void>;

export class OnEnterModifierMixin extends ModifierMixin<MinionCard> {
  private modifier!: Modifier<MinionCard>;
  private handler: OnEnterHandler;
  private onlyWhenPlayedFromHand: boolean;

  constructor(
    game: Game,
    options: { handler: OnEnterHandler; onlyWhenPlayedFromHand?: boolean }
  ) {
    super(game);
    this.handler = options.handler;
    this.onlyWhenPlayedFromHand = options.onlyWhenPlayedFromHand ?? false;
    this.onSummoned = this.onSummoned.bind(this);
  }

  async onSummoned(event: MinionSummonedEvent) {
    const { card, triggersOnEnter } = event.data;
    if (!triggersOnEnter || !card.equals(this.modifier.target)) return;
    if (this.onlyWhenPlayedFromHand && !card.isPlayedFromHand) return;
    if (!card.isOnBoard) return;

    await this.handler(event);
  }

  onApplied(card: MinionCard, modifier: Modifier<MinionCard>): void {
    this.modifier = modifier;
    this.game.on(GAME_EVENTS.MINION_SUMMONED, this.onSummoned);
  }

  onRemoved(): void {
    this.game.off(GAME_EVENTS.MINION_SUMMONED, this.onSummoned);
  }

  async onReapplied() {}
}
