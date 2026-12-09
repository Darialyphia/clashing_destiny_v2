import { eventEmitter, type EventEmitter } from '../shared/eventEmitter';
import type { Scheduler } from 'convex/server';
import { PlayersPairedEvent } from '../matchmaking/events/playersPaired.event';
import { internal } from '../_generated/api';
import { GameEndedEvent } from './events/gameEnded.event';

export class GameSubscribers {
  static INJECTION_KEY = 'gameSubscribers' as const;

  constructor(private ctx: { scheduler: Scheduler; eventEmitter: EventEmitter }) {
    eventEmitter.on(PlayersPairedEvent.EVENT_NAME, this.onPlayersPaired.bind(this));
    eventEmitter.on(GameEndedEvent.EVENT_NAME, this.onGameEnded.bind(this));
  }

  private async onGameEnded(event: GameEndedEvent) {
    await this.ctx.scheduler.runAfter(0, internal.games.updateRatings, {
      gameId: event.gameId
    });
  }

  private async onPlayersPaired(event: PlayersPairedEvent) {
    await Promise.all(
      event.pairs.map(async ([participantA, participantB]) => {
        await this.ctx.scheduler.runAfter(0, internal.games.setupRankedGame, {
          matchmakingId: event.matchmakingId,
          pair: [
            {
              userId: participantA.meta.userId,
              deckId: participantA.meta.deckId
            },
            {
              userId: participantB.meta.userId,
              deckId: participantB.meta.deckId
            }
          ]
        });
      })
    );
  }
}
