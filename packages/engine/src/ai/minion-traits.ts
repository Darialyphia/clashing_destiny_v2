import type { BoardSpace } from '../board/board-space.entity';
import { isMinion } from '../card/card-utils';
import { CARD_LOCATIONS } from '../card/card.enums';
import type { AnyCard } from '../card/entities/card.entity';
import type { MinionCard } from '../card/entities/minion.entity';
import type { Game } from '../game/game';
import type { Player } from '../player/player.entity';
import { AIEvaluationInterceptorMixin } from './ai-evaluation-interceptor.mixin';
import {
  BATTLEFIELD_ZONES,
  canStillAct,
  evaluateAoeDamage,
  evaluateRecurringEffect,
  evaluateStatBuff,
  evaluateWastedEffect,
  getBattlefield,
  isThreatenedOnBattlefield,
  predictCombat,
  type BattlefieldZone,
  type StatsBuff
} from './evaluation';
import type { MinionTrait } from './hint-personas';
import { evaluateBestTarget, type CardTargeting } from './targeting';
import { PLAY_TIMING } from './play-plan';
import { AbilityDamage } from '../utils/damage';

/**
 * traits shared by minions with similar effects
 * a minion with a one-off effect inlines its trait in its blueprint instead
 */

export type MinionTargeting<T extends AnyCard = MinionCard> = CardTargeting<
  MinionCard,
  T
>;

type Location = 'base' | 'battlefield' | 'both';

const isBattlefieldZone = (zone: string | null | undefined): zone is BattlefieldZone =>
  BATTLEFIELD_ZONES.includes(zone as BattlefieldZone);

const isInLocation = (zone: string | null | undefined, location: Location) => {
  if (location === 'both') return true;
  if (location === 'base') return zone === CARD_LOCATIONS.BASE;
  return isBattlefieldZone(zone);
};

/**
 * the enemy minion that would be in front of a minion standing on a space
 */
export const getEnemyInFront = (card: MinionCard, space: BoardSpace) => {
  const inFront = space.inFront?.card;
  return inFront && isMinion(inFront) && inFront.isEnemy(card) ? inFront : null;
};

/**
 * the minions of a player on a battlefield
 */
export const getMinionsAt = (player: Player, zone: BattlefieldZone) =>
  player.minions.filter(minion => minion.location === zone);

/**
 * On Enter: playing the minion is also worth its effect
 * an effect worth nothing now is wasted: the minion is worth less than its stats, and is played after the other cards
 * of the turn, which may give it something to do
 */
export const onEnterTrait = (
  evaluate: (game: Game, card: MinionCard) => number
): MinionTrait => ({
  shouldPlay: (game, card, base) => {
    const value = evaluate(game, card);
    return value > 0 ? base + value : base + value - evaluateWastedEffect(card);
  },
  getPlayTiming: (game, card, base) =>
    evaluate(game, card) > 0 ? base : Math.min(base, PLAY_TIMING.LATE)
});

/**
 * On Enter whose effect depends on where the minion is summoned (its neighbours...):
 * each space is also worth the effect there, and playing the minion the effect at its best space
 */
export const onEnterAtSpaceTrait = (
  evaluate: (game: Game, card: MinionCard, space: BoardSpace) => number
): MinionTrait => ({
  ...onEnterTrait((game, card) =>
    Math.max(
      0,
      ...card.potentialSummonPositions.map(space => evaluate(game, card, space))
    )
  ),
  shouldSummonAt: (game, card, space, base) => base + evaluate(game, card, space)
});

/**
 * On Enter with a single target: worth the effect on its best target
 * pair it with pickTarget on the effect's target selection
 * an optional effect is never worth less than nothing: the player can decline it
 */
export const onEnterTargetTrait = <T extends AnyCard>(
  targeting: MinionTargeting<T>,
  { optional = false }: { optional?: boolean } = {}
): MinionTrait =>
  onEnterTrait((game, card) => {
    const value = evaluateBestTarget(game, card, targeting);
    return optional ? Math.max(0, value) : value;
  });

/**
 * On Move: moving is also worth its effect
 * from and to mirror the OnMoveModifier's fromlocation and location options
 */
export const onMoveTrait = (
  evaluate: (game: Game, card: MinionCard, space: BoardSpace) => number,
  { from = 'both', to = 'both' }: { from?: Location; to?: Location } = {}
): MinionTrait => ({
  shouldMove: (game, card, space, base) => {
    const triggers =
      isInLocation(card.location, from) && isInLocation(space.position.zone, to);
    return triggers ? base + evaluate(game, card, space) : base;
  }
});

/**
 * On Engage: moving from the base to a battlefield is also worth its effect
 */
export const onEngageTrait = (
  evaluate: (game: Game, card: MinionCard, space: BoardSpace) => number
) => onMoveTrait(evaluate, { from: 'base', to: 'battlefield' });

/**
 * On Kill: an attack that destroys its target is also worth the effect
 */
export const onKillTrait = (
  evaluate: (game: Game, card: MinionCard, target: MinionCard) => number
): MinionTrait => ({
  shouldAttack: (game, card, target, base) =>
    predictCombat(card, target).targetDies ? base + evaluate(game, card, target) : base
});

/**
 * Channel: the effect happens at the end of the turn if the minion is still ready
 * - attacking or scoring exhausts the minion: it gives up the effect this turn
 * - moving where the Channel is active, or away from it, gains or loses it
 * - playing the minion is also worth the effect, which it repeats every turn it stays ready
 * where mirrors the location the Channel is restricted to, if any
 */
export const channelTrait = (
  evaluate: (game: Game, card: MinionCard) => number,
  { where = 'both' }: { where?: Location } = {}
): MinionTrait => {
  const channelValue = (game: Game, card: MinionCard) =>
    Math.max(0, evaluate(game, card));
  const giveUpChannel = (game: Game, card: MinionCard, base: number) =>
    !card.isExhausted && isInLocation(card.location, where)
      ? base - channelValue(game, card)
      : base;

  return {
    shouldPlay: (game, card, base) => base + channelValue(game, card),
    // it channels every turn it stays ready where its Channel is active
    getAbilityThreat: (game, card, base) =>
      isInLocation(card.location, where)
        ? base + evaluateRecurringEffect(game, channelValue(game, card))
        : base,
    shouldAttack: (game, card, _target, base) => giveUpChannel(game, card, base),
    shouldScore: (game, card, base) => giveUpChannel(game, card, base),
    shouldMove: (game, card, space, base) => {
      const isActive = isInLocation(card.location, where);
      const willBeActive = isInLocation(space.position.zone, where);
      if (isActive === willBeActive) return base;
      return willBeActive
        ? base + channelValue(game, card)
        : base - channelValue(game, card);
    }
  };
};

/**
 * how many other allies of a minion the opponent could destroy by attacking this turn
 * each ready enemy attacks once: it cannot destroy more than one
 */
export const countAlliesAtRisk = (card: MinionCard) =>
  BATTLEFIELD_ZONES.reduce((total, zone) => {
    const threatened = getMinionsAt(card.player, zone).filter(
      ally => !ally.equals(card) && isThreatenedOnBattlefield(ally, zone)
    );
    const attackers = getMinionsAt(card.player.opponent, zone).filter(canStillAct);
    return total + Math.min(threatened.length, attackers.length);
  }, 0);

/**
 * Zeal X: the effect is active while the minion is on a battlefield where its owner has at least X influence
 * - scoring that brings the battlefield to X gains it
 * - moving to a battlefield at X or more gains it, leaving one loses it
 * evaluate receives the battlefield the minion is zealed at
 * an effect triggered when gaining Zeal is not lost by leaving: set lostOnLeave to false
 */
export const zealTrait = (
  amount: number,
  evaluate: (game: Game, card: MinionCard, zone: BattlefieldZone) => number,
  { lostOnLeave = true }: { lostOnLeave?: boolean } = {}
): MinionTrait => {
  const hasZealAt = (
    card: MinionCard,
    zone: string | null | undefined,
    bonus = 0
  ): zone is BattlefieldZone =>
    isBattlefieldZone(zone) &&
    getBattlefield(card.player, zone).commandmentScore + bonus >= amount;

  return {
    shouldScore: (game, card, base) => {
      const zone = card.location;
      if (hasZealAt(card, zone)) return base;
      return hasZealAt(card, zone, card.commandment)
        ? base + evaluate(game, card, zone)
        : base;
    },
    shouldMove: (game, card, space, base) => {
      const from = card.location;
      const to = space.position.zone;
      if (hasZealAt(card, to)) {
        return hasZealAt(card, from) ? base : base + evaluate(game, card, to);
      }
      return lostOnLeave && hasZealAt(card, from)
        ? base - evaluate(game, card, from)
        : base;
    }
  };
};

/**
 * the minions affected by an aura on a battlefield, the minion giving it excluded
 */
const getAuraTargets = (
  card: MinionCard,
  zone: BattlefieldZone,
  affects: 'allies' | 'enemies'
) =>
  getMinionsAt(affects === 'allies' ? card.player : card.player.opponent, zone).filter(
    minion => !minion.equals(card)
  );

/**
 * an aura giving stats to the allies or enemies on the minion's battlefield
 * moving brings the aura to the minions at the destination, and takes it away from those it leaves
 */
export const statAuraTrait = (
  buff: StatsBuff,
  affects: 'allies' | 'enemies'
): MinionTrait => {
  const evaluateAuraAt = (
    game: Game,
    card: MinionCard,
    zone: string | null | undefined
  ) => {
    if (!isBattlefieldZone(zone)) return 0;
    return getAuraTargets(card, zone, affects).reduce(
      (total, minion) => total + evaluateStatBuff(game, card.player, minion, buff),
      0
    );
  };

  return {
    shouldMove: (game, card, space, base) =>
      base +
      evaluateAuraAt(game, card, space.position.zone) -
      evaluateAuraAt(game, card, card.location),
    // destroying it takes the aura away
    getAbilityThreat: (game, card, base) =>
      base + evaluateAuraAt(game, card, card.location)
  };
};

/**
 * On Destroyed: destroying the minion is also worth the effect it triggers
 * add the returned mixin to the On Destroyed modifier
 * evaluate returns the worth of the effect for the player the evaluation is made for
 */
export const onDestroyedEvaluation = (
  game: Game,
  card: MinionCard,
  evaluate: (player: Player) => number
) => {
  // an effect destroying minions evaluates their destruction in turn:
  // two such minions facing each other would evaluate each other forever
  let isEvaluating = false;

  return new AIEvaluationInterceptorMixin<'destroy', MinionCard>(game, {
    key: 'destroy',
    interceptor: (value, { player, target }) => {
      if (isEvaluating || !target.equals(card)) return value;
      isEvaluating = true;
      try {
        return value + evaluate(player);
      } finally {
        isEvaluating = false;
      }
    }
  });
};

/**
 * the best worth of an effect whose target the card's owner picks, for the player the evaluation is made for
 * values are for that player: the owner picks the highest, and for the opponent that is the lowest
 */
export const getOwnerBestValue = (card: MinionCard, player: Player, values: number[]) =>
  card.player.equals(player) ? Math.max(0, ...values) : Math.min(0, ...values);

export const cleaveTrait = (amount: number): MinionTrait => ({
  // Cleave hits every other enemy on its battlefield
  shouldAttack: (game, card, target, base) => {
    const others = card.player.enemyMinions.filter(
      enemy => enemy.location === card.location && !enemy.equals(target)
    );
    return (
      base + evaluateAoeDamage(game, card.player, () => new AbilityDamage(amount), others)
    );
  }
});
