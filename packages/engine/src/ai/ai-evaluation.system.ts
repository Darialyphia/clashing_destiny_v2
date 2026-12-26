import type { BoardSpace } from '../board/board-space.entity';
import type { CARD_LOCATIONS } from '../card/card.enums';
import type { MinionCard } from '../card/entities/minion.entity';
import { Entity } from '../entity';
import type { Player } from '../player/player.entity';
import type { Damage } from '../utils/damage';
import {
  Interceptable,
  type inferInterceptorCtx,
  type Interceptor
} from '../utils/interceptable';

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

export type StunEvaluationContext = AIEvaluationContext & {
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

export type AttackEvaluationContext = AIEvaluationContext & {
  attacker: MinionCard;
  target: MinionCard;
};

export type CommandmentEvaluationContext = AIEvaluationContext & {
  // on the board, or still in hand
  minion: MinionCard;
  zone: typeof CARD_LOCATIONS.LEFT_BATTLEFIELD | typeof CARD_LOCATIONS.RIGHT_BATTLEFIELD;
};

export type AIEvaluationInterceptors = {
  heal: Interceptable<number, HealEvaluationContext>;
  damage: Interceptable<number, DamageEvaluationContext>;
  destroy: Interceptable<number, DestroyEvaluationContext>;
  stun: Interceptable<number, StunEvaluationContext>;
  move: Interceptable<number, MoveEvaluationContext>;
  score: Interceptable<number, ScoreEvaluationContext>;
  attack: Interceptable<number, AttackEvaluationContext>;
  // the commandment a minion would score with at a battlefield, starting from its current one
  // effects already applied to the minion are part of it: only adjust for those it would gain or lose by going there
  commandment: Interceptable<number, CommandmentEvaluationContext>;
};

export type AIEvaluationKey = keyof AIEvaluationInterceptors;

export type AIEvaluationContextFor<T extends AIEvaluationKey> = inferInterceptorCtx<
  AIEvaluationInterceptors[T]
>;

// what an interceptor adjusting an evaluation is, for debugging
export type AIEvaluationInterceptorDescription = {
  // the card the adjustment comes from
  card: string;
  modifier: string;
  // false when the player the evaluation is made for does not know the card: the adjustment is then ignored
  isKnown: boolean;
};

export type AIEvaluationSnapshot = Record<
  AIEvaluationKey,
  Array<{ priority: number } & AIEvaluationInterceptorDescription>
>;

/**
 * evaluations of game effects (healing, damage, destruction, stuns), actions (moving, scoring, attacking) and stats (commandment) that cards in play can adjust
 * a card registers its adjustments with an AIEvaluationInterceptorMixin, so they only apply while its modifier does
 * interceptors only compute: they never change the game state
 */
export class AIEvaluationSystem extends Entity<AIEvaluationInterceptors> {
  constructor() {
    super('ai-evaluation', {
      heal: new Interceptable(),
      damage: new Interceptable(),
      destroy: new Interceptable(),
      stun: new Interceptable(),
      move: new Interceptable(),
      score: new Interceptable(),
      attack: new Interceptable(),
      commandment: new Interceptable()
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

  private descriptions = new WeakMap<
    Interceptor<any, any>,
    (player: Player) => AIEvaluationInterceptorDescription
  >();

  // records which card a registered interceptor comes from, for snapshots
  describeInterceptor(
    interceptor: Interceptor<any, any>,
    describe: (player: Player) => AIEvaluationInterceptorDescription
  ) {
    this.descriptions.set(interceptor, describe);
  }

  /**
   * the interceptors registered for each evaluation, in the order they apply, as the player sees them
   * for debugging: it holds plain data only
   */
  getSnapshot(player: Player): AIEvaluationSnapshot {
    const snapshot = {} as AIEvaluationSnapshot;
    for (const key of Object.keys(this.interceptors) as AIEvaluationKey[]) {
      snapshot[key] = this.interceptors[key].listeners.map(
        ({ interceptor, priority }) => ({
          priority,
          ...(this.descriptions.get(interceptor)?.(player) ?? {
            card: 'unknown',
            modifier: 'unknown',
            isKnown: true
          })
        })
      );
    }
    return snapshot;
  }
}
