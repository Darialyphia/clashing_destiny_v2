import type { Game } from '../../game/game';
import type { Player } from '../../player/player.entity';
import { CombatDamage, DAMAGE_TYPES, type Damage } from '../../utils/damage';
import { Interceptable } from '../../utils/interceptable';
import { type AbilityBlueprint, type MinionBlueprint } from '../card-blueprint';
import { CARD_EVENTS, CARD_LOCATIONS } from '../card.enums';
import {
  CardAfterDealCombatDamageEvent,
  CardAfterTakeDamageEvent,
  CardBeforeDealCombatDamageEvent,
  CardBeforeTakeDamageEvent,
  CardPlayEvent
} from '../card.events';
import {
  Card,
  makeCardInterceptors,
  type AnyCard,
  type CardInterceptors,
  type CardOptions,
  type SerializedCard
} from './card.entity';
import {
  COMBAT_STEPS,
  GAME_PHASES,
  INTERACTION_STATES,
  SCORING_STEPS
} from '../../game/game.enums';
import { Ability } from './ability.entity';
import {
  MINION_EVENTS,
  MinionCardHealEvent,
  MinionSummonedEvent
} from '../events/minion.events';
import { DamageTrackerComponent } from '../components/damage-tracker.component';
import type { BoardRow, BoardSpace } from '../../board/board-space.entity';
import type { Attacker, AttackTarget } from '../../game/systems/combat.system';
import { AbilityManagerComponent } from '../components/abilities-manager.component';
import { GAME_EVENTS } from '../../game/game.events';
import { PointAOEShape } from '../../aoe/point.aoe-shape';
import { AOE_TARGETING_TYPE } from '../../aoe/aoe-shape';
import { match } from 'ts-pattern';
import { isDefined } from '@game/shared';

export type SerializedMinionCard = SerializedCard & {
  potentialAttackTargets: string[];
  potentialMoveTargets: string[];
  baseAtk: number;
  atk: number;
  baseMaxHp: number;
  maxHp: number;
  remainingHp: number;
  manaCost: number;
  baseManaCost: number;
  commandment: number;
  baseCommandment: number;
  abilities: string[];
  canMove: boolean;
  hasMovedThisTurn: boolean;
  hasSummoningSickness: boolean;
  canRetaliate: boolean;
  canScore: boolean;
  potentialSummonPositions: string[];
};

export type MinionCardInterceptors = CardInterceptors & {
  hasSummoningSickness: Interceptable<boolean, MinionCard>;
  canPlay: Interceptable<boolean, MinionCard>;
  canAttack: Interceptable<boolean, { target: AttackTarget }>;
  canAttackManually: Interceptable<boolean, { target: AttackTarget }>;
  canBeAttacked: Interceptable<boolean, { attacker: Attacker }>;
  canRetaliate: Interceptable<boolean, { attacker: AttackTarget }>;
  canRetaliateWhileExhausted: Interceptable<boolean, { attacker: AttackTarget }>;
  canBeRetaliatedAgainst: Interceptable<boolean, { defender: AttackTarget }>;
  canUseAbility: Interceptable<
    boolean,
    { card: MinionCard; ability: Ability<MinionCard> }
  >;
  canBeTargeted: Interceptable<boolean, { source: AnyCard }>;
  canScore: Interceptable<boolean, MinionCard>;
  dealtDamage: Interceptable<number, { target: MinionCard }>;
  receivedDamage: Interceptable<number, { damage: Damage }>;
  maxHp: Interceptable<number, MinionCard>;
  atk: Interceptable<number, MinionCard>;
  commandment: Interceptable<number, MinionCard>;
  canMove: Interceptable<boolean, MinionCard>;
  canMoveToZone: Interceptable<boolean, { zone: BoardRow }>;
  canMoveManually: Interceptable<boolean, MinionCard>;
  manualMovesPerTurn: Interceptable<number, MinionCard>;
  canMoveBetweenBattlefields: Interceptable<boolean, MinionCard>;
  canBePlayedAtBattlefield: Interceptable<boolean, MinionCard>;

  shouldDealDamageFirst: Interceptable<boolean, MinionCard>;
  shouldSwitchInitiativeAfterMovingManually: Interceptable<boolean, MinionCard>;
  shouldSwitchInitiativeAfterScoring: Interceptable<boolean, MinionCard>;
  shouldSwitchInitiativeAfterAttacking: Interceptable<boolean, { target: AttackTarget }>;
  shouldCreateChainOnAttack: Interceptable<boolean, { target: AttackTarget }>;
};
type MinionCardInterceptorName = keyof MinionCardInterceptors;

export class MinionCard extends Card<
  SerializedCard,
  MinionCardInterceptors,
  MinionBlueprint
> {
  private manualMovesThisTurn = 0;

  readonly damageTracker: DamageTrackerComponent;

  readonly abilityManager: AbilityManagerComponent<MinionCard>;

  constructor(game: Game, player: Player, options: CardOptions<MinionBlueprint>) {
    super(
      game,
      player,
      {
        ...makeCardInterceptors(),
        canPlay: new Interceptable(),
        canAttack: new Interceptable(),
        canAttackManually: new Interceptable(),
        canBeAttacked: new Interceptable(),
        canRetaliate: new Interceptable(),
        canRetaliateWhileExhausted: new Interceptable(),
        canBeRetaliatedAgainst: new Interceptable(),
        hasSummoningSickness: new Interceptable(),
        canUseAbility: new Interceptable(),
        canBeTargeted: new Interceptable(),
        dealtDamage: new Interceptable(),
        receivedDamage: new Interceptable(),
        maxHp: new Interceptable(),
        atk: new Interceptable(),
        commandment: new Interceptable(),
        canMove: new Interceptable(),
        canMoveToZone: new Interceptable(),
        canMoveManually: new Interceptable(),
        manualMovesPerTurn: new Interceptable(),
        canMoveBetweenBattlefields: new Interceptable(),
        canBePlayedAtBattlefield: new Interceptable(),
        shouldSwitchInitiativeAfterMovingManually: new Interceptable(),
        shouldSwitchInitiativeAfterAttacking: new Interceptable(),
        shouldSwitchInitiativeAfterScoring: new Interceptable(),
        shouldCreateChainOnAttack: new Interceptable(),
        shouldDealDamageFirst: new Interceptable(),
        canScore: new Interceptable(),
        speed: new Interceptable()
      },
      options
    );

    this.damageTracker = new DamageTrackerComponent(game, this);
    this.abilityManager = new AbilityManagerComponent<MinionCard>(game, this);
    this.game.on(GAME_EVENTS.TURN_START, () => {
      this.resetManualMovement();
    });
    this.game.on(GAME_EVENTS.CARD_AFTER_CHANGE_LOCATION, async ({ data }) => {
      if (!data.card.equals(this)) return;
      if (
        data.to === CARD_LOCATIONS.BASE ||
        data.to === CARD_LOCATIONS.LEFT_BATTLEFIELD ||
        data.to === CARD_LOCATIONS.RIGHT_BATTLEFIELD
      ) {
        return;
      }

      this.resetManualMovement();
      this.damageTracker.resetDamageTaken();
    });
  }

  override async wakeUp() {
    await super.wakeUp();
    this.resetManualMovement();
  }

  isValidMovementPosition(space: BoardSpace): boolean {
    return space.isEmpty;
  }

  get hasSummoningSickness(): boolean {
    return this.interceptors.hasSummoningSickness.getValue(
      this.game.config.SHOULD_EXHAUST_MINIONS_ON_SUMMON,
      this
    );
  }

  get isOnBattlefield() {
    return (
      this.location === CARD_LOCATIONS.LEFT_BATTLEFIELD ||
      this.location === CARD_LOCATIONS.RIGHT_BATTLEFIELD
    );
  }

  isOnSameBattlefieldAs(card: MinionCard) {
    if (!this.isOnBattlefield || !card.isOnBattlefield) return false;
    return this.battlefield!.allSpaces.map(space => space.card)
      .filter(isDefined)
      .some(c => c.equals(card));
  }

  get isOnBoard() {
    return this.location === CARD_LOCATIONS.BASE || this.isOnBattlefield;
  }

  get isAlive() {
    return this.remainingHp > 0 && this.isOnBoard;
  }

  get atk(): number {
    return this.interceptors.atk.getValue(this.blueprint.atk, this);
  }

  get maxHp(): number {
    return this.interceptors.maxHp.getValue(this.blueprint.maxHp, this);
  }

  get remainingHp(): number {
    return Math.max(this.maxHp - this.damageTracker.damageTaken, 0);
  }

  get isAttacking() {
    return !!this.game.combatSystem.attacker?.equals(this);
  }

  get isAttackTarget() {
    return !!this.game.combatSystem.defender?.equals(this);
  }

  get canResolveCombat() {
    return this.isOnBattlefield && (this.isAttacking || this.isAttackTarget);
  }

  get shouldDealDamageFirst(): boolean {
    return this.interceptors.shouldDealDamageFirst.getValue(false, this);
  }

  protected async onInterceptorAdded(key: MinionCardInterceptorName) {
    if (key === 'maxHp') {
      await this.checkHp(this);
    }
  }

  protected async onInterceptorRemoved(key: MinionCardInterceptorName) {
    if (key === 'maxHp') {
      await this.checkHp(this);
    }
  }

  get commandment(): number {
    return this.interceptors.commandment.getValue(this.blueprint.commandment, this);
  }

  canBeTargeted(source: AnyCard) {
    return this.interceptors.canBeTargeted.getValue(true, {
      source
    });
  }

  canAttack(target: AttackTarget) {
    const base =
      this.isOnBattlefield &&
      !this._isExhausted &&
      target.canBeAttacked(this) &&
      this.game.combatSystem.state === COMBAT_STEPS.DECLARE_ATTACKER &&
      this.game.scoringSystem.state === SCORING_STEPS.DECLARE_SCORING &&
      !this.game.effectChainSystem.currentChain;

    return this.interceptors.canAttack.getValue(base, {
      target
    });
  }

  /**
   * whether its player can declare the attack: a minion that cannot attack by itself can still be made to by an effect
   */
  canAttackManually(target: AttackTarget) {
    return this.interceptors.canAttackManually.getValue(this.canAttack(target), {
      target
    });
  }

  canBeAttacked(attacker: Attacker) {
    return this.interceptors.canBeAttacked.getValue(true, {
      attacker
    });
  }

  canBeRetaliatedBy(defender: AttackTarget) {
    return this.interceptors.canBeRetaliatedAgainst.getValue(true, {
      defender
    });
  }

  canRetaliateWhileExhausted(target: AttackTarget) {
    return this.interceptors.canRetaliateWhileExhausted.getValue(false, {
      attacker: target
    });
  }

  canRetaliate(target: AttackTarget) {
    if (!this.game.combatSystem.defender?.equals(this)) return false;
    if (this.game.combatSystem.isDefenderRetaliating) return false;
    if (this.game.combatSystem.state !== COMBAT_STEPS.REACTION) return false;

    return this.wouldRetaliateAgainst(target);
  }

  /**
   * whether the minion would retaliate if it was attacked, whatever the state of the combat
   */
  wouldRetaliateAgainst(
    attacker: AttackTarget,
    { isExhausted = this._isExhausted }: { isExhausted?: boolean } = {}
  ): boolean {
    return this.interceptors.canRetaliate.getValue(
      attacker.canBeRetaliatedBy(this) &&
        (!isExhausted || this.canRetaliateWhileExhausted(attacker)),
      { attacker }
    );
  }

  canUseAbility(id: string) {
    const ability = this.abilityManager.getAbility(id);
    if (!ability) return false;

    return this.interceptors.canUseAbility.getValue(
      this.abilityManager.canUseAbility(id),
      {
        card: this,
        ability
      }
    );
  }

  addAbility(ability: AbilityBlueprint<MinionCard, any>) {
    return this.abilityManager.addAbility(ability);
  }

  removeAbility(abilityId: string) {
    this.abilityManager.removeAbility(abilityId);
  }

  getDealtDamage(target: MinionCard) {
    return this.interceptors.dealtDamage.getValue(this.atk, {
      target
    });
  }

  getReceivedDamage(damage: Damage) {
    return this.interceptors.receivedDamage.getValue(damage.baseAmount, {
      damage
    });
  }

  async checkHp(source: AnyCard) {
    if (this.remainingHp <= 0) {
      await this.destroy(source);
    }
  }

  shouldSwitchInitiativeAfterAttacking(attackTarget: AttackTarget): boolean {
    return this.interceptors.shouldSwitchInitiativeAfterAttacking.getValue(true, {
      target: attackTarget
    });
  }

  async dealDamage(target: AttackTarget, damage: CombatDamage, forceCheckHp = false) {
    const affectedCards = [target];
    await this.game.emit(
      CARD_EVENTS.CARD_BEFORE_DEAL_COMBAT_DAMAGE,
      new CardBeforeDealCombatDamageEvent({
        card: this,
        target,
        damage,
        affectedCards
      })
    );

    for (const card of affectedCards) {
      await card.takeDamage(this, damage);
    }

    await this.game.emit(
      CARD_EVENTS.CARD_AFTER_DEAL_COMBAT_DAMAGE,
      new CardAfterDealCombatDamageEvent({
        card: this,
        target,
        damage,
        affectedCards
      })
    );
    if (forceCheckHp) {
      await target.checkHp(this);
    }
  }

  async takeDamage(source: AnyCard, damage: Damage) {
    if (!this.isAlive) return;
    if (!this.isOnBoard) return;

    await this.game.emit(
      CARD_EVENTS.CARD_BEFORE_TAKE_DAMAGE,
      new CardBeforeTakeDamageEvent({
        card: this,
        source,
        damage,
        amount: damage.getFinalAmount(this)
      })
    );

    this.damageTracker.takeDamage(damage.getFinalAmount(this));

    await this.game.emit(
      CARD_EVENTS.CARD_AFTER_TAKE_DAMAGE,
      new CardAfterTakeDamageEvent({
        card: this,
        source,
        damage,
        amount: damage.getFinalAmount(this),
        isFatal: this.remainingHp <= 0
      })
    );
    const shouldCheckHp = damage.type !== DAMAGE_TYPES.COMBAT;
    if (shouldCheckHp) {
      await this.checkHp(source);
    }
  }

  // recalled with no room in its owner's hand, it stays where it is rather than being lost
  override async addToHand(index?: number) {
    if (this.isOnBoard && this.owner.cardManager.isHandFull) return;
    await super.addToHand(index);
  }

  async heal(heal: number) {
    await this.game.emit(
      MINION_EVENTS.MINION_BEFORE_HEAL,
      new MinionCardHealEvent({ card: this, amount: heal })
    );
    this.damageTracker.heal(heal);
    await this.game.emit(
      MINION_EVENTS.MINION_AFTER_HEAL,
      new MinionCardHealEvent({ card: this, amount: heal })
    );
  }

  get canMove(): boolean {
    const hasEmptySpaceInOtherLocation = this.player.boardSide.allSpaces.some(space =>
      this.canMoveTo(space)
    );
    return this.interceptors.canMove.getValue(
      this.isOnBoard && hasEmptySpaceInOtherLocation,
      this
    );
  }

  canMoveTo(space: BoardSpace): boolean {
    return (
      space.isEmpty &&
      space.position.zone !== this.location &&
      this.canMoveToZone(space.position.zone)
    );
  }

  /**
   * whether something prevents the minion from going from where it is to a zone, by itself or by an effect
   * this says nothing about the room left there
   */
  canMoveToZone(zone: BoardRow): boolean {
    return this.interceptors.canMoveToZone.getValue(true, { zone });
  }

  canSwapPositionWith(minion: MinionCard): boolean {
    if (this.equals(minion) || !this.isAlly(minion)) return false;
    if (!this.position || !minion.position) return false;
    return (
      this.canMove &&
      minion.canMove &&
      this.canMoveToZone(minion.position.position.zone) &&
      minion.canMoveToZone(this.position.position.zone)
    );
  }

  get canMoveManually(): boolean {
    return this.interceptors.canMoveManually.getValue(
      !this.isExhausted &&
        !this.hasUsedManualMoves &&
        this.potentialMoveTargets.length > 0,
      this
    );
  }

  get manualMovesPerTurn(): number {
    return this.interceptors.manualMovesPerTurn.getValue(1, this);
  }

  /**
   * whether the minion already moved by itself as many times as it can this turn
   */
  get hasUsedManualMoves(): boolean {
    return this.manualMovesThisTurn >= this.manualMovesPerTurn;
  }

  resetManualMovement() {
    this.manualMovesThisTurn = 0;
  }

  get shouldSwitchInitiativeAfterMovingManually(): boolean {
    return this.interceptors.shouldSwitchInitiativeAfterMovingManually.getValue(
      this.game.config.SHOULD_SWITCH_INITIATIVE_AFTER_MANUAL_MOVE,
      this
    );
  }

  shouldCreateChainOnAttack(attackTarget: AttackTarget): boolean {
    return this.interceptors.shouldCreateChainOnAttack.getValue(
      this.game.config.EFFECT_CHAIN,
      {
        target: attackTarget
      }
    );
  }

  async moveManually(zone: BoardRow, index: number) {
    await this.move(zone, index);
    this.manualMovesThisTurn++;
    if (this.shouldSwitchInitiativeAfterMovingManually) {
      await this.game.turnSystem.switchInitiative();
    }
  }

  async move(zone: BoardRow, index: number) {
    if (!this.canMove) return;
    if (!this.isOnBoard) return;
    if (!this.canMoveToZone(zone)) return;

    await this.changeLocation(
      zone,
      async () => {
        await this.player.boardSide.moveCard(this.id, zone, index);
      },
      { removeBeforeMove: false }
    );
  }

  async moveToSpace(space: BoardSpace) {
    await this.move(space.position.zone, space.position.index);
  }

  private async summon(
    position: BoardSpace,
    {
      isPlayed,
      triggersOnEnter,
      shouldExhaust = false
    }: { isPlayed: boolean; triggersOnEnter: boolean; shouldExhaust?: boolean }
  ) {
    await this.removeFromCurrentLocation();
    position.placeCard(this);
    if (this.hasSummoningSickness || shouldExhaust) {
      await this.exhaust();
    }
    await this.blueprint.onPlay(this.game, this);

    await this.game.emit(
      MINION_EVENTS.MINION_SUMMONED,
      new MinionSummonedEvent({ card: this, position, isPlayed, triggersOnEnter })
    );
  }

  get isCorrectPhaseToPlay() {
    const currentPhase = this.game.gamePhaseSystem.getContext().state;
    return currentPhase === GAME_PHASES.PLAY_CARD || currentPhase === GAME_PHASES.MAIN;
  }

  override get hasAvailablePosition() {
    return this.potentialSummonPositions.length > 0;
  }

  canPlay() {
    return this.interceptors.canPlay.getValue(
      this.canPlayBase &&
        this.isCorrectPhaseToPlay &&
        this.hasAvailablePosition &&
        this.blueprint.canPlay(this.game, this),
      this
    );
  }

  async playAt(position: BoardSpace) {
    await this.resolve(async () => {
      await this.reveal();
      await this.summon(position, { isPlayed: true, triggersOnEnter: true });
    });
  }

  // immediately plays the minion regardless of current chain or interaction state
  // doesnt trigger BEFORE_PLAY or AFTER_PLAY events
  // this is useful when summoning minions as part of another card effect
  // its On Enter effects only trigger when asked to
  async playImmediatelyAt(
    position: BoardSpace,
    {
      shouldExhaust = true,
      triggersOnEnter = false
    }: { shouldExhaust?: boolean; triggersOnEnter?: boolean }
  ) {
    await this.reveal();
    await this.summon(position, { isPlayed: false, triggersOnEnter, shouldExhaust });
    this.updatePlayedAt();
  }

  get canBePlayedAtBattlefield(): boolean {
    return this.interceptors.canBePlayedAtBattlefield.getValue(false, this);
  }

  canBePlayedAt(zone: BoardRow): boolean {
    if (zone === CARD_LOCATIONS.BASE || this.canBePlayedAtBattlefield) return true;
    const { leftBattlefield, rightBattlefield } = this.player.boardSide;
    const battlefield =
      zone === CARD_LOCATIONS.LEFT_BATTLEFIELD ? leftBattlefield : rightBattlefield;
    return !!battlefield.sharedLocationCard?.canMinionsBePlayedHere;
  }

  get potentialSummonPositions() {
    return this.player.boardSide.allSpaces.filter(
      space => space.isEmpty && this.canBePlayedAt(space.position.zone)
    );
  }

  private async selectPosition() {
    const result = await this.game.interaction.selectSpacesOnBoard({
      source: this,
      player: this.player,
      canCancel: true,
      getLabel: () => 'Select position to summon',
      isElligible: space => {
        return this.potentialSummonPositions.includes(space as any);
      },
      canCommit(selectedSpaces) {
        return selectedSpaces.length === 1;
      },
      isDone(selectedSpaces) {
        return selectedSpaces.length === 1;
      },
      timeoutFallback: [this.potentialSummonPositions[0]],
      getAOE: () =>
        new PointAOEShape(this.game, {
          targetingType: AOE_TARGETING_TYPE.EMPTY,
          player: this.player
        }),
      aiHints: {
        // always above passing: the AI already chose to play the minion
        shouldPick: space =>
          1 + this.blueprint.aiHints.shouldSummonAt(this.game, this, space)
      }
    });

    return result;
  }

  async play() {
    await this.game.emit(
      CARD_EVENTS.CARD_DECLARE_PLAY,
      new CardPlayEvent({ card: this })
    );
    const positionResult = await this.selectPosition();
    if (positionResult.cancelled) {
      return { cancelled: true };
    }
    await this.payManaCost();

    await this.playAt(positionResult.result[0] as BoardSpace);

    return { cancelled: false };
  }

  get battlefield() {
    if (this.location === CARD_LOCATIONS.LEFT_BATTLEFIELD) {
      return this.player.boardSide.leftBattlefield;
    }
    if (this.location === CARD_LOCATIONS.RIGHT_BATTLEFIELD) {
      return this.player.boardSide.rightBattlefield;
    }
    return null;
  }

  get canScore(): boolean {
    return this.interceptors.canScore.getValue(
      this.isOnBattlefield &&
        !this.isExhausted &&
        this.game.interaction.getState() === INTERACTION_STATES.IDLE &&
        this.game.gamePhaseSystem.getContext().state === GAME_PHASES.MAIN &&
        !this.game.effectChainSystem.currentChain &&
        this.game.combatSystem.state === COMBAT_STEPS.DECLARE_ATTACKER &&
        this.game.scoringSystem.state === SCORING_STEPS.DECLARE_SCORING,
      this
    );
  }

  get shouldSwitchInitiativeAfterScoring(): boolean {
    return this.interceptors.shouldSwitchInitiativeAfterScoring.getValue(
      this.game.config.SHOULD_SWITCH_INITIATIVE_AFTER_SCORING,
      this
    );
  }

  async score() {
    await this.game.scoringSystem.declareScoring(this);
  }

  get potentialAttackTargets(): Array<AttackTarget> {
    if (!this.isOnBattlefield) return [];

    const result: AttackTarget[] = [];
    if (this.location === CARD_LOCATIONS.LEFT_BATTLEFIELD) {
      result.push(...this.player.opponent.minionsInLeftBattlefield);
    }
    if (this.location === CARD_LOCATIONS.RIGHT_BATTLEFIELD) {
      result.push(...this.player.opponent.minionsInRightBattlefield);
    }
    return result.filter(minion => this.canAttackManually(minion));
  }

  get canMoveBetweenBattlefields(): boolean {
    return this.interceptors.canMoveBetweenBattlefields.getValue(false, this);
  }

  get potentialMoveTargets(): BoardSpace[] {
    if (!this.canMove) return [];
    if (!this.isOnBoard) return [];
    const targets = match(this.position!.position.zone)
      .with(CARD_LOCATIONS.BASE, () =>
        [
          ...this.player.boardSide.leftBattlefield.spaces,
          ...this.player.boardSide.rightBattlefield.spaces
        ].filter(space => space.isEmpty)
      )
      .with(CARD_LOCATIONS.LEFT_BATTLEFIELD, () =>
        this.canMoveBetweenBattlefields
          ? [
              ...this.player.boardSide.base.filter(space => space.isEmpty),
              ...this.player.boardSide.rightBattlefield.spaces.filter(
                space => space.isEmpty
              )
            ]
          : this.player.boardSide.base.filter(space => space.isEmpty)
      )
      .with(CARD_LOCATIONS.RIGHT_BATTLEFIELD, () =>
        this.canMoveBetweenBattlefields
          ? [
              ...this.player.boardSide.base.filter(space => space.isEmpty),
              ...this.player.boardSide.leftBattlefield.spaces.filter(
                space => space.isEmpty
              )
            ]
          : this.player.boardSide.base.filter(space => space.isEmpty)
      )
      .exhaustive();

    return targets.filter(space => this.canMoveToZone(space.position.zone));
  }

  serialize(): SerializedMinionCard {
    return {
      ...this.serializeBase(),
      manaCost: this.manaCost,
      baseManaCost: this.blueprint.manaCost,
      potentialAttackTargets: this.potentialAttackTargets.map(target => target.id),
      potentialMoveTargets: this.potentialMoveTargets.map(space => space.id),
      atk: this.atk,
      baseAtk: this.blueprint.atk,
      maxHp: this.maxHp,
      baseMaxHp: this.blueprint.maxHp,
      remainingHp: this.remainingHp,
      commandment: this.commandment,
      baseCommandment: this.blueprint.commandment,
      abilities: this.abilityManager.serialize(),
      canMove: this.canMoveManually,
      hasMovedThisTurn: this.hasUsedManualMoves,
      hasSummoningSickness: this.hasSummoningSickness,
      canRetaliate: this.canRetaliate(this.game.combatSystem.attacker!),
      canScore: this.canScore,
      potentialSummonPositions: this.potentialSummonPositions.map(space => space.id)
    };
  }
}
