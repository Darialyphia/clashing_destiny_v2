import { KEYWORDS } from '../../card/card-keywords';
import type { AnyCard } from '../../card/entities/card.entity';
import type { MinionCard } from '../../card/entities/minion.entity';
import type { Game } from '../../game/game';
import { GAME_EVENTS } from '../../game/game.events';
import { GameEventModifierMixin } from '../mixins/game-event.mixin';
import { MinionInterceptorModifierMixin } from '../mixins/interceptor.mixin';
import { KeywordModifierMixin } from '../mixins/keyword.mixin';
import { ModifierMixin } from '../modifier-mixin';
import { Modifier } from '../modifier.entity';

/**
 * the minion cannot move or attack by itself: effects can still make it do so, and unlike a Structure it retaliates
 * it is destroyed, triggering its On Destroyed effects, at the first start of turn it is on the board for
 */
export class WallModifier<T extends MinionCard> extends Modifier<T> {
  constructor(game: Game, source: AnyCard, options?: { mixins?: ModifierMixin<T>[] }) {
    super(KEYWORDS.WALL.id, game, source, {
      name: KEYWORDS.WALL.name,
      description: KEYWORDS.WALL.description,
      isUnique: false,
      mixins: [
        new KeywordModifierMixin(game, KEYWORDS.WALL),
        new MinionInterceptorModifierMixin(game, {
          key: 'canMoveManually',
          interceptor: () => false
        }),
        new MinionInterceptorModifierMixin(game, {
          key: 'canAttackManually',
          interceptor: () => false
        }),
        new MinionInterceptorModifierMixin(game, {
          key: 'canScore',
          interceptor: () => false
        }),
        new GameEventModifierMixin(game, {
          eventName: GAME_EVENTS.TURN_START,
          filter: () => this.target.isOnBoard,
          handler: () => this.target.destroy(this.target)
        }),
        ...(options?.mixins ?? [])
      ]
    });
  }
}

/**
 * whether a minion is a Wall right now: an effect can make it lose the keyword (see LoseWallModifierMixin)
 */
export const isWall = (minion: MinionCard) =>
  minion.modifiers.get(WallModifier)?.isEnabled ?? false;

/**
 * the target is not a Wall anymore for as long as it has the modifier: it becomes one again afterwards
 * pair it with RemoveOnLeaveBoardModifierMixin, so a Wall recalled to the hand is played as a Wall again
 */
export class LoseWallModifierMixin extends ModifierMixin<MinionCard> {
  private wall: Modifier<MinionCard> | null = null;

  constructor(game: Game) {
    super(game);
    this.disable = this.disable.bind(this);
  }

  private disable() {
    return false;
  }

  onApplied(target: MinionCard): void {
    this.wall = target.modifiers.get(WallModifier) ?? null;
    if (!this.wall) return;
    void this.wall.addInterceptor('isEnabled', this.disable);
    this.wall.checkEnabled();
  }

  onRemoved(): void {
    if (!this.wall) return;
    void this.wall.removeInterceptor('isEnabled', this.disable);
    // without any interceptor left, the modifier does not check it by itself anymore
    this.wall.checkEnabled();
    this.wall = null;
  }

  async onReapplied() {}
}
