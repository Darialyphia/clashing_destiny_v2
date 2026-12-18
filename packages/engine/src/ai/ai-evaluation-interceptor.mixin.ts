import { CARD_LOCATIONS } from '../card/card.enums';
import { isSecret } from '../card/card-utils';
import type { AnyCard } from '../card/entities/card.entity';
import type { Game } from '../game/game';
import { ModifierMixin } from '../modifier/modifier-mixin';
import type { Modifier } from '../modifier/modifier.entity';
import type { Player } from '../player/player.entity';
import type { AIEvaluationContextFor, AIEvaluationKey } from './ai-evaluation.system';

const PUBLIC_LOCATIONS: string[] = [
  CARD_LOCATIONS.BASE,
  CARD_LOCATIONS.LEFT_BATTLEFIELD,
  CARD_LOCATIONS.RIGHT_BATTLEFIELD
];

/**
 * whether a player knows the card is there: its owner always does, the opponent only once it is public
 * secrets are on the board but stay hidden until revealed
 */
const isKnownBy = (card: AnyCard, player: Player) =>
  card.player.equals(player) ||
  card.isRevealed ||
  (PUBLIC_LOCATIONS.includes(card.location as string) && !isSecret(card));

/**
 * adjusts an AI evaluation while the modifier is applied
 * the adjustment is ignored for a player who does not know the card, so the AI does not read hidden information through its scores
 */
export class AIEvaluationInterceptorMixin<
  TKey extends AIEvaluationKey,
  TTarget extends AnyCard = AnyCard
> extends ModifierMixin<TTarget> {
  private modifier!: Modifier<TTarget>;

  constructor(
    game: Game,
    private options: {
      key: TKey;
      priority?: number;
      interceptor: (
        value: number,
        ctx: AIEvaluationContextFor<TKey>,
        modifier: Modifier<TTarget>
      ) => number;
    }
  ) {
    super(game);
    this.interceptor = this.interceptor.bind(this);
  }

  interceptor(value: number, ctx: AIEvaluationContextFor<TKey>) {
    if (!isKnownBy(this.modifier.target, ctx.player)) return value;
    return this.options.interceptor(value, ctx, this.modifier);
  }

  // the interceptor's context type depends on TKey, which TypeScript cannot narrow here
  private get registeredInterceptor() {
    return this.interceptor as any;
  }

  onApplied(target: TTarget, modifier: Modifier<TTarget>): void {
    this.modifier = modifier;
    // a modifier can be enabled again without being removed first: never register twice
    void this.game.aiEvaluation.removeInterceptor(
      this.options.key,
      this.registeredInterceptor
    );
    void this.game.aiEvaluation.addInterceptor(
      this.options.key,
      this.registeredInterceptor,
      this.options.priority
    );
    this.game.aiEvaluation.describeInterceptor(this.registeredInterceptor, player => ({
      card: `${target.blueprint.name} (${target.id})`,
      modifier: modifier.id,
      isKnown: isKnownBy(target, player)
    }));
  }

  onRemoved(): void {
    void this.game.aiEvaluation.removeInterceptor(
      this.options.key,
      this.registeredInterceptor
    );
  }

  async onReapplied() {}
}
