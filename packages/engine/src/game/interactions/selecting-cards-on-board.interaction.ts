import { assert } from '@game/shared';
import type { AnyCard } from '../../card/entities/card.entity';
import { IllegalTargetError } from '../../input/input-errors';
import type { Player } from '../../player/player.entity';
import type { Game } from '../game';

import { INTERACTION_STATE_TRANSITIONS, INTERACTION_STATES } from '../game.enums';
import {
  InvalidPlayerError,
  UnableToCancelError,
  UnableToCommitError
} from '../game-error';
import { GAME_EVENTS, GameCancelInteractionEvent } from '../game.events';

export type SelectingCardOnBoardAiHint = (
  card: AnyCard,
  game: Game,
  player: Player,
  ctx: SelectingCardOnBoardContext
) => number;

export type SelectingCardOnBoardContextOptions = {
  player: Player;
  label: string;
  source: AnyCard;
  isElligible: (card: AnyCard, selectedCards: AnyCard[]) => boolean;
  canCommit: (selectedCards: AnyCard[]) => boolean;
  isDone(selectedCards: AnyCard[]): boolean;
  timeoutFallback: AnyCard[];
  canCancel: boolean;
  aiHints: {
    shouldPick: SelectingCardOnBoardAiHint;
  };
};

export class SelectingCardOnBoardContext {
  static async create(game: Game, options: SelectingCardOnBoardContextOptions) {
    const instance = new SelectingCardOnBoardContext(game, options);
    await instance.init();
    return instance;
  }
  private _selectedCards: AnyCard[] = [];

  private timeoutFallback: AnyCard[];

  readonly isElligible: (card: AnyCard, selectedCards: AnyCard[]) => boolean;

  private canCommit: (selectedCards: AnyCard[]) => boolean;

  private isDone: (selectedCards: AnyCard[]) => boolean;

  private _player: Player;

  readonly label: string;

  private constructor(
    private game: Game,
    private options: SelectingCardOnBoardContextOptions
  ) {
    this._player = options.player;
    this.isElligible = options.isElligible;
    this.canCommit = options.canCommit;
    this.isDone = options.isDone;
    this.label = options.label;
    this.timeoutFallback = options.timeoutFallback;
  }

  get players() {
    return [this._player];
  }

  get selectedCards() {
    return this._selectedCards;
  }

  get aiHints() {
    return this.options.aiHints;
  }

  // the card whose effect asks for the selection
  get source() {
    return this.options.source;
  }

  get canCancel() {
    return this.options.canCancel;
  }

  get canCommitSelection() {
    return this.canCommit(this._selectedCards);
  }

  serialize() {
    return {
      players: this.players.map(player => player.id),
      selectedCards: this._selectedCards.map(card => card.id),
      elligibleCards: this.game.cardSystem
        .getAllCardsInPlay()
        .filter(card => this.isElligible(card, this._selectedCards))
        .map(card => card.id),
      canCommit: this.canCommit(this._selectedCards),
      label: this.label,
      canCancel: this.options.canCancel,
      source: this.options.source.id
    };
  }

  async init() {}

  private async autoCommitIfAble() {
    const isDone = this.isDone(this._selectedCards);
    const canCommit = this.canCommit(this._selectedCards);
    if (isDone && canCommit) {
      await this.commit(this._player);
    } else {
      await this.game.snapshotSystem.takeSnapshot();
    }
  }

  async selectCard(player: Player, card: AnyCard) {
    assert(player.equals(this._player), new InvalidPlayerError());
    assert(this.isElligible(card, this._selectedCards), new IllegalTargetError());
    this._selectedCards.push(card);
    await this.autoCommitIfAble();
  }

  async commit(player: Player, isTimeout = false) {
    if (isTimeout) {
      this._selectedCards = [...this.timeoutFallback];
    }
    assert(this.canCommit(this._selectedCards), new UnableToCommitError());
    assert(player.equals(this._player), new InvalidPlayerError());

    await this.game.interaction.sendTransition(
      INTERACTION_STATE_TRANSITIONS.COMMIT_SELECTING_CARDS_ON_BOARD,
      {}
    );

    this.game.inputSystem.unpause({ cancelled: false, result: this._selectedCards });
  }

  async cancel(player: Player) {
    assert(player.equals(this._player), new InvalidPlayerError());
    assert(this.options.canCancel, new UnableToCancelError());
    await this.game.emit(
      GAME_EVENTS.CANCEL_INTERACTION,
      new GameCancelInteractionEvent({
        interaction: INTERACTION_STATES.SELECTING_CARDS_ON_BOARD
      })
    );
    await this.game.interaction.sendTransition(
      INTERACTION_STATE_TRANSITIONS.CANCEL_SELECTING_CARDS_ON_BOARD,
      {}
    );

    this.game.inputSystem.unpause({ cancelled: true, result: null });
  }
}
