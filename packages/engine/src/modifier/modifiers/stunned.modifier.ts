import { evaluateStunRemoval } from '../../ai/evaluation';
import type { AbilityBlueprint } from '../../card/card-blueprint';
import { KEYWORDS } from '../../card/card-keywords';
import type { AnyCard } from '../../card/entities/card.entity';
import type { MinionCard } from '../../card/entities/minion.entity';
import type { Game } from '../../game/game';
import { GrantAbilityModifierMixin } from '../mixins/grant-ability.mixin';
import { MinionInterceptorModifierMixin } from '../mixins/interceptor.mixin';
import { KeywordModifierMixin } from '../mixins/keyword.mixin';
import { RemoveOnLeaveBoardModifierMixin } from '../mixins/remove-on-destroyed';
import { UntilEndOfTurnModifierMixin } from '../mixins/until-end-of-turn.mixin';
import type { ModifierMixin } from '../modifier-mixin';
import { Modifier } from '../modifier.entity';

export const REMOVE_STUN_ABILITY_ID = 'remove-stun';

const makeRemoveStunAbility = (
  getAmount: () => number
): AbilityBlueprint<MinionCard, AnyCard> => ({
  id: REMOVE_STUN_ABILITY_ID,
  label: 'Remove Stun',
  description: 'Remove Stun from this minion.',
  isHiddenOnCard: true,
  // a getter: a stronger stun can raise it
  get manaCost() {
    return getAmount();
  },
  // some effects punish Stunned minions, even those that already acted
  canUseWhileExhausted: true,
  canUse: () => true,
  getTargets: async () => ({
    cancelled: false,
    result: { cards: [], spaces: [], effect: null }
  }),
  async onResolve(game, card) {
    await card.modifiers.remove(StunnedModifier);
  },
  aiHints: {
    shouldUse: (game, card) => evaluateStunRemoval(game, card, getAmount())
  }
});

/**
 * the minion cannot act by itself: effects can still move it, and it still retaliates
 * its controller can pay to remove it; stunned several times, only the highest amount counts
 */
export class StunnedModifier extends Modifier<MinionCard> {
  constructor(
    game: Game,
    source: AnyCard,
    options: { amount: number; mixins?: ModifierMixin<MinionCard>[] }
  ) {
    super(KEYWORDS.STUNNED.id, game, source, {
      name: () => KEYWORDS.STUNNED.name.replace('X', this.stacks.toString()),
      description: () =>
        KEYWORDS.STUNNED.description.replace('X', this.stacks.toString()),
      icon: 'icons/keyword-stunned',
      isUnique: true,
      stacks: options.amount,
      mixins: [
        new KeywordModifierMixin(game, KEYWORDS.STUNNED),
        new MinionInterceptorModifierMixin(game, {
          key: 'canMoveManually',
          interceptor: () => false
        }),
        new MinionInterceptorModifierMixin(game, {
          key: 'canAttack',
          interceptor: () => false
        }),
        new MinionInterceptorModifierMixin(game, {
          key: 'canScore',
          interceptor: () => false
        }),
        new MinionInterceptorModifierMixin(game, {
          key: 'canUseAbility',
          // last: other effects preventing abilities (Double Attack...) do not prevent this one
          priority: Number.MAX_SAFE_INTEGER,
          interceptor: (_, { ability }) =>
            ability.abilityId === REMOVE_STUN_ABILITY_ID && ability.canUse
        }),
        new GrantAbilityModifierMixin<MinionCard>(
          game,
          makeRemoveStunAbility(() => this.stacks)
        ),
        new UntilEndOfTurnModifierMixin(game),
        new RemoveOnLeaveBoardModifierMixin(game),
        ...(options.mixins ?? [])
      ]
    });
  }

  protected override getMergedStacks(added: number) {
    return Math.max(this._stacks, added);
  }
}
