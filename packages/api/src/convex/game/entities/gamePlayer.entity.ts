import type { Doc, Id } from '../../_generated/dataModel';
import { Entity } from '../../shared/entity';
import type { GameResult } from '../game.constants';

export type GamePlayerDoc = Doc<'gamePlayers'>;
export type GamePlayerId = Id<'gamePlayers'>;

export class GamePlayer extends Entity<
  Id<'gamePlayers'>,
  GamePlayerDoc & { username: string }
> {
  get userId() {
    return this.data.userId;
  }

  get deckId() {
    return this.data.deckId;
  }

  get gameId() {
    return this.data.gameId;
  }

  get factionId() {
    return this.data.factionId;
  }

  get result() {
    return this.data.result;
  }

  get finishedAt() {
    return this.data.finishedAt;
  }

  recordResult(result: GameResult, finishedAt: number) {
    this.data.result = result;
    this.data.finishedAt = finishedAt;
  }

  get mmrBefore() {
    return this.data.mmrBefore;
  }

  get mmrAfter() {
    return this.data.mmrAfter;
  }

  get goldRewards() {
    return this.data.goldRewards;
  }

  get isRewarded() {
    return this.data.goldRewards !== undefined;
  }

  recordGoldRewards(rewards: NonNullable<GamePlayerDoc['goldRewards']>) {
    this.data.goldRewards = rewards;
  }

  get isRated() {
    return this.data.mmrAfter !== undefined;
  }

  recordMmrChange(before: number, after: number) {
    this.data.mmrBefore = before;
    this.data.mmrAfter = after;
  }
}
