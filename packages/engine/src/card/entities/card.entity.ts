import { isFunction, type JSONObject, type MaybePromise } from '@game/shared';
import type { Game } from '../../game/game';
import type { Player } from '../../player/player.entity';
import type { CardPosition } from '../components/card-manager.component';
import { Interceptable } from '../../utils/interceptable';
import type { CardBlueprint, CardSounds, MinionSounds, Targets } from '../card-blueprint';
import {
  CARD_EVENTS,
  type CardKind,
  type Rarity,
  CARD_LOCATIONS,
  type CardLocation,
  CARD_KINDS,
  type CardSpeed,
  CARD_SPEED
} from '../card.enums';
import {
  CardAddToHandevent,
  CardAfterDestroyEvent,
  CardAfterPlayEvent,
  CardBeforeDestroyEvent,
  CardBeforePlayEvent,
  CardChangeLocationEvent,
  CardDiscardEvent,
  CardDisposedEvent,
  CardExhaustEvent,
  CardHideEvent,
  CardRevealEvent,
  CardWakeUpEvent
} from '../card.events';
import { match } from 'ts-pattern';
import { KeywordManagerComponent } from '../components/keyword-manager.component';
import { EntityWithModifiers } from '../../modifier/entity-with-modifiers';
import { COMBAT_STEPS, EFFECT_TYPE, INTERACTION_STATES } from '../../game/game.enums';
import { nanoid } from 'nanoid';
import type { BoardSpace } from '../../board/board-space.entity';
import { GAME_EVENTS } from '../../game/game.events';
import { isEligibleForDeckFaction, type FactionId } from '../factions/factions';

export type CardOptions<T extends CardBlueprint = CardBlueprint> = {
  id: string;
  blueprint: T;
  isFoil: boolean;
  /** what it looks like when it is foil, the default foil effect if there is none */
  foilEffectId?: string | null;
};

export type AnyCard = Card<any, any, any>;
export type CardInterceptors = {
  blueprintId: Interceptable<string>;
  manaCost: Interceptable<number | null>;
  manaSupply: Interceptable<number>;
  player: Interceptable<Player>;
  loyalty: Interceptable<number>;
  shouldWakeUpAtTurnStart: Interceptable<boolean>;
  shouldSwitchInitiativeAfterPlay: Interceptable<boolean>;
  playerLevel: Interceptable<number>;
  offFactionManaCostIncrease: Interceptable<number>;
  speed: Interceptable<CardSpeed>;
  shouldCreateChainWhenPlayed: Interceptable<boolean, AnyCard>;
  exp: Interceptable<number>;
};

export const makeCardInterceptors = (): CardInterceptors => ({
  blueprintId: new Interceptable(),
  manaCost: new Interceptable(),
  manaSupply: new Interceptable(),
  player: new Interceptable(),
  loyalty: new Interceptable(),
  shouldWakeUpAtTurnStart: new Interceptable(),
  shouldSwitchInitiativeAfterPlay: new Interceptable(),
  playerLevel: new Interceptable(),
  offFactionManaCostIncrease: new Interceptable(),
  speed: new Interceptable(),
  shouldCreateChainWhenPlayed: new Interceptable(),
  exp: new Interceptable()
});

export type SerializedCard = {
  id: string;
  entityType: 'card';
  art: CardBlueprint['art'][string];
  sounds: MinionSounds | CardSounds | null;
  kind: CardKind;
  rarity: Rarity;
  player: string;
  isExhausted: boolean;
  name: string;
  description: string;
  canPlay: boolean;
  location: CardLocation | null;
  modifiers: string[];
  manaCost: number | null;
  manaSupply: number | null;
  baseManaSupply: number | null;
  keywords: string[];
  unplayableReason: string | null;
  level: number | null;
  factionId: FactionId | null;
  exp: number | null;
  isRevealed: boolean;
  position: string | null;
  speed: CardSpeed;
  isFoil: boolean;
  foilEffectId: string | null;
  // null for the default one
  cardSkinId: string | null;
  faction: FactionId | null;
};

export abstract class Card<
  TSerialized extends JSONObject,
  TInterceptors extends CardInterceptors = CardInterceptors,
  TBlueprint extends CardBlueprint = CardBlueprint
> extends EntityWithModifiers<TInterceptors> {
  protected _baseblueprintId: string;
  protected originalPlayer: Player;

  protected _isExhausted = false;

  readonly keywordManager = new KeywordManagerComponent();

  protected playedAtTurn: number | null = null;

  protected _isRevealed = false;

  isPlayedFromHand = false;

  readonly isFoil: boolean;

  readonly foilEffectId: string | null;

  /** the skin of the deck of the player who created it, even when another one takes it */
  readonly cardSkinId: string | null;

  // where the card was last found, and among the zones of which controller
  private lastPosition: { player: Player; position: CardPosition } | null = null;

  constructor(
    game: Game,
    player: Player,
    interceptors: TInterceptors,
    options: CardOptions<TBlueprint>
  ) {
    super(options.id, game, interceptors);
    this.game = game;
    this.originalPlayer = player;
    this._baseblueprintId = options.blueprint.id;
    this.isFoil = options.isFoil;
    this.foilEffectId = options.foilEffectId ?? null;
    this.cardSkinId = player.cardSkinId;
    this.game.on(
      GAME_EVENTS.CARD_AFTER_CHANGE_LOCATION,
      this.onLocationChange.bind(this)
    );
  }

  get blueprintId() {
    return this.interceptors.blueprintId.getValue(this._baseblueprintId, {});
  }

  get blueprint() {
    return this.game.cardPool[this.blueprintId] as TBlueprint;
  }

  async init() {
    await this.blueprint.onInit(this.game, this as any);
  }

  protected async onLocationChange(event: CardChangeLocationEvent) {
    if (!event.data.card.equals(this)) return;
    if (event.data.to === CARD_LOCATIONS.BASE) return;
    if (event.data.to === CARD_LOCATIONS.LEFT_BATTLEFIELD) return;
    if (event.data.to === CARD_LOCATIONS.RIGHT_BATTLEFIELD) return;

    this._isExhausted = false;
  }

  async copy() {
    const copy = await this.player.generateCard(
      this.blueprintId,
      this.isFoil,
      this.foilEffectId
    );
    return copy;
  }

  get kind() {
    return this.blueprint.kind;
  }

  get keywords() {
    return this.keywordManager.keywords;
  }

  get player() {
    return this.interceptors.player.getValue(this.originalPlayer, {});
  }

  // whoever controls it: the player whose hand, discard pile... it goes back to
  get owner() {
    return this.originalPlayer;
  }

  get isRevealed() {
    return this._isRevealed;
  }

  async reveal() {
    if (this.isRevealed) return;
    await this.game.emit(
      CARD_EVENTS.CARD_BEFORE_REVEAL,
      new CardRevealEvent({ card: this })
    );
    this._isRevealed = true;
    await this.game.emit(
      CARD_EVENTS.CARD_AFTER_REVEAL,
      new CardRevealEvent({ card: this })
    );
  }

  async hide() {
    if (!this.isRevealed) return;
    await this.game.emit(CARD_EVENTS.CARD_BEFORE_HIDE, new CardHideEvent({ card: this }));
    this._isRevealed = false;
    await this.game.emit(CARD_EVENTS.CARD_AFTER_HIDE, new CardHideEvent({ card: this }));
  }

  get isExhausted() {
    return this._isExhausted;
  }

  get shouldWakeUpAtTurnStart() {
    return this.interceptors.shouldWakeUpAtTurnStart.getValue(true, {});
  }

  get shouldSwitchInitiativeAfterPlay() {
    return this.interceptors.shouldSwitchInitiativeAfterPlay.getValue(true, {});
  }

  /**
   * the zone of the card, among the zones of its controller
   * cards also move without any event: where the card was last found is checked again at each read,
   * and only searched again when it is no longer there or its controller changed
   */
  get location() {
    const player = this.player;
    const last = this.lastPosition;
    if (last?.player.equals(player) && last.position.isStillThere()) {
      return last.position.location;
    }
    const position = player.cardManager.locateCard(this.id);
    this.lastPosition = position && { player, position };
    return position?.location;
  }

  get tags() {
    return this.blueprint.tags ?? [];
  }

  get manaCost(): number {
    if ('manaCost' in this.blueprint) {
      const base = this.blueprint.manaCost;

      const cost = this.interceptors.manaCost.getValue(base ?? null, {}) ?? 0;

      return Math.max(0, cost + this.offFactionManaCostIncrease);
    }
    return 0;
  }

  // part of the mana cost: what Loyalty adds to it
  get offFactionManaCostIncrease(): number {
    return this.isOffFaction
      ? this.interceptors.offFactionManaCostIncrease.getValue(0, {})
      : 0;
  }

  get canPayManaCost() {
    if (!this.game.config.SHOULD_PAY_MANA) return true;
    return this.player.mana >= this.manaCost;
  }

  async payManaCost() {
    if (!this.canPayManaCost) return;
    const cost = this.manaCost;
    if (!this.game.config.SHOULD_PAY_MANA) return;
    await this.player.manaManager.spend(this.manaCost);
    return cost;
  }

  get manaSupply(): number {
    if ('manaSupply' in this.blueprint) {
      const base = this.blueprint.manaSupply;

      const supply = this.interceptors.manaSupply.getValue(base ?? null, {}) ?? 0;
      const offFactionPenalty = this.isOffFaction ? 1 : 0;

      return Math.max(0, supply - offFactionPenalty);
    }
    return 0;
  }

  /**
   * Off-faction is measured against the Deck Faction of the player who has the card,
   * so a card taken or generated into another player's possession can become Off-faction.
   */
  get isOffFaction(): boolean {
    const deckFactionId = this.player.deckFactionId;
    if (!deckFactionId) return false;

    return !isEligibleForDeckFaction(this.blueprint, deckFactionId);
  }

  get factionId(): FactionId | null {
    if ('factionId' in this.blueprint) {
      return this.blueprint.factionId;
    }
    return null;
  }

  get level(): number {
    if ('level' in this.blueprint) {
      return this.blueprint.level;
    }
    return 0;
  }

  get meetsLevelRequirement() {
    if (!this.game.config.NEED_LEVEL_TO_PLAY) return true;
    return this.player.level >= this.level;
  }

  // experience gained when this card is banished from the supply
  get exp(): number {
    if ('exp' in this.blueprint) {
      return Math.max(0, this.interceptors.exp.getValue(this.blueprint.exp, {}));
    }
    return 0;
  }

  get position(): BoardSpace | null {
    return (
      [
        ...this.player.boardSide.base,
        ...this.player.boardSide.leftBattlefield.spaces,
        ...this.player.boardSide.rightBattlefield.spaces
      ].find(space => space.card?.equals(this)) ?? null
    );
  }

  protected async dispose() {
    await match(this.kind)
      .with(
        CARD_KINDS.MINION,
        CARD_KINDS.SPELL,
        CARD_KINDS.ARTIFACT,
        CARD_KINDS.SECRET,
        async () => {
          await this.sendToDiscardPile();
        }
      )
      .with(CARD_KINDS.LOCATION, async () => {
        await this.sendToBanishPile();
      })
      .exhaustive();

    await this.game.emit(
      CARD_EVENTS.CARD_DISPOSED,
      new CardDisposedEvent({ card: this })
    );
  }

  get shouldCreateChainWhenPlayed(): boolean {
    return this.interceptors.shouldCreateChainWhenPlayed.getValue(
      this.game.config.EFFECT_CHAIN,
      this
    );
  }

  protected async insertInChainOrExecute(
    handler: () => Promise<void>,
    options: {
      targets: Targets<AnyCard>;
      onResolved?: () => MaybePromise<void>;
    }
  ) {
    const effect = {
      id: `effect-${this.game.effectChainSystem.currentChain?.stack.length ?? 0}-${nanoid(4)}`,
      type: EFFECT_TYPE.CARD,
      source: this,
      targets: options.targets,
      handler: async () => {
        await this.resolve(handler);
        this.isPlayedFromHand = false;
      },
      shouldHideTargetArrows: this.blueprint.shouldHideTargetArrows ?? false
    };

    await this.payManaCost();

    if (!this.shouldCreateChainWhenPlayed) {
      await effect.handler();
      return await this.game.snapshotSystem.takeSnapshot();
    }

    if (this.game.effectChainSystem.currentChain) {
      if (this.game.effectChainSystem.currentChain.canAddEffect(this.player)) {
        await this.game.effectChainSystem.addEffect(effect, this.player);
      } else {
        // this can happen if a card is played as part of an other card effect
        // the card wiill be played while the current chain is resolving, so let's just execute it immediately
        await effect.handler();
        return await this.game.snapshotSystem.takeSnapshot();
      }
    } else {
      await this.game.effectChainSystem.createChain({
        initialPlayer: this.player,
        initialEffect: effect,
        onResolved: options.onResolved
      });
    }
  }

  async resolve(handler: () => Promise<void>) {
    await this.game.emit(
      CARD_EVENTS.CARD_BEFORE_PLAY,
      new CardBeforePlayEvent({ card: this })
    );
    this.updatePlayedAt();

    await handler();

    await this.game.emit(
      CARD_EVENTS.CARD_AFTER_PLAY,
      new CardAfterPlayEvent({ card: this })
    );
  }

  removeFromCurrentLocation() {
    // resolve location and controller before clearing the player interceptor:
    // a card controlled by another player (ex: Dominate Will) is located in
    // that player's zones, not its original owner's
    const location = this.location;
    if (!location) {
      return;
    }
    const player = this.player;
    this.interceptors.player.clear();
    match(location)
      .with(CARD_LOCATIONS.HAND, () => {
        player.cardManager.removeFromHand(this);
      })
      .with(CARD_LOCATIONS.DISCARD_PILE, () => {
        player.cardManager.removeFromDiscardPile(this);
      })
      .with(CARD_LOCATIONS.BANISH_PILE, () => {
        player.cardManager.removeFromBanishPile(this);
      })
      .with(CARD_LOCATIONS.MAIN_DECK, () => {
        player.cardManager.mainDeck.pluck(this);
      })
      .with(CARD_LOCATIONS.LOCATION_DECK, () => {
        player.cardManager.locationDeck.pluck(this as any);
      })
      .with(
        CARD_LOCATIONS.BASE,
        CARD_LOCATIONS.LEFT_BATTLEFIELD,
        CARD_LOCATIONS.RIGHT_BATTLEFIELD,
        () => {
          player.boardSide.remove(this);
        }
      )
      .with(CARD_LOCATIONS.RESERVE, () => {
        player.cardManager.removeFromReserve(this);
      })
      .exhaustive();
  }

  async sendToDiscardPile() {
    await this.changeLocation(CARD_LOCATIONS.DISCARD_PILE, () =>
      this.originalPlayer.cardManager.sendToDiscardPile(this)
    );
  }

  async sendToBanishPile() {
    await this.changeLocation(CARD_LOCATIONS.BANISH_PILE, () =>
      this.originalPlayer.cardManager.sendToBanishPile(this)
    );
  }

  async sendToTopOfDeck() {
    await this.changeLocation(CARD_LOCATIONS.MAIN_DECK, () =>
      this.player.cardManager.mainDeck.addToTop(this)
    );
  }

  async sendToBottomOfDeck() {
    await this.changeLocation(CARD_LOCATIONS.MAIN_DECK, () =>
      this.player.cardManager.mainDeck.addToBottom(this)
    );
  }

  async shuffleIntoDeck() {
    await this.changeLocation(CARD_LOCATIONS.MAIN_DECK, () =>
      this.player.cardManager.mainDeck.addAtRandomPosition(this)
    );
  }

  protected async changeLocation(
    to: CardLocation,
    move: () => MaybePromise<void>,
    options: { removeBeforeMove?: boolean } = {}
  ) {
    const { removeBeforeMove = true } = options;
    const from = this.location ?? null;
    await this.game.emit(
      CARD_EVENTS.CARD_BEFORE_CHANGE_LOCATION,
      new CardChangeLocationEvent({ card: this, to, from })
    );
    if (removeBeforeMove) this.removeFromCurrentLocation();
    await move();
    await this.game.emit(
      CARD_EVENTS.CARD_AFTER_CHANGE_LOCATION,
      new CardChangeLocationEvent({ card: this, to, from })
    );
  }

  protected updatePlayedAt() {
    this.playedAtTurn = this.game.turnSystem.elapsedTurns;
  }

  get isIncombatPhaseBeforeChain() {
    return this.game.combatSystem.state === COMBAT_STEPS.DECLARE_TARGET;
  }

  get speed() {
    return this.interceptors.speed.getValue(this.blueprint.speed, {});
  }

  get canPlayDuringChain() {
    return this.speed === CARD_SPEED.FAST;
  }

  protected get canPlayBase() {
    if (this.isIncombatPhaseBeforeChain) {
      return false;
    }

    if (this.game.effectChainSystem.currentChain && !this.canPlayDuringChain) {
      return false;
    }

    if (this.game.interaction.getState() !== INTERACTION_STATES.IDLE) {
      return false;
    }

    return (
      this.location === CARD_LOCATIONS.HAND &&
      this.meetsLevelRequirement &&
      this.canPayManaCost
    );
  }

  // whether the board has room for the card, for those that need a slot
  get hasAvailablePosition() {
    return true;
  }

  abstract canPlay(): boolean;

  get unplayableReason(): string | null {
    if (this.canPlay()) {
      return null;
    }

    if (this.location !== CARD_LOCATIONS.HAND) {
      return null; // we avoid sending a message as it wont be used client side and this allows us to drastically reduce game snapshot size
    }

    if (this.isIncombatPhaseBeforeChain) {
      return 'You need to declare the attack target before playing cards.';
    }

    if (this.game.effectChainSystem.currentChain && !this.canPlayDuringChain) {
      return "Can't play during an effect chain.";
    }

    if (this.game.interaction.getState() !== INTERACTION_STATES.IDLE) {
      return 'You cannot play cards from hand right now.';
    }

    if (!this.meetsLevelRequirement) {
      return `Requires level ${this.level}.`;
    }

    if (!this.canPayManaCost) {
      return 'Cannot pay mana cost.';
    }

    if (!this.hasAvailablePosition) {
      return 'You have no empty slot for this card.';
    }

    return 'You cannot play this card';
  }

  abstract play(): Promise<{ cancelled: boolean }>;

  get description() {
    return isFunction(this.blueprint.description)
      ? this.blueprint.description()
      : this.blueprint.description;
  }

  protected serializeBase(): SerializedCard {
    return {
      id: this.id,
      isFoil: this.isFoil,
      foilEffectId: this.foilEffectId,
      cardSkinId: this.cardSkinId,
      art: this.blueprint.art.default,
      sounds: 'sounds' in this.blueprint ? (this.blueprint.sounds ?? null) : null,
      entityType: 'card',
      rarity: this.blueprint.rarity,
      player: this.player.id,
      kind: this.kind,
      isExhausted: this.isExhausted,
      name: this.blueprint.name,
      description:
        this.blueprint?.dynamicDescription?.(this.game, this) ?? this.description,
      canPlay: this.canPlay(),
      location: this.location ?? null,
      modifiers: this.modifiers.list
        .filter(mod => mod.isEnabled)
        .map(modifier => modifier.id),
      manaCost: 'manaCost' in this.blueprint ? this.manaCost : null,
      manaSupply: 'manaSupply' in this.blueprint ? this.manaSupply : null,
      baseManaSupply: 'manaSupply' in this.blueprint ? this.blueprint.manaSupply : null,
      keywords: this.keywords.map(keyword => keyword.id),
      unplayableReason: this.unplayableReason,
      level: 'level' in this.blueprint ? this.level : null,
      factionId: this.factionId,
      exp: 'exp' in this.blueprint ? this.exp : null,
      isRevealed: this.isRevealed,
      position: this.position?.id ?? null,
      speed: this.speed,
      faction: this.factionId
    };
  }

  abstract serialize(): TSerialized;

  async discard() {
    await (this as this).game.emit(
      CARD_EVENTS.CARD_DISCARD,
      new CardDiscardEvent({ card: this })
    );
    this.player.cardManager.discard(this);
  }

  async addToHand(index?: number) {
    await this.changeLocation(CARD_LOCATIONS.HAND, async () => {
      await this.player.cardManager.addToHand(this, index);
      // a card played earlier is hidden from the opponent again
      await this.hide();
      await this.game.emit(
        CARD_EVENTS.CARD_ADD_TO_HAND,
        new CardAddToHandevent({ card: this, index: index ?? null })
      );
    });
  }

  async addToReserve() {
    await this.changeLocation(CARD_LOCATIONS.RESERVE, async () => {
      await this.player.cardManager.sendToReserve(this);
    });
  }

  async exhaust() {
    if (this.isExhausted) return;
    await this.game.emit(CARD_EVENTS.CARD_EXHAUST, new CardExhaustEvent({ card: this }));
    this._isExhausted = true;
  }

  exhaustSilently() {
    this._isExhausted = true;
  }

  async wakeUp() {
    if (!this.isExhausted) return;
    await this.game.emit(CARD_EVENTS.CARD_WAKE_UP, new CardWakeUpEvent({ card: this }));
    this._isExhausted = false;
  }

  async destroy(source: AnyCard) {
    await this.game.emit(
      CARD_EVENTS.CARD_BEFORE_DESTROY,
      new CardBeforeDestroyEvent({ card: this, source })
    );

    this._isExhausted = false;

    await this.dispose();
    await this.game.emit(
      CARD_EVENTS.CARD_AFTER_DESTROY,
      new CardAfterDestroyEvent({ card: this, source })
    );
  }

  isAlly(card: AnyCard | Player) {
    if (card instanceof Card) {
      return this.player.equals(card.player);
    }
    return this.player.equals(card);
  }

  isEnemy(card: AnyCard | Player) {
    return !this.isAlly(card);
  }
}
