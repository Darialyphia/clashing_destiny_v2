import { KEYWORDS } from '../../card/card-keywords';
import { CARD_LOCATIONS } from '../../card/card.enums';
import type { AnyCard } from '../../card/entities/card.entity';
import type { Game } from '../../game/game';
import { GAME_EVENTS } from '../../game/game.events';
import { GameEventModifierMixin } from '../mixins/game-event.mixin';
import { CardInterceptorModifierMixin } from '../mixins/interceptor.mixin';
import { KeywordModifierMixin } from '../mixins/keyword.mixin';
import type { ModifierMixin } from '../modifier-mixin';
import { Modifier, type SerializedModifier } from '../modifier.entity';

// after every other cost change
const COST_PRIORITY = 100;

const isOnBoard = (location: AnyCard['location']) =>
  location === CARD_LOCATIONS.BASE ||
  location === CARD_LOCATIONS.LEFT_BATTLEFIELD ||
  location === CARD_LOCATIONS.RIGHT_BATTLEFIELD;

/**
 * Enhance X: with X mana, the card costs X instead of its cost, and has an additional effect.
 * The modifier only handles the cost: the card reads isEnhanced to know which effect it has.
 *
 * Whether it is enhanced is settled when the card is declared, before its targets are selected and its cost is paid,
 * and stays so until it leaves the board, so a permanent can also read it (On Enter...).
 * No icon yet: the hover preview lists it without one.
 */
export class EnhanceModifier<T extends AnyCard> extends Modifier<T> {
  private isPlayedEnhanced = false;

  constructor(
    game: Game,
    source: AnyCard,
    private options: { amount: number; mixins?: ModifierMixin<T>[] }
  ) {
    super(KEYWORDS.ENHANCE.id, game, source, {
      name: KEYWORDS.ENHANCE.name.replace('X', options.amount.toString()),
      description: KEYWORDS.ENHANCE.description.replace('X', options.amount.toString()),
      isUnique: true,
      mixins: [
        new KeywordModifierMixin(game, KEYWORDS.ENHANCE),
        new CardInterceptorModifierMixin(game, {
          key: 'manaCost',
          priority: COST_PRIORITY,
          interceptor: cost => {
            if (cost === null) return cost;
            return this.isCostEnhanced(cost) ? this.getEnhancedCost(cost) : cost;
          }
        }),
        new GameEventModifierMixin(game, {
          eventName: GAME_EVENTS.CARD_DECLARE_PLAY,
          filter: event => event.data.card.equals(this.target),
          handler: () => {
            this.isPlayedEnhanced = this.isAffordable;
          }
        }),
        new GameEventModifierMixin(game, {
          eventName: GAME_EVENTS.CARD_AFTER_CHANGE_LOCATION,
          // back in hand when the play is cancelled, or gone once it is resolved or destroyed
          filter: event =>
            event.data.card.equals(this.target) && !isOnBoard(event.data.to),
          handler: () => {
            this.isPlayedEnhanced = false;
          }
        }),
        ...(options.mixins ?? [])
      ]
    });
  }

  /**
   * whether the card is played with its additional effect, or would be if it was played now
   */
  get isEnhanced(): boolean {
    return (
      this.isPlayedEnhanced ||
      (this.target.location === CARD_LOCATIONS.HAND && this.isAffordable)
    );
  }

  serialize(): SerializedModifier {
    return { ...super.serialize(), isActive: this.isEnhanced };
  }

  // a cost raised above X is paid in full
  private getEnhancedCost(cost: number) {
    return Math.max(cost, this.options.amount);
  }

  private canAfford(cost: number) {
    // Loyalty is added on top of the cost
    const total = this.getEnhancedCost(cost) + this.target.offFactionManaCostIncrease;
    return this.target.player.mana >= total;
  }

  // works with the enhanced cost too: it is the same once enhanced again
  private get isAffordable() {
    return this.canAfford(this.target.manaCost - this.target.offFactionManaCostIncrease);
  }

  private isCostEnhanced(cost: number) {
    const { location } = this.target;
    if (location === CARD_LOCATIONS.HAND) return this.canAfford(cost);
    // the mana is already spent while it waits to resolve; on the board, it has its own cost again
    return this.isPlayedEnhanced && !isOnBoard(location);
  }
}

/**
 * whether a card with Enhance has its additional effect: see EnhanceModifier
 */
export const isEnhanced = (card: AnyCard): boolean =>
  !!card.modifiers.get(EnhanceModifier)?.isEnhanced;
