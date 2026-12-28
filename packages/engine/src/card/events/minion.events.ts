import type { Values } from '@game/shared';
import type { MinionCard, SerializedMinionCard } from '../entities/minion.entity';
import { TypedSerializableEvent } from '../../utils/typed-emitter';
import type { BoardSpace, SerializedBoardSpace } from '../../board/board-space.entity';

export const MINION_EVENTS = {
  MINION_SUMMONED: 'minion.summoned',
  MINION_BEFORE_HEAL: 'minion.before-heal',
  MINION_AFTER_HEAL: 'minion.after-heal',
  MINION_BEFORE_USE_ABILITY: 'minion.before-use-ability',
  MINION_AFTER_USE_ABILITY: 'minion.after-use-ability',
  MINION_BACKSTAB: 'minion.backstab',
  MINION_HATCHED: 'minion.hatched'
} as const;
export type MinionEvents = Values<typeof MINION_EVENTS>;

export class MinionCardHealEvent extends TypedSerializableEvent<
  { card: MinionCard; amount: number },
  { card: SerializedMinionCard; amount: number }
> {
  serialize() {
    return {
      card: this.data.card.serialize(),
      amount: this.data.amount
    };
  }
}

export class MinionUsedAbilityEvent extends TypedSerializableEvent<
  { card: MinionCard; abilityId: string },
  { card: SerializedMinionCard; abilityId: string }
> {
  serialize() {
    return {
      card: this.data.card.serialize(),
      abilityId: this.data.abilityId
    };
  }
}

/**
 * isPlayed is false for a minion put on the board by an effect instead of being played
 * triggersOnEnter is always true for a played minion, and up to the effect for the others
 */
export class MinionSummonedEvent extends TypedSerializableEvent<
  {
    card: MinionCard;
    position: BoardSpace;
    isPlayed: boolean;
    triggersOnEnter: boolean;
  },
  { card: SerializedMinionCard; position: SerializedBoardSpace; isPlayed: boolean }
> {
  serialize() {
    return {
      card: this.data.card.serialize(),
      position: this.data.position.serialize(),
      isPlayed: this.data.isPlayed
    };
  }
}

export class MinionBackstabEvent extends TypedSerializableEvent<
  { card: MinionCard; target: MinionCard },
  { card: SerializedMinionCard; target: SerializedMinionCard }
> {
  serialize() {
    return {
      card: this.data.card.serialize(),
      target: this.data.target.serialize()
    };
  }
}

/**
 * an Egg hatched: card is the minion that came out of it, summoned where the Egg was
 */
export class MinionHatchedEvent extends TypedSerializableEvent<
  { egg: MinionCard; card: MinionCard },
  { egg: SerializedMinionCard; card: SerializedMinionCard }
> {
  serialize() {
    return {
      egg: this.data.egg.serialize(),
      card: this.data.card.serialize()
    };
  }
}

export type MinionCardEventMap = {
  [MINION_EVENTS.MINION_BEFORE_USE_ABILITY]: MinionUsedAbilityEvent;
  [MINION_EVENTS.MINION_AFTER_USE_ABILITY]: MinionUsedAbilityEvent;
  [MINION_EVENTS.MINION_SUMMONED]: MinionSummonedEvent;
  [MINION_EVENTS.MINION_BEFORE_HEAL]: MinionCardHealEvent;
  [MINION_EVENTS.MINION_AFTER_HEAL]: MinionCardHealEvent;
  [MINION_EVENTS.MINION_BACKSTAB]: MinionBackstabEvent;
  [MINION_EVENTS.MINION_HATCHED]: MinionHatchedEvent;
};
