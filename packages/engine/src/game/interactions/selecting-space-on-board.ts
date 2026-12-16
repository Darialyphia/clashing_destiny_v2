import { assert, isDefined } from '@game/shared';
import { IllegalTargetError } from '../../input/input-errors';
import type { Player } from '../../player/player.entity';
import type { Game } from '../game';
import { INTERACTION_STATE_TRANSITIONS, INTERACTION_STATES } from '../game.enums';
import {
  InvalidPlayerError,
  UnableToCancelError,
  UnableToCommitError
} from '../game-error';
import type { AnyCard } from '../../card/entities/card.entity';
import type { BoardSpace } from '../../board/board-space.entity';
import type { AOEShape } from '../../aoe/aoe-shape';
import { GAME_EVENTS, GameCancelInteractionEvent } from '../game.events';

export type SelectSpaceOnBoardAiHint = (
  space: BoardSpace,
  game: Game,
  player: Player,
  ctx: SelectingSpaceOnBoardContext
) => number;

export type SelectingSpaceOnBoardContextOptions<T extends boolean = boolean> = {
  player: Player;
  source: AnyCard;
  getLabel: (selectedSpaces: BoardSpace[]) => string;
  isElligible: (space: BoardSpace, selectedSpaces: BoardSpace[]) => boolean;
  canCommit: (selectedSpaces: BoardSpace[]) => boolean;
  isDone(selectedSpaces: BoardSpace[]): boolean;
  timeoutFallback: BoardSpace[];
  canCancel: T;
  getAOE: (ctx: SelectingSpaceOnBoardContext) => AOEShape | null;
  aiHints: {
    shouldPick: SelectSpaceOnBoardAiHint;
  };
};

export class SelectingSpaceOnBoardContext {
  static async create<T extends boolean = boolean>(
    game: Game,
    options: SelectingSpaceOnBoardContextOptions<T>
  ) {
    const instance = new SelectingSpaceOnBoardContext(game, options);
    await instance.init();
    return instance;
  }
  private _selectedSpaces: BoardSpace[] = [];

  readonly isElligible: (space: BoardSpace, selectedSpaces: BoardSpace[]) => boolean;

  private _canCommit: (selectedSpaces: BoardSpace[]) => boolean;

  private isDone: (selectedSpaces: BoardSpace[]) => boolean;

  private _player: Player;

  private timeoutFallback: BoardSpace[];

  private constructor(
    private game: Game,
    private options: SelectingSpaceOnBoardContextOptions
  ) {
    this._player = options.player;
    this.isElligible = options.isElligible;
    this._canCommit = options.canCommit;
    this.isDone = options.isDone;
    this.timeoutFallback = options.timeoutFallback;
  }

  get players() {
    return [this._player];
  }

  get selectedSpaces() {
    return this._selectedSpaces;
  }

  get aiHints() {
    return this.options.aiHints;
  }

  get canCancel() {
    return this.options.canCancel;
  }

  get canCommitSelection() {
    return this.canCommit(this._selectedSpaces);
  }

  get AOEForNextSpace() {
    return Object.fromEntries(
      this.elligibleSpaces.map(space => {
        const spaces = [...this._selectedSpaces, space];
        const aoe = this.options.getAOE(this);
        if (!aoe) return [space.id, []];
        const area = aoe?.getArea(spaces.map(space => space.position));
        return [space.id, area.map(space => space.id)];
      })
    );
  }

  serialize() {
    return {
      players: this.players.map(player => player.id),
      source: this.options.source.id,
      label: this.options.getLabel(this._selectedSpaces),
      selectedSpaces: this._selectedSpaces.map(space => space.serialize()),
      elligibleSpaces: this.elligibleSpaces.map(space => space.serialize()),
      canCommit: this.canCommit(this._selectedSpaces),
      canCancel: this.options.canCancel,
      AOEForNextSpace: this.AOEForNextSpace
    };
  }

  private canCommit(selectedSpaces: BoardSpace[]) {
    if (this.elligibleSpaces.length === 0) return true;

    return this._canCommit(selectedSpaces);
  }

  async init() {}

  get elligibleSpaces() {
    return this.game.boardSystem.boardSpaces.filter(space =>
      this.isElligible(space, this._selectedSpaces)
    );
  }

  private async autoCommitIfAble() {
    const isDone = this.isDone(this._selectedSpaces);
    const canCommit = this.canCommit(this._selectedSpaces);
    if (isDone && canCommit) {
      await this.commit(this._player);
    } else {
      await this.game.snapshotSystem.takeSnapshot();
    }
  }

  async selectSpace(player: Player, id: string) {
    assert(player.equals(this._player), new InvalidPlayerError());
    const space = this.game.boardSystem.getBoardSpaceById(id);
    assert(isDefined(space), new IllegalTargetError());
    assert(this.isElligible(space, this._selectedSpaces), new IllegalTargetError());
    this._selectedSpaces.push(space);
    await this.autoCommitIfAble();
  }

  async commit(player: Player, isTimeout = false) {
    if (isTimeout) {
      this._selectedSpaces = [...this.timeoutFallback];
    } else {
      assert(this.canCommit(this._selectedSpaces), new UnableToCommitError());
    }
    assert(player.equals(this._player), new InvalidPlayerError());
    await this.game.interaction.sendTransition(
      INTERACTION_STATE_TRANSITIONS.COMMIT_SELECTING_SPACE_ON_BOARD,
      {}
    );
    this.game.inputSystem.unpause({ cancelled: false, result: this._selectedSpaces });
  }

  async cancel(player: Player) {
    assert(player.equals(this._player), new InvalidPlayerError());
    assert(this.options.canCancel, new UnableToCancelError());

    await this.game.emit(
      GAME_EVENTS.CANCEL_INTERACTION,
      new GameCancelInteractionEvent({
        interaction: INTERACTION_STATES.SELECTING_SPACE_ON_BOARD
      })
    );
    await this.game.interaction.sendTransition(
      INTERACTION_STATE_TRANSITIONS.CANCEL_SELECTING_SPACE_ON_BOARD,
      {}
    );
    this.game.inputSystem.unpause({ cancelled: true, result: null });
  }
}
