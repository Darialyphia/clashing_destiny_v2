import type { EmptyObject, Prettify, Values } from '@game/shared';
import type { Input } from '../input/input';
import { InputError } from '../input/input-errors';
import type { SerializedInput } from '../input/input-system';
import { StarEvent, TypedSerializableEvent } from '../utils/typed-emitter';
import type { SerializedGame } from './game';
import type { BoardChanges } from './systems/board-changes';
import {
  GAME_PHASE_EVENTS,
  INTERACTION_EVENTS,
  TURN_EVENTS,
  type GameOverReason,
  type InteractionState
} from './game.enums';
import type { GamePhaseEventMap } from './systems/game-phase.system';
import {
  MODIFIER_EVENTS,
  type Modifier,
  type ModifierEventMap,
  type SerializedModifier
} from '../modifier/modifier.entity';
import { CARD_EVENTS } from '../card/card.enums';
import type { CardEventMap } from '../card/card.events';
import { COMBAT_EVENTS, type CombatEventMap } from './systems/combat.system';
import { PLAYER_EVENTS } from '../player/player.enums';
import type { PlayerEventMap } from '../player/player.events';
import { ABILITY_EVENTS, type AbilityEventMap } from '../card/events/ability.events';
import type { TurnEventMap } from './systems/turn.system';
import type { Player } from '../player/player.entity';
import { MINION_EVENTS, type MinionCardEventMap } from '../card/events/minion.events';
import type { InteractionEventMap } from './systems/game-interaction.system';
import {
  ARTIFACT_EVENTS,
  type ArtifactCardEventMap
} from '../card/events/artifact.events';
import { EFFECT_CHAIN_EVENTS, type EffectChainEventMap } from './effect-chain';
import { END_PHASE_EVENTS, type EndPhaseEventMap } from './phases/end.phase';
import { DRAW_PHASE_EVENTS, type DrawPhaseEventMap } from './phases/draw.phase';
import { BATTLEFIELD_EVENTS, type BattlefieldEventMap } from '../board/battlefield';
import { VFX_EVENTS, type VFXEventMap } from './systems/vfx.system';

export class GameInputEvent extends TypedSerializableEvent<
  { input: Input<any> },
  SerializedInput
> {
  serialize() {
    return this.data.input.serialize() as SerializedInput;
  }
}

export class GameInputRequiredEvent extends TypedSerializableEvent<
  EmptyObject,
  EmptyObject
> {
  serialize() {
    return {};
  }
}

export class GameInputQueueFlushedEvent extends TypedSerializableEvent<
  EmptyObject,
  EmptyObject
> {
  serialize() {
    return {};
  }
}

export class GameOverEvent extends TypedSerializableEvent<
  { winners: Player[]; reason: GameOverReason },
  { winners: string[]; reason: GameOverReason }
> {
  serialize() {
    return {
      winners: this.data.winners.map(p => p.id),
      reason: this.data.reason
    };
  }
}

export class GameErrorEvent extends TypedSerializableEvent<
  { error: Error; debugDump: SerializedGame },
  { error: string; isFatal: boolean; debugDump: SerializedGame }
> {
  serialize() {
    return {
      error: this.data.error.message,
      isFatal: !(this.data.error instanceof InputError),
      debugDump: this.data.debugDump
    };
  }
}

export class GameReadyEvent extends TypedSerializableEvent<EmptyObject, EmptyObject> {
  serialize() {
    return {};
  }
}

export class GameNewSnapshotEvent extends TypedSerializableEvent<
  { id: number },
  { id: number }
> {
  serialize() {
    return {
      id: this.data.id
    };
  }
}

export class GameModifierEvent extends TypedSerializableEvent<
  {
    modifier: Modifier<any>;
    eventName: string;
    event: { serialize: () => any };
  },
  { modifier: SerializedModifier; eventName: string; event: any }
> {
  serialize() {
    return {
      modifier: this.data.modifier.serialize(),
      eventName: this.data.eventName,
      event: this.data.event.serialize()
    };
  }
}

export class GameCancelInteractionEvent extends TypedSerializableEvent<
  { interaction: InteractionState },
  { interaction: InteractionState }
> {
  serialize() {
    return {
      interaction: this.data.interaction
    };
  }
}

export type SerializedStarEvent = Values<{
  [Name in Exclude<GameEventName, '*'>]: {
    eventName: Name;
    event: ReturnType<GameEventMap[Name]['serialize']>;
    // what changed on the board since the previous event, for clients to show it as the event plays
    changes?: BoardChanges;
  };
}>;

type GameEventsBase = {
  'game.input-start': GameInputEvent;
  'game.input-end': GameInputEvent;
  'game.input-queue-flushed': GameInputQueueFlushedEvent;
  'game.input-required': GameInputRequiredEvent;
  'game.error': GameErrorEvent;
  'game.over': GameOverEvent;
  'game.ready': GameReadyEvent;
  'game.modifier-event': GameModifierEvent;
  'game.new-snapshot': GameNewSnapshotEvent;
  'game.cancel-interaction': GameCancelInteractionEvent;
};

export type GameEventMap = Prettify<
  GameEventsBase &
    GamePhaseEventMap &
    ModifierEventMap &
    EffectChainEventMap &
    CardEventMap &
    CombatEventMap &
    MinionCardEventMap &
    PlayerEventMap &
    AbilityEventMap &
    TurnEventMap &
    InteractionEventMap &
    ArtifactCardEventMap &
    EndPhaseEventMap &
    DrawPhaseEventMap &
    BattlefieldEventMap &
    VFXEventMap
>;

export type GameEvent = Values<{
  [Name in GameEventName]: GameEventMap[Name];
}>;

export type GameEventName = keyof GameEventMap;

export type GameStarEvent = StarEvent<GameEventMap>;
export const GAME_EVENTS = {
  ERROR: 'game.error',
  READY: 'game.ready',
  FLUSHED: 'game.input-queue-flushed',
  INPUT_START: 'game.input-start',
  INPUT_END: 'game.input-end',
  NEW_SNAPSHOT: 'game.new-snapshot',
  GAME_OVER: 'game.over',
  MODIFIER_EVENT: 'game.modifier-event',
  CANCEL_INTERACTION: 'game.cancel-interaction',
  ...GAME_PHASE_EVENTS,
  ...EFFECT_CHAIN_EVENTS,
  ...MODIFIER_EVENTS,
  ...CARD_EVENTS,
  ...COMBAT_EVENTS,
  ...MINION_EVENTS,
  ...PLAYER_EVENTS,
  ...ABILITY_EVENTS,
  ...TURN_EVENTS,
  ...INTERACTION_EVENTS,
  ...ARTIFACT_EVENTS,
  ...END_PHASE_EVENTS,
  ...DRAW_PHASE_EVENTS,
  ...BATTLEFIELD_EVENTS,
  ...VFX_EVENTS
} as const satisfies Record<string, GameEventName>;

export type SerializedEvent<T extends keyof typeof GAME_EVENTS> = ReturnType<
  GameEventMap[(typeof GAME_EVENTS)[T]]['serialize']
>;
