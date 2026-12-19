import type { Modifier, ModifierTarget } from '../modifier.entity';
import { ModifierMixin } from '../modifier-mixin';
import type { Game } from '../../game/game';
import type { AnyCard } from '../../card/entities/card.entity';
import type { Player } from '../../player/player.entity';

export type AuraOptions<TCandidate extends ModifierTarget> = {
  isElligible(candidate: TCandidate): boolean;
  getModifiers: (candidate: TCandidate) => Modifier<TCandidate>[];
  getCandidates: () => TCandidate[];
  onGainAura?: (candidate: TCandidate) => void;
  onLoseAura?: (candidate: TCandidate) => void;
};

class AuraModifierMixin<
  T extends ModifierTarget,
  TCandidate extends ModifierTarget
> extends ModifierMixin<T> {
  protected modifier!: Modifier<T>;

  private modifiersPerCandidateId = new Map<string, Modifier<TCandidate>[]>();
  // we need to track this variable because of how the event emitter works
  // basically if we have an event that says "after unit moves, remove this aura modifier"
  // It will not clean up aura's "after unit move" event before all the current listeners have been ran
  // which would lead to removing the aura, THEN check and apply the aura anyways
  private isApplied = true;

  constructor(
    game: Game,
    private source: AnyCard,
    private options: AuraOptions<TCandidate>
  ) {
    super(game);
    this.checkAura = this.checkAura.bind(this);
    this.cleanup = this.cleanup.bind(this);
  }

  private async checkAura() {
    for (const candidate of this.options.getCandidates()) {
      // checked every time: giving the aura to a candidate can end it
      if (!this.isApplied) return;

      const shouldGetAura = this.options.isElligible(candidate);

      const hasAura = this.modifiersPerCandidateId.has(candidate.id);

      if (!shouldGetAura && hasAura) {
        const modifierstoRemove = this.modifiersPerCandidateId.get(candidate.id)!;
        this.modifiersPerCandidateId.delete(candidate.id);
        for (const mod of modifierstoRemove) {
          await mod.removeSource(this.source);
        }
        this.options.onLoseAura?.(candidate);
        continue;
      }

      if (shouldGetAura && !hasAura) {
        const modifiers = this.options.getModifiers(candidate);
        this.modifiersPerCandidateId.set(candidate.id, modifiers);
        for (const mod of modifiers) {
          // the candidate lost the aura while it was receiving the previous modifier
          if (this.modifiersPerCandidateId.get(candidate.id) !== modifiers) break;
          await candidate.modifiers.add(mod);
        }
        this.options.onGainAura?.(candidate);
        continue;
      }
    }
  }

  private async cleanup() {
    this.game.off('*', this.checkAura);
    // emptied first: the aura can be gained again during the removals, and what it then gives has to stay
    const modifiersToRemove = [...this.modifiersPerCandidateId.values()].flat();
    this.modifiersPerCandidateId.clear();
    for (const mod of modifiersToRemove) {
      await mod.removeSource(this.source);
    }
  }

  onApplied(card: T, modifier: Modifier<T>): void {
    this.modifier = modifier;
    this.isApplied = true;

    this.game.on('*', this.checkAura);
  }

  async onRemoved() {
    this.isApplied = false;
    await this.cleanup();
  }

  async onReapplied() {}
}

export class CardAuraModifierMixin<T extends AnyCard> extends AuraModifierMixin<
  ModifierTarget,
  T
> {
  constructor(
    game: Game,
    source: AnyCard,
    options: Omit<AuraOptions<T>, 'getCandidates'>
  ) {
    super(game, source, {
      ...options,
      getCandidates: () => game.cardSystem.cards as T[]
    });
  }
}

export class PlayerAuraModifierMixin extends AuraModifierMixin<ModifierTarget, Player> {
  constructor(
    game: Game,
    source: AnyCard,
    options: Omit<AuraOptions<Player>, 'getCandidates'>
  ) {
    super(game, source, {
      ...options,
      getCandidates: () => game.playerSystem.players
    });
  }
}
