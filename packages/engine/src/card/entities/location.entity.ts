import { isDefined } from '@game/shared';
import type { Game } from '../../game/game';
import type { Player } from '../../player/player.entity';
import { type LocationBlueprint } from '../card-blueprint';
import { CARD_LOCATIONS } from '../card.enums';
import {
  Card,
  makeCardInterceptors,
  type CardInterceptors,
  type CardOptions,
  type SerializedCard
} from './card.entity';
import type { MinionCard } from './minion.entity';
import { Interceptable } from '../../utils/interceptable';

export type SerializedLocationCard = SerializedCard;
export type LocationCardInterceptors = CardInterceptors & {
  canMinionsBePlayedHere: Interceptable<boolean, LocationCard>;
};

export class LocationCard extends Card<
  SerializedLocationCard,
  LocationCardInterceptors,
  LocationBlueprint
> {
  constructor(game: Game, player: Player, options: CardOptions<LocationBlueprint>) {
    super(
      game,
      player,
      { ...makeCardInterceptors(), canMinionsBePlayedHere: new Interceptable() },
      options
    );
  }

  canPlay(): boolean {
    return true;
  }

  async play() {
    await this.resolve(async () => {
      await this.reveal();
      await this.blueprint.onPlay(this.game, this);
    });

    return { cancelled: false };
  }

  get battlefield() {
    if (
      this.location !== CARD_LOCATIONS.LEFT_BATTLEFIELD &&
      this.location !== CARD_LOCATIONS.RIGHT_BATTLEFIELD
    ) {
      return null;
    }

    if (this.location === CARD_LOCATIONS.LEFT_BATTLEFIELD) {
      return this.player.boardSide.leftBattlefield;
    } else {
      return this.player.boardSide.rightBattlefield;
    }
  }

  // whether both players can play any minion directly at the battlefield of this location
  get canMinionsBePlayedHere(): boolean {
    return this.interceptors.canMinionsBePlayedHere.getValue(false, this);
  }

  isOnSameBattlefieldAs(card: MinionCard) {
    if (!this.battlefield || !card.isOnBattlefield) return false;
    return this.battlefield!.allSpaces.map(space => space.card)
      .filter(isDefined)
      .some(c => c.equals(card));
  }

  serialize(): SerializedLocationCard {
    return {
      ...this.serializeBase()
    };
  }
}
