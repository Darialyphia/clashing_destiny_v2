import type { BoardSpace } from '../board/board-space.entity';
import type { MinionCard } from '../card/entities/minion.entity';
import { Entity } from '../entity';
import type { Player } from '../player/player.entity';
import type { Damage } from '../utils/damage';
import { Interceptable, type inferInterceptorCtx } from '../utils/interceptable';

export type AIEvaluationContext = {
  // the player the evaluation is made for: interceptors return a value from their point of view
  // and pass it on to any evaluation they make themselves, so they never read what this player cannot know
  player: Player;
};

export type HealEvaluationContext = AIEvaluationContext & {
  target: MinionCard;
  amount: number;
  // the hp the heal would actually restore, never 0: healing an undamaged minion is not evaluated
  restoredHp: number;
};

export type DamageEvaluationContext = AIEvaluationContext & {
  target: MinionCard;
  damage: Damage;
  // the damage the target would actually take, after damage modifiers
  dealtDamage: number;
};

export type DestroyEvaluationContext = AIEvaluationContext & {
  target: MinionCard;
};

export type MoveEvaluationContext = AIEvaluationContext & {
  // the minion has not moved yet: its location is where it moves from
  minion: MinionCard;
  space: BoardSpace;
};

export type ScoreEvaluationContext = AIEvaluationContext & {
  // scores at the battlefield it is on
  minion: MinionCard;
};

export type AIEvaluationInterceptors = {
  heal: Interceptable<number, HealEvaluationContext>;
  damage: Interceptable<number, DamageEvaluationContext>;
  destroy: Interceptable<number, DestroyEvaluationContext>;
  move: Interceptable<number, MoveEvaluationContext>;
  score: Interceptable<number, ScoreEvaluationContext>;
};

export type AIEvaluationKey = keyof AIEvaluationInterceptors;

export type AIEvaluationContextFor<T extends AIEvaluationKey> = inferInterceptorCtx<
  AIEvaluationInterceptors[T]
>;

/**
 * evaluations of game effects (healing, damage, destruction) and actions (moving, scoring) that cards in play can adjust
 * a card registers its adjustments with an AIEvaluationInterceptorMixin, so they only apply while its modifier does
 * interceptors only compute: they never change the game state
 */
export class AIEvaluationSystem extends Entity<AIEvaluationInterceptors> {
  constructor() {
    super('ai-evaluation', {
      heal: new Interceptable(),
      damage: new Interceptable(),
      destroy: new Interceptable(),
      move: new Interceptable(),
      score: new Interceptable()
    });
  }

  evaluate<T extends AIEvaluationKey>(
    key: T,
    base: number,
    ctx: AIEvaluationContextFor<T>
  ): number {
    const interceptable = this.interceptors[key] as unknown as Interceptable<
      number,
      AIEvaluationContextFor<T>
    >;
    return interceptable.getValue(base, ctx);
  }
}
