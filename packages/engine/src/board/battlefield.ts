import type { BetterExtract, EmptyObject, Serializable, Values } from '@game/shared';
import { CARD_LOCATIONS, type CardLocation } from '../card/card.enums';
import type { Game } from '../game/game';
import type { Player } from '../player/player.entity';
import { BoardSpace } from './board-space.entity';
import type { LocationCard } from '../card/entities/location.entity';
import type { MinionCard } from '../card/entities/minion.entity';
import { Entity } from '../entity';
import { GAME_EVENTS } from '../game/game.events';
import type { AnyCard } from '../card/entities/card.entity';
import type { SecretCard } from '../card/entities/secret.entity';
import { TypedSerializableEvent } from '../utils/typed-emitter';

export type SerializedBattlefield = {
  id: string;
  spaces: string[];
  locationCard: string;
  secretCard: string | null;
  commandmentScore: number;
  opponentCommandmentScore: number;
  player: string;
  zone: 'left_battlefield' | 'right_battlefield';
};
export class Battlefield
  extends Entity<EmptyObject>
  implements Serializable<SerializedBattlefield>
{
  readonly spaces: BoardSpace[];

  locationCard: LocationCard | null = null;

  secretCard: SecretCard | null = null;

  _commandmentScore = 0;

  constructor(
    private game: Game,
    private player: Player,
    readonly zone: BetterExtract<CardLocation, 'left_battlefield' | 'right_battlefield'>
  ) {
    super(`${player.id}_${zone}`, {});
    this.spaces = Array.from(
      { length: game.config.BATTLEFIELD_SLOTS },
      (_, i) =>
        new BoardSpace(game, {
          index: i,
          zone,
          playerId: player.id
        })
    );

    this.game.on(GAME_EVENTS.TURN_START, async () => {
      this._commandmentScore = 0;
    });
  }

  remove(card: AnyCard) {
    if (this.secretCard?.equals(card)) {
      this.secretCard = null;
      return;
    }

    const space = this.spaces.find(space => space.card?.equals(card));
    if (space) {
      space.removeCard();
    }
  }

  get opponentSpaces() {
    if (this.zone === CARD_LOCATIONS.LEFT_BATTLEFIELD) {
      return this.player.opponent.boardSide.leftBattlefield.spaces;
    } else {
      return this.player.opponent.boardSide.rightBattlefield.spaces;
    }
  }

  // the location belongs to one of the players, but both play on it
  get sharedLocationCard(): LocationCard | null {
    return this.locationCard ?? this.opponentBattlefield.locationCard;
  }

  get allSpaces() {
    return [...this.spaces, ...this.opponentSpaces];
  }

  get commandmentScore() {
    return this._commandmentScore;
  }

  get opponentCommandmentScore() {
    if (this.zone === CARD_LOCATIONS.LEFT_BATTLEFIELD) {
      return this.player.opponent.boardSide.leftBattlefield.commandmentScore;
    } else {
      return this.player.opponent.boardSide.rightBattlefield.commandmentScore;
    }
  }

  get isWinning() {
    return this.commandmentScore > this.opponentCommandmentScore;
  }

  get isLosing() {
    return this.commandmentScore < this.opponentCommandmentScore;
  }

  get isDraw() {
    return this.commandmentScore === this.opponentCommandmentScore;
  }

  get opponentBattlefield() {
    if (this.zone === CARD_LOCATIONS.LEFT_BATTLEFIELD) {
      return this.player.opponent.boardSide.leftBattlefield;
    } else {
      return this.player.opponent.boardSide.rightBattlefield;
    }
  }

  // sets the influence without score change events, for scripted setups
  setScore(amount: number) {
    this._commandmentScore = amount;
  }

  async gainScore(amount: number) {
    this._commandmentScore += amount;
    await this.game.emit(
      BATTLEFIELD_EVENTS.SCORE_CHANGE,
      new BoardScoreChangeEvent({ amount })
    );
  }

  async loseScore(amount: number) {
    this._commandmentScore -= Math.max(0, amount);
    await this.game.emit(
      BATTLEFIELD_EVENTS.SCORE_CHANGE,
      new BoardScoreChangeEvent({ amount })
    );
  }

  has(card: MinionCard) {
    return this.allSpaces.some(space => space.card?.equals(card));
  }

  serialize() {
    return {
      id: this.id,
      spaces: this.spaces.map(space => space.id),
      locationCard: (this.locationCard?.id ?? this.opponentBattlefield.locationCard?.id)!,
      secretCard: this.secretCard?.id ?? null,
      commandmentScore: this.commandmentScore,
      opponentCommandmentScore: this.opponentCommandmentScore,
      player: this.player.id,
      zone: this.zone
    };
  }
}

export const BATTLEFIELD_EVENTS = {
  SCORE_CHANGE: 'scoreChange'
} as const;
export type BattlefieldEvent = Values<typeof BATTLEFIELD_EVENTS>;
export class BoardScoreChangeEvent extends TypedSerializableEvent<
  { amount: number },
  { amount: number }
> {
  serialize() {
    return {
      amount: this.data.amount
    };
  }
}

export type BattlefieldEventMap = {
  [BATTLEFIELD_EVENTS.SCORE_CHANGE]: BoardScoreChangeEvent;
};
