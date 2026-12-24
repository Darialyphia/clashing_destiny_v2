import type { MinionCard } from '../../card/entities/minion.entity';
import type { Game } from '../../game/game';
import { ModifierMixin } from '../modifier-mixin';
import type { Modifier } from '../modifier.entity';

/**
 * removes the modifier, for good, as soon as its target is not next to another minion anymore
 * pair it with RemoveOnLeaveBoardModifierMixin, which handles the target itself leaving the board
 */
export class UntilSeparatedModifierMixin extends ModifierMixin<MinionCard> {
  private modifier!: Modifier<MinionCard>;

  private isSeparated = false;

  constructor(
    game: Game,
    private partner: MinionCard
  ) {
    super(game);
    this.check = this.check.bind(this);
  }

  // on every event: some effects take a minion away without a move event (transforming it, taking control of it...)
  private async check() {
    if (this.isSeparated) return;
    const { target } = this.modifier;
    if (!target.isOnBoard) return;
    if (target.position?.adjacentCards.some(card => card.equals(this.partner))) return;

    // set first: removing the modifier emits events too
    this.isSeparated = true;
    await target.modifiers.remove(this.modifier);
  }

  onApplied(_target: MinionCard, modifier: Modifier<MinionCard>): void {
    this.modifier = modifier;
    this.game.on('*', this.check);
  }

  onRemoved(): void {
    this.game.off('*', this.check);
  }

  async onReapplied() {}
}
