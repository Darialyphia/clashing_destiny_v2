import type { SerializedMinionCard, MinionCard } from '../../card/entities/minion.entity';
import type { Modifier, SerializedModifier } from '../../modifier/modifier.entity';
import type { Game } from '../game';

/**
 * what the board shows of a minion, and can change several times within a single snapshot
 */
export type MinionDisplayState = Pick<
  SerializedMinionCard,
  | 'atk'
  | 'commandment'
  | 'maxHp'
  | 'remainingHp'
  | 'isExhausted'
  | 'modifiers'
  | 'keywords'
>;

/**
 * What changed on the board since the previous event.
 * A snapshot only holds the state once every one of its events has happened: this lets clients show each
 * change as its event plays, including those undone before the snapshot (ex: "until the end of combat").
 */
export type BoardChanges = {
  minions: Record<string, Partial<MinionDisplayState>>;
  // the modifiers gained or updated: the snapshot does not have those that are already gone by then
  modifiers: SerializedModifier[];
};

const isSameValue = (a: unknown, b: unknown) =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((value, index) => value === b[index])
    : a === b;

/**
 * Finds what changed on the board from one event to the next.
 * Both players receive the same events, so this must only read public information: minions on the board are.
 */
export class BoardChangeTracker {
  private minions = new Map<string, MinionDisplayState>();

  // stacks by modifier id
  private modifiers = new Map<string, number>();

  constructor(private game: Game) {}

  // a modifier being applied or removed has no effect yet, or anymore
  private getActiveModifiers(minion: MinionCard): Modifier<any>[] {
    return minion.modifiers.list.filter(mod => mod.isApplied && mod.isEnabled);
  }

  private getDisplayState(
    minion: MinionCard,
    modifiers: Modifier<any>[]
  ): MinionDisplayState {
    return {
      atk: minion.atk,
      commandment: minion.commandment,
      maxHp: minion.maxHp,
      remainingHp: minion.remainingHp,
      isExhausted: minion.isExhausted,
      modifiers: modifiers.map(modifier => modifier.id),
      keywords: minion.keywords.map(keyword => keyword.id)
    };
  }

  /**
   * @param summoned a minion to include whole, whether or not it changed since the previous event
   */
  next(summoned?: MinionCard): BoardChanges | null {
    const minions = new Map<string, MinionDisplayState>();
    const modifiers = new Map<string, number>();
    const changes: BoardChanges = { minions: {}, modifiers: [] };

    for (const player of this.game.playerSystem.players) {
      for (const minion of player.minions) {
        const active = this.getActiveModifiers(minion);
        const isSummoned = summoned?.equals(minion) ?? false;

        for (const modifier of active) {
          modifiers.set(modifier.id, modifier.stacks);
          if (isSummoned || this.modifiers.get(modifier.id) !== modifier.stacks) {
            changes.modifiers.push(modifier.serialize());
          }
        }

        const state = this.getDisplayState(minion, active);
        minions.set(minion.id, state);
        const previous = isSummoned ? undefined : this.minions.get(minion.id);
        const changed = Object.entries(state).filter(
          ([key, value]) =>
            !previous || !isSameValue(value, previous[key as keyof MinionDisplayState])
        );
        if (changed.length) changes.minions[minion.id] = Object.fromEntries(changed);
      }
    }

    this.minions = minions;
    this.modifiers = modifiers;

    return Object.keys(changes.minions).length || changes.modifiers.length
      ? changes
      : null;
  }
}
