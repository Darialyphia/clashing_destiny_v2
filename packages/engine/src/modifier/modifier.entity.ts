import { isFunction, type Serializable, type Values } from '@game/shared';
import type { ModifierMixin } from './modifier-mixin';
import { Entity } from '../entity';
import type { Game } from '../game/game';
import { TypedSerializableEvent } from '../utils/typed-emitter';
import type { ModifierManager } from './modifier-manager.component';
import type { AnyCard } from '../card/entities/card.entity';
import { Interceptable } from '../utils/interceptable';

export type ModifierOptions<T extends ModifierTarget> = {
  name?: string | (() => string);
  description?: string | (() => string);
  icon?: string | (() => string);
  isUnique?: boolean;
  mixins: ModifierMixin<T>[];
  groupKey?: string;
  stacks?: number;
};

export class ModifierLifecycleEvent extends TypedSerializableEvent<
  Modifier<any>,
  SerializedModifier
> {
  serialize() {
    return this.data.serialize();
  }
}

export const MODIFIER_EVENTS = {
  MODIFIER_BEFORE_APPLIED: 'modifier.before_applied',
  MODIFIER_AFTER_APPLIED: 'modifier.after_applied',
  MODIFIER_BEFORE_REMOVED: 'modifier.before_removed',
  MODIFIER_AFTER_REMOVED: 'modifier.after_removed',
  MODIFIER_BEFORE_REAPPLIED: 'before_reapplied',
  MODIFIER_AFTER_REAPPLIED: 'after_reapplied'
} as const;

export type ModifierEventMap = {
  [MODIFIER_EVENTS.MODIFIER_BEFORE_APPLIED]: ModifierLifecycleEvent;
  [MODIFIER_EVENTS.MODIFIER_AFTER_APPLIED]: ModifierLifecycleEvent;
  [MODIFIER_EVENTS.MODIFIER_BEFORE_REMOVED]: ModifierLifecycleEvent;
  [MODIFIER_EVENTS.MODIFIER_AFTER_REMOVED]: ModifierLifecycleEvent;
  [MODIFIER_EVENTS.MODIFIER_BEFORE_REAPPLIED]: ModifierLifecycleEvent;
  [MODIFIER_EVENTS.MODIFIER_AFTER_REAPPLIED]: ModifierLifecycleEvent;
};

export type ModifierEvent = Values<typeof MODIFIER_EVENTS>;

export type ModifierTarget = {
  id: string;
  modifiers: ModifierManager<any>;
};

export type SerializedModifier = {
  id: string;
  modifierType: string;
  entityType: 'modifier';
  name?: string;
  description?: string;
  icon?: string;
  target: string;
  source: string;
  stacks: number;
  isEnabled: boolean;
  groupKey: string; // Optional key to group similar modifiers in the UI
  isActive?: boolean; // for the ones that only have an effect under a condition: whether it is met
};

export type ModifierInterceptors = {
  isEnabled: Interceptable<boolean>;
};

export class Modifier<T extends ModifierTarget>
  extends Entity<ModifierInterceptors>
  implements Serializable<SerializedModifier>
{
  private mixins: ModifierMixin<T>[];

  protected game: Game;

  readonly initialSource: AnyCard;

  // A unique modifier of the same type could be applied from different sources (for example auras)
  // We need to keep track of those so can remove the modifier only when it has no source left,
  // and of the stacks each of them gave so a source that leaves only takes back its own
  private _stacksPerSource = new Map<AnyCard, number>();

  // the unique modifier that received the stacks of this one instead of this one being applied
  private _mergedInto: Modifier<T> | null = null;

  protected _target!: T;

  readonly infos: {
    name?: string | (() => string);
    description?: string | (() => string);
    icon?: string | (() => string);
    groupKey?: string;
  };

  readonly modifierType: string;

  protected _stacks = 1;

  private readonly _initialStacks: number;

  private _isUnique: boolean;

  private _isApplied = false;

  private _isBeingApplied = false;

  private _isEnding = false;

  private _prevEnabled = true;

  constructor(
    modifierType: string,
    game: Game,
    source: AnyCard,
    options: ModifierOptions<T>
  ) {
    super(game.modifierIdFactory(modifierType), {
      isEnabled: new Interceptable()
    });
    this.game = game;
    this.modifierType = modifierType;
    this.initialSource = source;
    this.mixins = options.mixins;
    this.infos = {
      description: options.description,
      name: options.name,
      icon: options.icon,
      groupKey: options.groupKey
    };
    this._isUnique = options.isUnique ?? false;
    if (options.stacks) {
      this._stacks = options.stacks;
    }
    this._initialStacks = this._stacks;
    this._stacksPerSource.set(source, this._stacks);
    this.checkEnabled = this.checkEnabled.bind(this);
  }

  async onInterceptorAdded(key: string) {
    if (key !== 'isEnabled') return;

    if (this.interceptors.isEnabled.listeners.length === 1) {
      this.game.on('*', this.checkEnabled);
    }
  }

  async onInterceptorRemoved(key: string) {
    if (key !== 'isEnabled') return;
    if (this.interceptors.isEnabled.listeners.length === 0) {
      this.game.off('*', this.checkEnabled);
    }
  }

  get isUnique() {
    return this._isUnique;
  }

  get isApplied() {
    return this._isApplied;
  }

  // it is being removed, which takes several events: it can't receive stacks anymore
  get isEnding() {
    return this._isEnding;
  }

  get isEnabled() {
    return this.interceptors.isEnabled.getValue(true, {});
  }

  get stacks() {
    return this._stacks;
  }

  get sources(): ReadonlySet<AnyCard> {
    return new Set(this._stacksPerSource.keys());
  }

  checkEnabled() {
    if (!this._isApplied) return;
    const isEnabled = this.isEnabled;
    if (isEnabled !== this._prevEnabled) {
      if (isEnabled) {
        this.mixins.forEach(mixin => mixin.onApplied(this._target, this));
      } else {
        this.mixins.forEach(mixin => mixin.onRemoved(this._target, this));
      }
    }
    this._prevEnabled = isEnabled;
  }

  addMixin(mixin: ModifierMixin<T>) {
    this.mixins.push(mixin);
    if (this._isApplied) {
      mixin.onApplied(this._target, this);
    }
  }

  removeMixin(mixin: ModifierMixin<T>) {
    const index = this.mixins.indexOf(mixin);
    if (index !== -1) {
      this.mixins.splice(index, 1);
      if (this._isApplied) {
        mixin.onRemoved(this._target, this);
      }
    }
  }

  get target() {
    return this._target;
  }

  async applyTo(target: T) {
    this._isBeingApplied = true;
    this._isEnding = false;
    this._mergedInto = null;
    // set before the event, which needs it to be serialized
    this._target = target;
    await this.game.emit(
      MODIFIER_EVENTS.MODIFIER_BEFORE_APPLIED,
      new ModifierLifecycleEvent(this)
    );
    // an aura can end during the event above, which cancels this
    if (!this._isBeingApplied) return;
    this._isBeingApplied = false;
    if (this.isEnabled) {
      this.mixins.forEach(mixin => {
        mixin.onApplied(target, this);
      });
    }
    this._isApplied = true;
    await this.game.emit(
      MODIFIER_EVENTS.MODIFIER_AFTER_APPLIED,
      new ModifierLifecycleEvent(this)
    );
  }

  // the stacks once another instance of this unique modifier is merged into this one: they add up by default
  protected getMergedStacks(added: number) {
    return this._stacks + added;
  }

  // gives the stacks of another instance of this unique modifier to this one
  async merge(modifier: Modifier<T>) {
    const previousStacks = this._stacks;
    const total = this.getMergedStacks(modifier.stacks);
    const stacks = total - previousStacks;
    const source = modifier.initialSource;
    // done before the events: the source can leave during them, and takes back its stacks
    if (modifier !== this) modifier._mergedInto = this;
    this._stacksPerSource.set(source, (this._stacksPerSource.get(source) ?? 0) + stacks);
    this._stacks = total;

    await this.game.emit(
      MODIFIER_EVENTS.MODIFIER_BEFORE_REAPPLIED,
      new ModifierLifecycleEvent(this)
    );
    if (this._isEnding) return;
    if (this.isEnabled) {
      for (const mixin of this.mixins) {
        await mixin.onReapplied(this._target, this, stacks, previousStacks);
      }
    }

    await this.game.emit(
      MODIFIER_EVENTS.MODIFIER_AFTER_REAPPLIED,
      new ModifierLifecycleEvent(this)
    );
  }

  async remove() {
    this._isEnding = true;
    await this.game.emit(
      MODIFIER_EVENTS.MODIFIER_BEFORE_REMOVED,
      new ModifierLifecycleEvent(this)
    );
    this._isApplied = false;
    // an aura takes back what it gave asynchronously: the modifier is only removed once that is done
    const cleanups = this.mixins
      .map((mixin): unknown => mixin.onRemoved(this._target, this))
      .filter(cleanup => cleanup instanceof Promise);
    if (cleanups.length) await Promise.all(cleanups);
    await this.game.emit(
      MODIFIER_EVENTS.MODIFIER_AFTER_REMOVED,
      new ModifierLifecycleEvent(this)
    );
  }

  async removeSource(source: AnyCard) {
    if (this._mergedInto) {
      const modifier = this._mergedInto;
      this._mergedInto = null;
      return modifier.takeBackStacks(source, this._stacks);
    }
    return this.takeBackStacks(source, this._initialStacks);
  }

  private async takeBackStacks(source: AnyCard, stacks: number) {
    if (this._isEnding) return;

    const remaining = (this._stacksPerSource.get(source) ?? 0) - stacks;
    if (remaining > 0) {
      this._stacksPerSource.set(source, remaining);
    } else {
      this._stacksPerSource.delete(source);
    }
    if (this._stacksPerSource.size > 0) return this.removeStacks(stacks);

    if (this._isBeingApplied) {
      this._isBeingApplied = false;
      this._isEnding = true;
      return;
    }
    // never applied
    if (!this._target) return;
    return this.target.modifiers.remove(this);
  }

  addStacks(count: number) {
    this._stacks += count;
  }

  async removeStacks(count: number) {
    this._stacks = Math.max(0, this._stacks - count);
    if (this._stacks <= 0) {
      this.game.logger.log(`Modifier ${this.id} has no stacks left, removing`);
      await this.remove();
    }
  }

  async setStacks(count: number) {
    this._stacks = count;
    if (this._stacks <= 0) {
      await this.remove();
    }
  }

  serialize(): SerializedModifier {
    return {
      id: this.id,
      modifierType: this.modifierType,
      entityType: 'modifier' as const,
      name: isFunction(this.infos.name) ? this.infos.name() : this.infos.name,
      description: isFunction(this.infos.description)
        ? this.infos.description()
        : this.infos.description,
      icon: isFunction(this.infos.icon) ? this.infos.icon() : this.infos.icon,
      target: this._target.id,
      // the initial source can be gone while others still give the modifier
      source: ([...this._stacksPerSource.keys()][0] ?? this.initialSource).id,
      stacks: this._stacks,
      isEnabled: this.isEnabled,
      groupKey: this.infos.groupKey ?? this.modifierType
    };
  }
}

export const modifierIdFactory = () => {
  let nextId = 0;
  return (id: string) => `modifier_${id}_${nextId++}`;
};
