import type { MaybePromise, Serializable } from '@game/shared';
import type { Game } from '../../game/game';
import {
  serializeTargets,
  type AbilityBlueprint,
  type SerializedAbility,
  type Targets
} from '../card-blueprint';
import { EFFECT_TYPE, GAME_PHASES, type GamePhase } from '../../game/game.enums';
import type { MinionCard } from './minion.entity';
import { Entity } from '../../entity';
import { Interceptable } from '../../utils/interceptable';
import {
  ABILITY_EVENTS,
  AbilityAfterUseEvent,
  AbilityBeforeUseEvent,
  AbilityCancelUseEvent
} from '../events/ability.events';
import { nanoid } from 'nanoid';
import type { ArtifactCard } from './artifact.entity';

export type AbilityOwner = MinionCard | ArtifactCard;

export type AbilityInterceptors<T extends AbilityOwner> = {
  manaCost: Interceptable<number, Ability<T>>;
  shouldCreateChain: Interceptable<boolean, Ability<T>>;
  canUseDuringChain: Interceptable<boolean, Ability<T>>;
};

export class Ability<T extends AbilityOwner>
  extends Entity<AbilityInterceptors<T>>
  implements Serializable<SerializedAbility>
{
  _isSealed = false;

  private targets: Targets | null = null;

  constructor(
    private game: Game,
    readonly card: T,
    public blueprint: AbilityBlueprint<T, any>
  ) {
    super(`${card.id}-${blueprint.id}`, {
      manaCost: new Interceptable(),
      shouldCreateChain: new Interceptable(),
      canUseDuringChain: new Interceptable()
    });
  }

  get abilityId() {
    return this.blueprint.id;
  }

  get manaCost(): number {
    return this.interceptors.manaCost.getValue(this.blueprint.manaCost, this);
  }

  get canPayManaCost() {
    return this.card.player.mana >= this.manaCost;
  }

  get shouldCreateChain(): boolean {
    return this.interceptors.shouldCreateChain.getValue(
      this.game.config.EFFECT_CHAIN,
      this
    );
  }

  get canUseDuringChain(): boolean {
    return this.interceptors.canUseDuringChain.getValue(true, this);
  }

  get shouldSwitchInitiativeAfterUse() {
    return !this.blueprint.isInstant;
  }

  private get isPreventedByExhaustion() {
    return this.card.isExhausted && !this.blueprint.canUseWhileExhausted;
  }

  get canUse() {
    if (this._isSealed) return false;

    const authorizedPhases: GamePhase[] = [GAME_PHASES.MAIN];

    const timingCondition = this.game.interaction.isInteractive(this.card.player);

    return (
      this.canPayManaCost &&
      authorizedPhases.includes(this.game.gamePhaseSystem.getContext().state) &&
      timingCondition &&
      !this.isPreventedByExhaustion &&
      this.blueprint.canUse(this.game, this.card)
    );
  }

  get unusableReason(): string | null {
    if (this._isSealed) return 'Ability is sealed';

    if (!this.canPayManaCost) return 'Not enough mana';

    const authorizedPhases: GamePhase[] = [GAME_PHASES.MAIN];
    if (!authorizedPhases.includes(this.game.gamePhaseSystem.getContext().state))
      return 'Cannot use ability in this phase';

    if (!this.game.interaction.isInteractive(this.card.player))
      return 'Cannot use ability at this time';

    if (this.isPreventedByExhaustion) return 'Card is exhausted';

    return this.card.canUseAbility(this.abilityId) ? null : 'Ability cannot be used';
  }

  private async resolveEffect(onResolved?: () => MaybePromise<void>) {
    await this.game.emit(
      ABILITY_EVENTS.ABILITY_BEFORE_USE,
      new AbilityBeforeUseEvent({ card: this.card, abilityId: this.abilityId })
    );

    await this.blueprint.onResolve(this.game, this.card, this.targets!, this);

    await this.game.emit(
      ABILITY_EVENTS.ABILITY_AFTER_USE,
      new AbilityAfterUseEvent({ card: this.card, abilityId: this.abilityId })
    );

    this.targets = null;

    if (onResolved) {
      await onResolved();
    }
  }

  protected async insertInChainOrExecute(
    targets: Targets,
    onResolved?: () => MaybePromise<void>
  ) {
    if (this.shouldCreateChain) {
      const effect = {
        id: `effect-${this.game.effectChainSystem.currentChain?.stack.length ?? 0}-${nanoid(4)}`,
        type: EFFECT_TYPE.ABILITY,
        source: this.card,
        targets,
        handler: async () => {
          await this.resolveEffect();
        },
        shouldHideTargetArrows: this.blueprint.shouldHideTargetArrows ?? false
      };

      if (this.game.effectChainSystem.currentChain) {
        await this.game.effectChainSystem.addEffect(effect, this.card.player);
      } else {
        await this.game.effectChainSystem.createChain({
          initialPlayer: this.card.player,
          initialEffect: effect,
          onResolved
        });
      }
    } else {
      await this.resolveEffect(onResolved);
    }
  }

  async use(onResolved?: () => MaybePromise<void>) {
    const targetsResult = await this.blueprint.getTargets(this.game, this.card);
    if (targetsResult.cancelled) {
      await this.game.emit(
        ABILITY_EVENTS.ABILITY_CANCEL_USE,
        new AbilityCancelUseEvent({ card: this.card, abilityId: this.abilityId })
      );
      return;
    }
    this.targets = targetsResult.result;

    // paid once the targets are chosen: cancelling costs nothing
    await this.card.player.spendMana(this.manaCost);

    if (this.blueprint.shouldExhaust) {
      await this.card.exhaust();
    }

    await this.insertInChainOrExecute(this.targets, onResolved);
  }

  seal() {
    this._isSealed = true;
  }

  unseal() {
    this._isSealed = false;
  }

  serialize(): SerializedAbility {
    return {
      id: this.id,
      entityType: 'ability',
      abilityId: this.abilityId,
      // also accounts for what prevents the card from using its abilities
      canUse: this.card.canUseAbility(this.abilityId),
      description: this.blueprint.description,
      label: this.blueprint.label,
      manaCost: this.manaCost,
      isHiddenOnCard: !!this.blueprint.isHiddenOnCard,
      targets: this.targets ? serializeTargets(this.targets) : null,
      shouldExhaust: !!this.blueprint.shouldExhaust,
      unusableReason: this.unusableReason ?? null
    };
  }
}
