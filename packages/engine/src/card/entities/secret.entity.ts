import { isDefined } from '@game/shared';
import type { Game } from '../../game/game';
import { GAME_PHASES } from '../../game/game.enums';
import type { Player } from '../../player/player.entity';
import { Interceptable } from '../../utils/interceptable';
import { type SecretBlueprint, type Targets } from '../card-blueprint';
import { CARD_EVENTS, CARD_KINDS, CARD_LOCATIONS } from '../card.enums';
import {
  CardChangeLocationEvent,
  CardEffectTriggeredEvent,
  CardPlayEvent,
  SecretTriggeredEvent
} from '../card.events';
import {
  Card,
  makeCardInterceptors,
  type CardInterceptors,
  type CardOptions,
  type SerializedCard
} from './card.entity';
import type { LocationCard } from './location.entity';
import type { Battlefield } from '../../board/battlefield';
import { type GameEventMap } from '../../game/game.events';
import { DEFAULT_SECRET_FX } from '../sprite-fx';

export type SerializedSecretCard = SerializedCard & {
  // the part of the cost paid when the Secret is set, the rest is paid when it triggers
  upfrontCost: number;
};
export type SecretCardInterceptors = CardInterceptors & {
  canPlay: Interceptable<boolean, SecretCard>;
  canBeTargeted: Interceptable<boolean, SecretCard>;
  upfrontCost: Interceptable<number, SecretCard>;
};

export class SecretCard extends Card<
  SerializedSecretCard,
  SecretCardInterceptors,
  SecretBlueprint<any>
> {
  private targets: Targets | null = null;

  constructor(game: Game, player: Player, options: CardOptions<SecretBlueprint<any>>) {
    super(
      game,
      player,
      {
        ...makeCardInterceptors(),
        canPlay: new Interceptable(),
        canBeTargeted: new Interceptable(),
        upfrontCost: new Interceptable()
      },
      options
    );
    this.wrappedHandler = this.wrappedHandler.bind(this);
    this.onLeaveBoard = this.onLeaveBoard.bind(this);
  }

  get upfrontCost(): number {
    return this.interceptors.upfrontCost.getValue(
      this.game.config.SECRET_UPFRONT_COST,
      this
    );
  }

  override get canPayManaCost() {
    return this.player.mana >= this.upfrontCost;
  }

  override async payManaCost() {
    if (!this.canPayManaCost) return;
    await this.player.manaManager.spend(this.upfrontCost);
    return this.upfrontCost;
  }

  get isCorrectPhaseToPlay() {
    const currentPhase = this.game.gamePhaseSystem.getContext().state;
    return currentPhase === GAME_PHASES.PLAY_CARD || currentPhase === GAME_PHASES.MAIN;
  }

  canPlay() {
    return this.interceptors.canPlay.getValue(
      this.canPlayBase &&
        this.blueprint.canPlay(this.game, this) &&
        this.isCorrectPhaseToPlay,
      this
    );
  }

  private async selectPosition() {
    const result = await this.game.interaction.selectCardsOnBoard<LocationCard>({
      source: this,
      player: this.player,
      label: 'Select position to play',
      canCancel: true,
      isElligible: card => {
        if (card.kind !== CARD_KINDS.LOCATION) return false;
        const locationCard = card as LocationCard;
        if (locationCard.isAlly(this)) {
          return !isDefined(locationCard.battlefield!.secretCard);
        } else
          return !isDefined(locationCard.battlefield!.opponentBattlefield!.secretCard);
      },
      canCommit(selectedSpaces) {
        return selectedSpaces.length === 1;
      },
      isDone(selectedSpaces) {
        return selectedSpaces.length === 1;
      },
      aiHints: {
        shouldPick: card =>
          this.blueprint.aiHints.shouldPlaceAt(
            this.game,
            this,
            (card as LocationCard).battlefield!.zone
          )
      },
      timeoutFallback: []
    });

    return result;
  }

  get battlefield() {
    if (this.location === CARD_LOCATIONS.LEFT_BATTLEFIELD) {
      return this.player.boardSide.leftBattlefield;
    }
    if (this.location === CARD_LOCATIONS.RIGHT_BATTLEFIELD) {
      return this.player.boardSide.rightBattlefield;
    }
    return null;
  }

  get isOnBoard() {
    return (
      this.location === CARD_LOCATIONS.LEFT_BATTLEFIELD ||
      this.location === CARD_LOCATIONS.RIGHT_BATTLEFIELD
    );
  }

  private async wrappedHandler(event: GameEventMap[keyof GameEventMap]) {
    if (!this.blueprint.trigger.filter(this.game, this, event)) {
      return;
    }
    const leftoverCost = this.manaCost - this.upfrontCost;
    if (this.player.mana < leftoverCost) return;

    if (leftoverCost > 0) {
      await this.player.manaManager.spend(leftoverCost);
    }

    await this.game.emit(
      CARD_EVENTS.CARD_EFFECT_TRIGGERED,
      new CardEffectTriggeredEvent({
        card: this,
        message: `${this.blueprint.name} was triggered`
      })
    );
    await this.reveal();
    await this.game.emit(
      CARD_EVENTS.SECRET_TRIGGERED,
      new SecretTriggeredEvent({ card: this })
    );
    await this.game.vfxSystem.playSequence(() =>
      (this.blueprint.fx ?? DEFAULT_SECRET_FX).trigger(this.game, this, event)
    );
    await this.blueprint.onTrigger(this.game, this, event, this.targets!);
    await this.dispose();
  }

  async onLeaveBoard(event: CardChangeLocationEvent) {
    if (!event.data.card.equals(this)) return;
    if (this.isOnBoard) return;

    this.game.off(this.blueprint.trigger.eventName, this.wrappedHandler as any);
    this.game.off(CARD_EVENTS.CARD_AFTER_CHANGE_LOCATION, this.onLeaveBoard);
  }

  async playWithTargets(position: LocationCard, targets: Targets) {
    this.targets = targets;
    await this.resolve(async () => {
      const battlefield = position.isAlly(this)
        ? position.battlefield!
        : position.battlefield!.opponentBattlefield!;
      await this.placeAt(battlefield);
    });

    this.targets = null;
  }

  // immediately sets the secret at the battlefield regardless of current chain or interaction state
  // doesn't trigger BEFORE_PLAY or AFTER_PLAY events
  async playImmediatelyAt(battlefield: Battlefield, targets: Targets) {
    this.targets = targets;
    await this.placeAt(battlefield);
    this.updatePlayedAt();
  }

  private async placeAt(battlefield: Battlefield) {
    await this.removeFromCurrentLocation();
    battlefield.secretCard = this;
    this.game.on(this.blueprint.trigger.eventName, this.wrappedHandler as any);
    this.game.on(CARD_EVENTS.CARD_AFTER_CHANGE_LOCATION, this.onLeaveBoard);
  }

  async play() {
    await this.game.emit(
      CARD_EVENTS.CARD_DECLARE_PLAY,
      new CardPlayEvent({ card: this })
    );

    const positionResult = await this.selectPosition();
    if (positionResult.cancelled) {
      return { cancelled: true };
    }
    const targetsResult = await this.blueprint.getTargets(this.game, this);
    if (targetsResult.cancelled) {
      return { cancelled: true };
    }
    await this.payManaCost();
    await this.playWithTargets(positionResult.result[0], targetsResult.result);

    return { cancelled: false };
  }
  serialize(): SerializedSecretCard {
    return {
      ...this.serializeBase(),
      upfrontCost: this.upfrontCost
    };
  }
}
