import type { Battlefield } from '../board/battlefield';
import type { BoardSpace, SerializedBoardSpace } from '../board/board-space.entity';
import type { AttackTarget } from '../game/systems/combat.system';
import type { CombatDamage, Damage, DamageType } from '../utils/damage';
import { TypedSerializableEvent } from '../utils/typed-emitter';
import type { CARD_EVENTS, CardLocation } from './card.enums';
import type { AnyCard, SerializedCard } from './entities/card.entity';
import type { LocationCard } from './entities/location.entity';
import type { MinionCard, SerializedMinionCard } from './entities/minion.entity';
import type { SecretCard, SerializedSecretCard } from './entities/secret.entity';

export class CardExhaustEvent extends TypedSerializableEvent<
  { card: AnyCard },
  { card: string }
> {
  serialize() {
    return {
      card: this.data.card.id
    };
  }
}

export class CardWakeUpEvent extends TypedSerializableEvent<
  { card: AnyCard },
  { card: string }
> {
  serialize() {
    return {
      card: this.data.card.id
    };
  }
}

export class CardDiscardEvent extends TypedSerializableEvent<
  { card: AnyCard },
  { card: SerializedCard }
> {
  serialize() {
    return {
      card: this.data.card.serialize()
    };
  }
}

export class CardAddToHandevent extends TypedSerializableEvent<
  { card: AnyCard; index: number | null },
  { card: SerializedCard; index: number | null }
> {
  serialize() {
    return {
      card: this.data.card.serialize(),
      index: this.data.index
    };
  }
}

export class CardBeforePlayEvent extends TypedSerializableEvent<
  { card: AnyCard },
  { card: SerializedCard }
> {
  serialize() {
    return {
      card: this.data.card.serialize()
    };
  }
}

export class CardAfterPlayEvent extends TypedSerializableEvent<
  { card: AnyCard },
  { card: SerializedCard }
> {
  serialize() {
    return {
      card: this.data.card.serialize()
    };
  }
}

export class CardBeforeDestroyEvent extends TypedSerializableEvent<
  { card: AnyCard; source: AnyCard },
  { card: string; source: string }
> {
  serialize() {
    return {
      card: this.data.card.id,
      source: this.data.source.id
    };
  }
}

export class CardAfterDestroyEvent extends TypedSerializableEvent<
  { card: AnyCard; source: AnyCard },
  { card: string; source: string }
> {
  serialize() {
    return {
      card: this.data.card.id,
      source: this.data.source.id
    };
  }
}

export class CardLeaveBoardEvent extends TypedSerializableEvent<
  { card: AnyCard },
  { card: SerializedCard }
> {
  serialize() {
    return {
      card: this.data.card.serialize()
    };
  }
}

export class CardPlayEvent extends TypedSerializableEvent<
  { card: AnyCard },
  { card: SerializedCard }
> {
  serialize() {
    return {
      card: this.data.card.serialize() as SerializedCard
    };
  }
}

export class CardDeclareUseAbilityEvent extends TypedSerializableEvent<
  { card: AnyCard; abilityId: string },
  { card: SerializedCard; abilityId: string }
> {
  serialize() {
    return {
      card: this.data.card.serialize() as SerializedCard,
      abilityId: this.data.abilityId
    };
  }
}

export class CardDisposedEvent extends TypedSerializableEvent<
  { card: AnyCard },
  { card: string }
> {
  serialize() {
    return {
      card: this.data.card.id
    };
  }
}

export class CardEffectTriggeredEvent extends TypedSerializableEvent<
  { card: AnyCard; message: string },
  { card: string; message: string }
> {
  serialize() {
    return {
      card: this.data.card.id,
      message: this.data.message
    };
  }
}

// emitted once a secret's trigger condition is met and it is revealed, before its effect resolves
export class SecretTriggeredEvent extends TypedSerializableEvent<
  { card: SecretCard },
  { card: SerializedSecretCard }
> {
  serialize() {
    return {
      card: this.data.card.serialize()
    };
  }
}

export class CardBeforeDealCombatDamageEvent extends TypedSerializableEvent<
  {
    card: MinionCard;
    target: AttackTarget;
    affectedCards: MinionCard[];
    damage: CombatDamage;
  },
  { card: string; target: string; damage: number; affectedCards: string[] }
> {
  serialize() {
    return {
      card: this.data.card.id,
      target: this.data.target.id,
      damage: this.data.damage.getFinalAmount(this.data.target),
      affectedCards: this.data.affectedCards.map(card => card.id)
    };
  }
}

export class CardAfterDealCombatDamageEvent extends TypedSerializableEvent<
  {
    card: MinionCard;
    target: AttackTarget;
    damage: CombatDamage;
    affectedCards: MinionCard[];
  },
  {
    card: string;
    target: string;
    damage: number;
    affectedCards: string[];
    isFatal: boolean;
  }
> {
  serialize() {
    return {
      card: this.data.card.id,
      target: this.data.target.id,
      damage: this.data.damage.getFinalAmount(this.data.target),
      affectedCards: this.data.affectedCards.map(card => card.id),
      isFatal: !this.data.target.isAlive
    };
  }
}

export class CardChangeLocationEvent extends TypedSerializableEvent<
  { card: AnyCard; from: CardLocation | null; to: CardLocation },
  { card: string; player: string; from: CardLocation | null; to: CardLocation }
> {
  serialize() {
    return {
      card: this.data.card.id,
      // the card entity is not sent to the opponent when it moves between hidden zones
      player: this.data.card.player.id,
      from: this.data.from,
      to: this.data.to
    };
  }
}

export class CardBeforeTakeDamageEvent extends TypedSerializableEvent<
  { card: MinionCard; source: AnyCard; damage: Damage; amount: number },
  {
    card: string;
    source: string;
    damage: { type: DamageType; amount: number };
    amount: number;
  }
> {
  serialize() {
    return {
      card: this.data.card.id,
      source: this.data.source.id,
      damage: {
        type: this.data.damage.type,
        amount: this.data.damage.getFinalAmount(this.data.card)
      },
      amount: this.data.amount
    };
  }
}

export class CardAfterTakeDamageEvent extends TypedSerializableEvent<
  {
    card: MinionCard;
    source: AnyCard;
    damage: Damage;
    isFatal: boolean;
    amount: number;
  },
  {
    card: SerializedMinionCard;
    source: string;
    damage: { type: DamageType; amount: number };
    isFatal: boolean;
    amount: number;
  }
> {
  serialize() {
    return {
      card: this.data.card.serialize(),
      source: this.data.source.id,
      damage: {
        type: this.data.damage.type,
        amount: this.data.damage.getFinalAmount(this.data.card)
      },
      isFatal: this.data.isFatal,
      amount: this.data.amount
    };
  }
}

export class CardRevealEvent extends TypedSerializableEvent<
  { card: AnyCard },
  { card: SerializedCard }
> {
  serialize() {
    return {
      card: this.data.card.serialize()
    };
  }
}

export class CardHideEvent extends TypedSerializableEvent<
  { card: AnyCard },
  { card: string }
> {
  serialize() {
    return {
      card: this.data.card.id
    };
  }
}

export class CardBeforeMoveEvent extends TypedSerializableEvent<
  { card: AnyCard; to: BoardSpace },
  { card: string; to: SerializedBoardSpace }
> {
  serialize() {
    return {
      card: this.data.card.id,
      to: this.data.to.serialize()
    };
  }
}

export class CardAfterMoveEvent extends TypedSerializableEvent<
  { card: AnyCard; to: BoardSpace; from: BoardSpace },
  { card: string; to: SerializedBoardSpace; from: SerializedBoardSpace }
> {
  serialize() {
    return {
      card: this.data.card.id,
      to: this.data.to.serialize(),
      from: this.data.from.serialize()
    };
  }
}

export class CardScoreEvent extends TypedSerializableEvent<
  { card: AnyCard; battlefield: Battlefield; locationCard: LocationCard },
  { card: string; battlefield: string; locationCard: string }
> {
  serialize() {
    return {
      card: this.data.card.id,
      battlefield: this.data.battlefield.id,
      locationCard: this.data.locationCard.id
    };
  }
}

export class CardAfterScoreEvent extends TypedSerializableEvent<
  {
    card: AnyCard;
    battlefield: Battlefield;
    locationCard: LocationCard;
    newScore: number;
  },
  { card: string; battlefield: string; locationCard: string; newScore: number }
> {
  serialize() {
    return {
      card: this.data.card.id,
      battlefield: this.data.battlefield.id,
      locationCard: this.data.locationCard.id,
      newScore: this.data.newScore
    };
  }
}

export class CardCancelPlayEvent extends TypedSerializableEvent<
  { card: AnyCard },
  { card: string }
> {
  serialize() {
    return {
      card: this.data.card.id
    };
  }
}

export type CardEventMap = {
  [CARD_EVENTS.CARD_EXHAUST]: CardExhaustEvent;
  [CARD_EVENTS.CARD_WAKE_UP]: CardWakeUpEvent;
  [CARD_EVENTS.CARD_DISCARD]: CardDiscardEvent;
  [CARD_EVENTS.CARD_ADD_TO_HAND]: CardAddToHandevent;
  [CARD_EVENTS.CARD_LEAVE_BOARD]: CardLeaveBoardEvent;
  [CARD_EVENTS.CARD_BEFORE_PLAY]: CardBeforePlayEvent;
  [CARD_EVENTS.CARD_AFTER_PLAY]: CardAfterPlayEvent;
  [CARD_EVENTS.CARD_BEFORE_DESTROY]: CardBeforeDestroyEvent;
  [CARD_EVENTS.CARD_AFTER_DESTROY]: CardAfterDestroyEvent;
  [CARD_EVENTS.CARD_DECLARE_PLAY]: CardPlayEvent;
  [CARD_EVENTS.CARD_DECLARE_USE_ABILITY]: CardDeclareUseAbilityEvent;
  [CARD_EVENTS.CARD_DISPOSED]: CardDisposedEvent;
  [CARD_EVENTS.CARD_EFFECT_TRIGGERED]: CardEffectTriggeredEvent;
  [CARD_EVENTS.SECRET_TRIGGERED]: SecretTriggeredEvent;
  [CARD_EVENTS.CARD_BEFORE_DEAL_COMBAT_DAMAGE]: CardBeforeDealCombatDamageEvent;
  [CARD_EVENTS.CARD_AFTER_DEAL_COMBAT_DAMAGE]: CardAfterDealCombatDamageEvent;
  [CARD_EVENTS.CARD_BEFORE_CHANGE_LOCATION]: CardChangeLocationEvent;
  [CARD_EVENTS.CARD_AFTER_CHANGE_LOCATION]: CardChangeLocationEvent;
  [CARD_EVENTS.CARD_BEFORE_TAKE_DAMAGE]: CardBeforeTakeDamageEvent;
  [CARD_EVENTS.CARD_AFTER_TAKE_DAMAGE]: CardAfterTakeDamageEvent;
  [CARD_EVENTS.CARD_BEFORE_REVEAL]: CardRevealEvent;
  [CARD_EVENTS.CARD_AFTER_REVEAL]: CardRevealEvent;
  [CARD_EVENTS.CARD_BEFORE_HIDE]: CardHideEvent;
  [CARD_EVENTS.CARD_AFTER_HIDE]: CardHideEvent;
  [CARD_EVENTS.CARD_BEFORE_MOVE]: CardBeforeMoveEvent;
  [CARD_EVENTS.CARD_AFTER_MOVE]: CardAfterMoveEvent;
  [CARD_EVENTS.BEFORE_SCORE]: CardScoreEvent;
  [CARD_EVENTS.AFTER_SCORE]: CardAfterScoreEvent;
  [CARD_EVENTS.CANCEL_PLAY]: CardCancelPlayEvent;
};
