import type { Values } from '@game/shared';
import type { AnyCard } from '../card/entities/card.entity';
import type { Attacker, AttackTarget } from '../game/systems/combat.system';
import type { MinionCard } from '../card/entities/minion.entity';
import type { Game } from '../game/game';

export const DAMAGE_TYPES = {
  COMBAT: 'COMBAT',
  ABILITY: 'ABILITY',
  SPELL: 'SPELL',
  UNPREVENTABLE: 'UNPREVENTABLE'
} as const;

export type DamageType = Values<typeof DAMAGE_TYPES>;

export type DamageOptions = {
  baseAmount: number;
  type: DamageType;
};

export abstract class Damage {
  protected _baseAmount: number;

  readonly type: DamageType;

  protected _isPrevented = false;

  private flatModifiers: number[] = [];

  constructor(options: DamageOptions) {
    this._baseAmount = options.baseAmount;
    this.type = options.type;
  }

  get baseAmount() {
    return this._baseAmount + this.flatModifiers.reduce((a, b) => a + b, 0);
  }

  addFlatModifier(amount: number) {
    this.flatModifiers.push(amount);
  }

  prevent() {
    this._isPrevented = true;
  }

  getFinalAmount(target: AttackTarget): number {
    if (this._isPrevented) return 0;
    return target.getReceivedDamage(this);
  }
}

export class CombatDamage extends Damage {
  private _attacker: Attacker;

  constructor(attacker: Attacker, target: AttackTarget) {
    super({ baseAmount: attacker.getDealtDamage(target), type: DAMAGE_TYPES.COMBAT });
    this._attacker = attacker;
  }

  get attacker() {
    return this._attacker;
  }
}

export class SpellDamage extends Damage {
  constructor(
    amount: number,
    private source: AnyCard
  ) {
    super({ baseAmount: amount, type: DAMAGE_TYPES.SPELL });
  }

  getFinalAmount(target: AttackTarget): number {
    const finalAmount = super.getFinalAmount(target);
    if (this._isPrevented) return 0;
    return finalAmount;
  }
}

export class AbilityDamage extends Damage {
  constructor(amount: number) {
    super({ baseAmount: amount, type: DAMAGE_TYPES.ABILITY });
  }
}

export class UnpreventableDamage extends Damage {
  constructor(amount: number) {
    super({ baseAmount: amount, type: DAMAGE_TYPES.UNPREVENTABLE });
  }

  getFinalAmount(): number {
    return this.baseAmount;
  }
}

/**
 * splits the damage one point at a time, never assigning a target more than what destroys it
 */
export const splitDamage = async (
  game: Game,
  source: MinionCard,
  targets: MinionCard[],
  amount: number
) => {
  const assigned = new Map<MinionCard, number>();
  for (let i = 0; i < amount; i++) {
    const candidates = targets.filter(
      target => target.isAlive && (assigned.get(target) ?? 0) < target.remainingHp
    );
    if (!candidates.length) break;
    const target = candidates[game.rngSystem.nextInt(candidates.length - 1)];
    assigned.set(target, (assigned.get(target) ?? 0) + 1);
  }

  for (const [target, damage] of assigned) {
    await target.takeDamage(source, new AbilityDamage(damage));
  }
};
