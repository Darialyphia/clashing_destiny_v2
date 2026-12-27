import type { SerializedModifier } from '../../modifier/modifier.entity';
import type { GameClient, GameStateEntities } from '../client';
import type { CardViewModel } from './card.model';
import { PatchApplier } from '../patch-applier';
import type { PatchOperation } from '../../game/systems/patch-types';

export class ModifierViewModel {
  private static patchApplier = new PatchApplier();
  private getEntities: () => GameStateEntities;

  private getClient: () => GameClient;

  constructor(
    private data: SerializedModifier,
    entityDictionary: GameStateEntities,
    client: GameClient
  ) {
    this.getEntities = () => entityDictionary;
    this.getClient = () => client;
  }

  equals(unit: ModifierViewModel | SerializedModifier) {
    return this.id === unit.id;
  }

  update(data: Partial<SerializedModifier>) {
    this.data = Object.assign({}, this.data, data);
    return this;
  }

  /**
   * Update using patch operations for granular changes
   */
  updateWithPatches(patches: PatchOperation[]) {
    this.data = ModifierViewModel.patchApplier.applyPatches(this.data, patches);
    return this;
  }

  // the serialized entity this view model wraps, used to check for drift from the server state
  serialize(): SerializedModifier {
    return this.data;
  }

  clone() {
    return new ModifierViewModel(this.data, this.getEntities(), this.getClient());
  }

  get id() {
    return this.data.id;
  }

  get modifierType() {
    return this.data.modifierType;
  }

  get groupKey() {
    return this.data.groupKey ?? this.data.modifierType;
  }

  get name() {
    return this.data.name;
  }

  get description() {
    return this.data.description;
  }

  get icon() {
    return this.data.icon;
  }

  get stacks() {
    return this.data.stacks;
  }

  get source() {
    return this.getEntities()[this.data.source] as CardViewModel;
  }

  get targetAsCard() {
    return this.getEntities()[this.data.target] as CardViewModel;
  }

  get isEnabled() {
    return this.data.isEnabled;
  }

  get isActive() {
    return this.data.isActive ?? true;
  }
}
