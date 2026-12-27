import { type Override } from '@game/shared';
import type {
  SerializedOmniscientState,
  SerializedPlayerState,
  PatchBasedSnapshotDiff
} from '../../game/systems/game-snapshot.system';
import type {
  EntityDictionary,
  SerializedEntity
} from '../../game/systems/game-serializer';
import { CardViewModel } from '../view-models/card.model';
import { ModifierViewModel } from '../view-models/modifier.model';
import { PlayerViewModel } from '../view-models/player.model';
import { match } from 'ts-pattern';
import type { GameClient, GameStateEntities } from '../client';
import {
  GAME_EVENTS,
  type SerializedEvent,
  type SerializedStarEvent
} from '../../game/game.events';
import { AbilityViewModel } from '../view-models/ability.model';
import { BoardSpaceViewModel } from '../view-models/board-space.model';
import { CARD_LOCATIONS, type CardLocation } from '../../card/card.enums';
import { hashEntities } from '../../utils/state-hash';
import type { BoardChanges } from '../../game/systems/board-changes';

const HIDDEN_LOCATIONS: Array<CardLocation | null | undefined> = [
  CARD_LOCATIONS.HAND,
  CARD_LOCATIONS.MAIN_DECK,
  CARD_LOCATIONS.RESERVE
];

export type GameClientState = Override<
  SerializedOmniscientState | SerializedPlayerState,
  {
    entities: GameStateEntities;
  }
>;

export class ClientStateController {
  state!: GameClientState;
  private previousEntities?: GameClientState['entities'];

  constructor(private client: GameClient) {}

  initialize(initialState: SerializedPlayerState | SerializedOmniscientState) {
    this.previousEntities = undefined;
    this.state = {
      ...initialState,
      entities: {}
    };
    this.state.entities = this.buildentities(initialState.entities);
  }

  private buildViewModel(entity: SerializedEntity) {
    const dict: GameClientState['entities'] = this.state?.entities ?? {};

    return match(entity)
      .with(
        { entityType: 'player' },
        entity => new PlayerViewModel(entity, dict, this.client)
      )
      .with(
        { entityType: 'card' },
        entity => new CardViewModel(entity, dict, this.client)
      )
      .with(
        { entityType: 'modifier' },
        entity => new ModifierViewModel(entity, dict, this.client)
      )
      .with(
        { entityType: 'ability' },
        entity => new AbilityViewModel(entity, dict, this.client)
      )
      .with(
        { entityType: 'board-space' },
        entity => new BoardSpaceViewModel(entity, dict, this.client)
      )
      .exhaustive();
  }

  private buildentities = (entities: EntityDictionary): GameClientState['entities'] => {
    const dict: GameClientState['entities'] = this.state?.entities ?? {};
    for (const [id, entity] of Object.entries(entities)) {
      dict[id] = this.buildViewModel(entity);
    }
    return dict;
  };

  // prepopulate the state with new entities because they could be used by the fx events
  preupdate(newState: PatchBasedSnapshotDiff) {
    if (!this.state) return;

    // Snapshot the current entities before any event-driven mutations so that
    // update() can apply entityPatches against this clean baseline instead of
    // the potentially-mutated state produced by event handlers.
    this.previousEntities = Object.fromEntries(
      Object.entries(this.state.entities).map(([id, vm]) => [id, vm.clone()])
    );

    Object.entries(newState.addedEntities).forEach(([id, entity]) => {
      this.state.entities[id] = this.buildViewModel(entity as SerializedEntity);
    });
  }

  update(newState: PatchBasedSnapshotDiff): void {
    const { entityPatches, config, addedEntities, removedEntities, ...rest } = newState;

    // Go back to the pre-event snapshot so that event-handler mutations
    // (e.g. onMinionSummoned) don't corrupt the patch baseline.
    // This includes entities without patches: a board space whose minion was summoned
    // and left within the same snapshot has not changed for the server, so it sends no patch.
    if (this.previousEntities) {
      for (const id of Object.keys(this.state.entities)) {
        if (!(id in this.previousEntities)) delete this.state.entities[id];
      }
      Object.assign(this.state.entities, this.previousEntities);
    }

    for (const [id, patches] of Object.entries(entityPatches)) {
      this.state.entities[id]?.updateWithPatches(patches);
    }

    // Ensure newly added entities are at their definitive final state.
    for (const [id, entity] of Object.entries(addedEntities)) {
      this.state.entities[id] = this.buildViewModel(entity as SerializedEntity);
    }

    // Clone all entities to trigger reactivity in case of reference equality.
    // e.g. a unit's modifier is updated, but the unit isn't, since it only stores the modifier Id —
    // a computed property depending on the unit wouldn't update.
    for (const [id, entity] of Object.entries(this.state.entities)) {
      this.state.entities[id] = entity.clone();
    }

    removedEntities.forEach(id => {
      delete this.state.entities[id];
    });

    this.state = {
      ...this.state,
      ...rest,
      config: { ...this.state.config, ...config }
    };

    this.previousEntities = undefined;
  }

  /**
   * Update with patch-based diff for more granular updates
   */
  updateWithPatches(newState: PatchBasedSnapshotDiff): void {
    const { entityPatches, addedEntities, removedEntities, config, ...rest } = newState;

    // Apply patches to existing entities
    for (const [id, patches] of Object.entries(entityPatches)) {
      if (this.state.entities[id]) {
        this.state.entities[id] = this.state.entities[id]
          .updateWithPatches(patches)
          .clone();
      } else {
        console.warn(`Entity ${id} not found for patching`);
      }
    }

    for (const [id, entity] of Object.entries(addedEntities)) {
      this.state.entities[id] = this.buildViewModel(entity);
    }

    removedEntities.forEach(id => {
      delete this.state.entities[id];
    });

    this.state = {
      ...this.state,
      ...rest,
      config: { ...this.state.config, ...config }
    };
  }

  async onEvent(event: SerializedStarEvent) {
    await this.updateFromEvent(event);
    // last: a summoned minion is placed with its stats at the end of the snapshot
    if (event.changes) this.applyBoardChanges(event.changes);
  }

  // like every change made while events play, it is dropped for the snapshot's state once they are over
  private applyBoardChanges({ minions, modifiers }: BoardChanges) {
    for (const modifier of modifiers) {
      this.state.entities[modifier.id] = this.buildViewModel(modifier);
    }
    for (const [id, changes] of Object.entries(minions)) {
      const card = this.getCard(id);
      if (!card) continue;
      this.state.entities[id] = card.update(changes).clone();
    }
    this.state = { ...this.state };
  }

  private async updateFromEvent(event: SerializedStarEvent) {
    if (event.eventName === GAME_EVENTS.MINION_SUMMONED) {
      return this.onMinionSummoned(event);
    }

    if (event.eventName === GAME_EVENTS.ARTIFACT_EQUIPED) {
      return this.onArtifactEquiped(event);
    }

    if (event.eventName === GAME_EVENTS.AFTER_CHANGE_PHASE) {
      return this.onAfterChangePhase(event);
    }

    if (event.eventName === GAME_EVENTS.INTERACTION_AFTER_CHANGE_STATE) {
      return this.onInteractionAfterChangeState(event);
    }

    if (event.eventName === GAME_EVENTS.CARD_AFTER_CHANGE_LOCATION) {
      return this.onCardAfterChangeLocation(event);
    }

    if (event.eventName === GAME_EVENTS.CARD_AFTER_REVEAL) {
      return this.onCardAfterReveal(event);
    }

    if (event.eventName === GAME_EVENTS.CARD_AFTER_HIDE) {
      return this.onCardAfterHide(event);
    }
  }

  private async onInteractionAfterChangeState(event: {
    event: SerializedEvent<'INTERACTION_AFTER_CHANGE_STATE'>;
  }) {
    this.state.interaction = event.event.to;
    this.state = { ...this.state };
  }

  private async onMinionSummoned(event: { event: SerializedEvent<'MINION_SUMMONED'> }) {
    this.placeOnBoard(event.event.card, event.event.position.id);
  }

  // like minions, artifacts need to be on the board before CARD_AFTER_PLAY so their play FX can run
  private async onArtifactEquiped(event: { event: SerializedEvent<'ARTIFACT_EQUIPED'> }) {
    this.placeOnBoard(event.event.card as any, event.event.position.id);
  }

  private placeOnBoard(serializedCard: SerializedEntity, boardSpaceId: string) {
    const card = this.buildViewModel(serializedCard) as CardViewModel;
    this.state.entities[card.id] = card;

    const boardSpace = Object.values(this.state.entities).find(
      e => e.id === boardSpaceId
    )! as BoardSpaceViewModel;

    this.state.entities[boardSpace.id] = boardSpace
      .update({
        card: card.id
      })
      .clone();
  }

  private async onAfterChangePhase(event: {
    event: SerializedEvent<'AFTER_CHANGE_PHASE'>;
  }) {
    this.state.phase = event.event.to;
    this.state = { ...this.state };
  }

  serializeEntities(): EntityDictionary {
    return Object.fromEntries(
      Object.entries(this.state.entities).map(([id, vm]) => [id, vm.serialize()])
    );
  }

  get hash() {
    return hashEntities(this.serializeEntities());
  }

  getCard(id: string): CardViewModel | null {
    const entity = this.state.entities[id];
    if (entity && entity instanceof CardViewModel) {
      return entity as CardViewModel;
    }
    return null;
  }

  // cards going from the main deck or the reserve to the hand are animated before the snapshot is done processing,
  // so they need to already be in the hand for the animation to know where they land
  private async onCardAfterChangeLocation(event: {
    event: SerializedEvent<'CARD_AFTER_CHANGE_LOCATION'>;
  }) {
    const { card: cardId, player: playerId, from, to } = event.event;

    if (to === CARD_LOCATIONS.HAND && from === CARD_LOCATIONS.MAIN_DECK) {
      const player = this.state.entities[playerId] as PlayerViewModel;
      this.state.entities[playerId] = player.updateMainDeckSize(-1).clone();
      this.addToHand(playerId, cardId);
    }

    if (to === CARD_LOCATIONS.HAND && from === CARD_LOCATIONS.RESERVE) {
      const player = this.state.entities[playerId] as PlayerViewModel;
      this.state.entities[playerId] = player
        .update({ reserveSize: Math.max(0, player.reserveSize - 1) })
        .clone();
      this.addToHand(playerId, cardId);
    }

    // a mulligan puts cards back in the deck right before drawing new ones
    if (from === CARD_LOCATIONS.HAND && to === CARD_LOCATIONS.MAIN_DECK) {
      const player = this.state.entities[playerId] as PlayerViewModel;
      this.state.entities[playerId] = player
        .removeFromHand(cardId)
        .updateMainDeckSize(1)
        .clone();
      this.state = { ...this.state };
    }
  }

  private addToHand(playerId: string, cardId: string) {
    const player = this.state.entities[playerId] as PlayerViewModel;
    // the opponent's drawn cards are not sent to the client
    const isRevealed = this.getCard(cardId)?.isRevealed ?? false;
    this.state.entities[playerId] = player.addToHand(cardId, isRevealed).clone();
    this.state = { ...this.state };
  }

  // reveal the card as soon as the event plays, not when the snapshot ends:
  // a secret must be face up while its trigger FX and effect play out
  private async onCardAfterReveal(event: {
    event: SerializedEvent<'CARD_AFTER_REVEAL'>;
  }) {
    const card = this.getCard(event.event.card.id);
    if (!card) return;

    this.state.entities[card.id] = card.update({ isRevealed: true }).clone();
    const owner = card.player;
    this.state.entities[owner.id] = owner
      .updateCardInHand(card.id, { isRevealed: true })
      .clone();
    this.state = { ...this.state };
  }

  // a card going back to the hand is still shown where it was until the snapshot ends:
  // hiding it right away would flip it face down on the board
  private async onCardAfterHide(event: { event: SerializedEvent<'CARD_AFTER_HIDE'> }) {
    const card = this.getCard(event.event.card);
    if (!card || !HIDDEN_LOCATIONS.includes(card.location)) return;

    this.state.entities[card.id] = card.update({ isRevealed: false }).clone();
    const owner = card.player;
    this.state.entities[owner.id] = owner
      .updateCardInHand(card.id, { isRevealed: false })
      .clone();
    this.state = { ...this.state };
  }
}
