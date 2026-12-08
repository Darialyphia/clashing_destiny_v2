import { eventEmitter, type EventEmitter } from '../shared/eventEmitter';
import type { Scheduler } from 'convex/server';
import { internal } from '../_generated/api';
import { GameEndedEvent } from '../game/events/gameEnded.event';

export class CurrencySubscribers {
  static INJECTION_KEY = 'currencySubscribers' as const;

  constructor(private ctx: { scheduler: Scheduler; eventEmitter: EventEmitter }) {
    eventEmitter.on(GameEndedEvent.EVENT_NAME, this.onGameEnded.bind(this));
  }

  // scheduled so a failure to award gold can't roll back the end of the game
  private async onGameEnded(event: GameEndedEvent) {
    await this.ctx.scheduler.runAfter(0, internal.currency.awardGameRewards, {
      gameId: event.gameId
    });
  }
}
