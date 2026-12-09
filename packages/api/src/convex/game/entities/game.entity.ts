import type { Doc, Id } from '../../_generated/dataModel';
import type { GameOverReason } from '@game/engine/src/game/game.enums';
import { Entity } from '../../shared/entity';
import type { UserId } from '../../users/entities/user.entity';
import { DomainError } from '../../utils/error';
import { GAME_STATUS, LIVE_GAME_STATUSES } from '../game.constants';
import { gameResultFor } from '../gameResults';
import { GamePlayer } from './gamePlayer.entity';

export type GameData = {
  game: GameDoc;
  players: GamePlayer[];
};

export type GameId = Id<'games'>;
export type GameDoc = Doc<'games'>;

export class Game extends Entity<GameId, GameData> {
  get status() {
    return this.data.game.status;
  }

  get seed() {
    return this.data.game.seed;
  }

  get players() {
    return this.data.players;
  }

  get cancellationId() {
    return this.data.game.cancellationId;
  }

  get type() {
    return this.data.game.type;
  }

  get endReason() {
    return this.data.game.endReason;
  }

  get matchmakingId() {
    return this.data.game.matchmakingId;
  }

  get elapsedTurns() {
    return this.data.game.elapsedTurns;
  }

  get winnerId() {
    return this.data.game.winnerId;
  }

  get options() {
    return { ...this.data.game.options };
  }

  hasPlayer(userId: UserId) {
    return this.data.players.some(player => player.userId === userId);
  }

  get canCancel() {
    return LIVE_GAME_STATUSES.includes(this.status);
  }

  scheduleCancellation(scheduledFunctionId: Id<'_scheduled_functions'>) {
    if (!this.canCancel) {
      throw new DomainError('Game cannot be cancelled');
    }
    this.data.game.cancellationId = scheduledFunctionId;
  }

  abortCancellation() {
    if (!this.data.game.cancellationId) {
      throw new DomainError('No cancellation scheduled for this game');
    }
    this.data.game.cancellationId = undefined;
  }

  cancel() {
    if (!this.canCancel) {
      throw new DomainError('Game cannot be cancelled');
    }
    this.data.game.status = GAME_STATUS.CANCELLED;
  }

  get canMarkReady() {
    return this.status === GAME_STATUS.INITIALIZING;
  }

  markReady() {
    if (!this.canMarkReady) {
      throw new DomainError('Game cannot be marked as ready');
    }
    this.data.game.status = GAME_STATUS.WAITING_FOR_PLAYERS;
  }

  get canStart() {
    return this.status === GAME_STATUS.WAITING_FOR_PLAYERS;
  }

  start() {
    if (!this.canStart) {
      throw new DomainError('Game cannot be started');
    }
    this.data.game.status = GAME_STATUS.ONGOING;
  }

  get canFinish() {
    return this.status === GAME_STATUS.ONGOING;
  }

  finish(input: {
    winnerId: UserId | null;
    elapsedTurns?: number;
    endReason?: GameOverReason;
    finishedAt: number;
  }) {
    if (!this.canFinish) {
      throw new DomainError('Game cannot be finished');
    }
    this.data.game.status = GAME_STATUS.FINISHED;
    this.data.game.winnerId = input.winnerId;
    this.data.game.elapsedTurns = input.elapsedTurns;
    this.data.game.endReason = input.endReason;
    for (const player of this.data.players) {
      player.recordResult(gameResultFor(input.winnerId, player.userId), input.finishedAt);
    }
  }

  setOptions(options: Partial<GameDoc['options']>) {
    this.data.game.options = {
      ...this.data.game.options,
      ...options
    };
  }
}
