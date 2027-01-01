import type { DeckFactionId } from '../card/factions/factions';
import { CardManagerComponent } from '../card/components/card-manager.component';
import { type Game } from '../game/game';
import { assert, isDefined, type MaybePromise, type Serializable } from '@game/shared';
import type { AnyCard } from '../card/entities/card.entity';
import { NotEnoughManaError } from '../card/card-errors';
import { CardTrackerComponent } from './components/cards-tracker.component';
import { EventTracker } from './components/event-tracker.component';
import { Interceptable } from '../utils/interceptable';
import type { Ability, AbilityOwner } from '../card/entities/ability.entity';
import { EntityWithModifiers } from '../modifier/entity-with-modifiers';
import { cloneDeep } from 'lodash-es';
import { ManaManagerComponent } from './components/mana-manager.component';
import { LevelManagerComponent } from './components/level-manager.component';
import { isMinion } from '../card/card-utils';
import { match } from 'ts-pattern';
import { BoardSide, type SerializedBoardSide } from '../board/board-side.entity';
import { GAME_EVENTS } from '../game/game.events';
import { PlayerGainVictoryPointEvent } from './player.events';

export type PlayerOptions = {
  id: string;
  name: string;
  deck: {
    cards: { blueprintId: string; isFoil: boolean; foilEffectId?: string | null }[];
    // the faction the deck is built for; without one, no card is Off-faction
    factionId?: DeckFactionId | null;
    // what the front of every card of the player looks like, the default skin if there is none
    cardSkinId?: string | null;
    // what the player's side of the board looks like, the default board if there is none
    boardSkinId?: string | null;
  };
};

export type SerializedPlayer = {
  id: string;
  entityType: 'player';
  name: string;
  hand: Array<{ cardId: string; isLocked: boolean; isRevealed: boolean }>;
  handSize: number;
  // the opponent sees how many cards are in the Reserve, not which
  reserveSize: number;
  discardPile: string[];
  banishPile: string[];
  remainingCardsInMainDeck: number;
  isPlayer1: boolean;
  maxMana: number;
  currentMana: number;
  manaRegen: number;
  boardSide: SerializedBoardSide;
  victoryPoints: number;
  level: number;
  exp: number;
  expToNextLevel: number | null;
  canLevelUp: boolean;
  hasLeveledUpThisTurn: boolean;
  boardSkinId: string | null;
};

export type PlayerInterceptors = {
  cardsDrawnForTurn: Interceptable<number>;
  manaRegen: Interceptable<number>;
};

const makeInterceptors = (): PlayerInterceptors => {
  return {
    cardsDrawnForTurn: new Interceptable(),
    manaRegen: new Interceptable()
  };
};

export class Player
  extends EntityWithModifiers<PlayerInterceptors>
  implements Serializable<SerializedPlayer>
{
  readonly cardManager: CardManagerComponent;

  readonly cardTracker: CardTrackerComponent;

  readonly eventTracker: EventTracker;

  readonly manaManager = new ManaManagerComponent(this.game, this);

  readonly levelManager = new LevelManagerComponent(this.game, this);

  readonly boardSide: BoardSide;

  private options: PlayerOptions;

  private _victoryPoints = 0;

  hasPassedThisTurn = false;

  constructor(game: Game, options: PlayerOptions) {
    super(options.id, game, makeInterceptors());
    this.options = cloneDeep(options);
    this.game = game;
    this.boardSide = new BoardSide(this.game, this);

    this.cardTracker = new CardTrackerComponent(game, this);
    this.eventTracker = new EventTracker(game);
    this.cardManager = new CardManagerComponent(game, this, {
      maxHandSize: this.game.config.MAX_HAND_SIZE,
      shouldShuffleDeck: this.game.config.SHUFFLE_DECK_ON_GAME_START,
      deck: options.deck.cards
    });
  }

  async init() {
    let now = performance.now();
    await this.cardManager.init();
    this.game.logger.log(
      `[Player ${this.id}] Card manager initialized in ${(performance.now() - now).toFixed(0)}ms`
    );
    now = performance.now();
    this.manaManager.init();
    this.game.logger.log(
      `[Player ${this.id}] Mana manager initialized in ${(performance.now() - now).toFixed(0)}ms`
    );
  }

  get victoryPoints() {
    return this._victoryPoints;
  }

  // sets the total without gain events, for scripted setups
  setVictoryPoints(total: number) {
    this._victoryPoints = total;
  }

  async gainVictoryPoints(amount: number) {
    await this.game.emit(
      GAME_EVENTS.PLAYER_BEFORE_GAIN_VICTORY_POINT,
      new PlayerGainVictoryPointEvent({
        player: this,
        amount,
        total: this._victoryPoints
      })
    );
    this._victoryPoints += amount;
    await this.game.emit(
      GAME_EVENTS.PLAYER_AFTER_GAIN_VICTORY_POINT,
      new PlayerGainVictoryPointEvent({
        player: this,
        amount,
        total: this._victoryPoints
      })
    );
  }

  get cardsDrawnForTurn() {
    const base = match(this.game.config.CARD_DRAW_MODE)
      .with('fixed', () => this.game.config.CARDS_DRAWN_PER_TURN)
      .with('threshold', () =>
        Math.max(0, this.game.config.CARDS_DRAWN_PER_TURN - this.cardManager.hand.length)
      )
      .exhaustive();

    return this.interceptors.cardsDrawnForTurn.getValue(base, {});
  }

  get name() {
    return this.options.name;
  }

  get isPlayer1() {
    return this.game.playerSystem.player1.equals(this);
  }

  get opponent() {
    return this.game.playerSystem.players.find(p => !p.equals(this))!;
  }

  get minionsInBase() {
    return this.boardSide.base
      .map(space => space.card)
      .filter(isDefined)
      .filter(isMinion);
  }

  get minionsInLeftBattlefield() {
    return this.boardSide.leftBattlefield.spaces
      .map(space => space.card)
      .filter(isDefined)
      .filter(isMinion);
  }

  get minionsInRightBattlefield() {
    return this.boardSide.rightBattlefield.spaces
      .map(space => space.card)
      .filter(isDefined)
      .filter(isMinion);
  }

  get minionsInBattlefield() {
    return [...this.minionsInLeftBattlefield, ...this.minionsInRightBattlefield];
  }

  get minions() {
    return [...this.minionsInBase, ...this.minionsInBattlefield];
  }

  get allCardsInPlay() {
    return this.boardSide.allSpaces.map(space => space.card).filter(isDefined);
  }

  get enemyMinions() {
    return this.opponent.minions;
  }

  get isInteractive() {
    return this.game.interaction.isInteractive(this);
  }

  async useAbility(ability: Ability<AbilityOwner>, onResolved: () => MaybePromise<void>) {
    assert(this.canSpendMana(ability.manaCost), new NotEnoughManaError());
    await ability.use(onResolved);
  }

  get hasInitiative() {
    return this.game.turnSystem.initiativePlayer.equals(this);
  }

  passTurn() {
    this.hasPassedThisTurn = true;
  }

  async startTurn() {
    this.hasPassedThisTurn = false;
    this.levelManager.onTurnStart();

    for (const card of this.allCardsInPlay) {
      if (card.shouldWakeUpAtTurnStart) {
        await card.wakeUp();
      }
    }
  }

  generateCard<T extends AnyCard>(
    blueprintId: string,
    isFoil: boolean,
    foilEffectId?: string | null
  ) {
    const card = this.game.cardSystem.addCard<T>(this, blueprintId, isFoil, foilEffectId);

    return card;
  }

  get mana() {
    return this.manaManager.mana;
  }

  get maxMana() {
    return this.manaManager.maxMana;
  }

  get manaRegen() {
    return this.manaManager.manaRegen;
  }

  async spendMana(amount: number) {
    await this.manaManager.spend(amount);
  }

  async gainMana(amount: number) {
    await this.manaManager.gain(amount);
  }

  canSpendMana(amount: number) {
    return this.mana >= amount;
  }

  get deckFactionId(): DeckFactionId | null {
    return this.options.deck.factionId ?? null;
  }

  get cardSkinId(): string | null {
    return this.options.deck.cardSkinId ?? null;
  }

  get level() {
    return this.levelManager.level;
  }

  get exp() {
    return this.levelManager.exp;
  }

  get canLevelUp() {
    return this.levelManager.canLevelUp;
  }

  async gainExp(amount: number) {
    await this.levelManager.gainExp(amount);
  }

  async levelUp() {
    await this.levelManager.levelUp();
  }

  serialize() {
    return {
      id: this.id,
      entityType: 'player' as const,
      name: this.options.name,
      hand: this.cardManager.hand.map(card => ({
        cardId: card.id,
        isLocked: false,
        isRevealed: card.isRevealed
      })),
      handSize: this.cardManager.hand.length,
      reserveSize: this.cardManager.reserve.size,
      discardPile: [...this.cardManager.discardPile].map(card => card.id),
      banishPile: [...this.cardManager.banishPile].map(card => card.id),
      remainingCardsInMainDeck: this.cardManager.mainDeck.cards.length,
      isPlayer1: this.isPlayer1,
      currentMana: this.mana,
      maxMana: this.maxMana,
      manaRegen: this.manaRegen,
      boardSide: this.boardSide.serialize(),
      victoryPoints: this.victoryPoints,
      level: this.level,
      exp: this.exp,
      expToNextLevel: this.levelManager.expToNextLevel,
      canLevelUp: this.canLevelUp,
      hasLeveledUpThisTurn: this.levelManager.hasLeveledUpThisTurn,
      boardSkinId: this.options.deck.boardSkinId ?? null
    };
  }
}
