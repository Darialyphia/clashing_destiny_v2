import type { Game } from '../../game/game';
import { GAME_EVENTS } from '../../game/game.events';
import { ModifierMixin } from '../modifier-mixin';
import type { Modifier, ModifierTarget } from '../modifier.entity';

/**
 * removes the modifier when the ongoing combat ends, even if it is aborted before any strike
 */
export class UntilEndOfCombatModifierMixin<
  T extends ModifierTarget
> extends ModifierMixin<T> {
  private modifier!: Modifier<T>;

  constructor(game: Game) {
    super(game);
    this.onCombatEnd = this.onCombatEnd.bind(this);
  }

  async onCombatEnd() {
    await this.modifier.remove();
  }

  onApplied(target: T, modifier: Modifier<T>): void {
    this.modifier = modifier;
    this.game.on(GAME_EVENTS.COMBAT_ENDED, this.onCombatEnd);
  }

  onRemoved(): void {
    this.game.off(GAME_EVENTS.COMBAT_ENDED, this.onCombatEnd);
  }

  async onReapplied() {}
}
