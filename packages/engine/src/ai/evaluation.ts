import type { Game } from '..';
import type { AnyCard } from '../card/entities/card.entity';
import type { MinionCard } from '../card/entities/minion.entity';
import type { BoardSpace } from '../board/board-space.entity';
import type { Player } from '../player/player.entity';
import { CARD_LOCATIONS } from '../card/card.enums';
import { isMinion } from '../card/card-utils';
import { CombatDamage } from '../utils/damage';
import { AI_SCORE, stats, vp } from './ai-score';

type BattlefieldZone =
  | typeof CARD_LOCATIONS.LEFT_BATTLEFIELD
  | typeof CARD_LOCATIONS.RIGHT_BATTLEFIELD;

const BATTLEFIELD_ZONES: BattlefieldZone[] = [
  CARD_LOCATIONS.LEFT_BATTLEFIELD,
  CARD_LOCATIONS.RIGHT_BATTLEFIELD
];

const getBattlefield = (player: Player, zone: BattlefieldZone) =>
  zone === CARD_LOCATIONS.LEFT_BATTLEFIELD
    ? player.boardSide.leftBattlefield
    : player.boardSide.rightBattlefield;

/**
 * Game clock
 */

const isLastTurn = (game: Game) =>
  game.turnSystem.elapsedTurns >= game.config.MAX_TURNS - 1;

// ratio of turns left after this one, from 1 on the first turn to 0 on the last
const getRemainingTurnsRatio = (game: Game) => {
  const turnsAfterThisOne = game.config.MAX_TURNS - 1 - game.turnSystem.elapsedTurns;
  return Math.max(0, turnsAfterThisOne) / Math.max(1, game.config.MAX_TURNS - 1);
};

/**
 * Battlefield value
 * every evaluator is expressed in AI_SCORE units, see ai-score.ts
 */

const BATTLEFIELD_WIN_VALUE = vp(1);
const DECISIVE_BATTLEFIELD_MULTIPLIER = 2;
// the most victory points a player can gain in a single turn
const MAX_VICTORY_POINTS_PER_TURN = 2;

/**
 * the worth of winning a battlefield, higher when the victory point race is about to be decided:
 * - winning it would win the game
 * - the opponent could win the game this turn
 * - it is the last turn
 */
export const getBattlefieldWinValue = (game: Game, player: Player) => {
  const toWin = game.config.VICTORY_POINTS_TO_WIN;
  const isDecisive =
    isLastTurn(game) ||
    player.victoryPoints + 1 >= toWin ||
    player.opponent.victoryPoints + MAX_VICTORY_POINTS_PER_TURN >= toWin;

  return isDecisive
    ? BATTLEFIELD_WIN_VALUE * DECISIVE_BATTLEFIELD_MULTIPLIER
    : BATTLEFIELD_WIN_VALUE;
};

// a hidden secret on the battlefield could punish attacking or scoring there
const ENEMY_SECRET_RISK_MODIFIER = 0.8;
const applySecretRisk = (player: Player, zone: BattlefieldZone, value: number) => {
  if (value <= 0) return value;
  const hasEnemySecret = !!getBattlefield(player.opponent, zone).secretCard;
  return hasEnemySecret ? value * ENEMY_SECRET_RISK_MODIFIER : value;
};

/**
 * Threat
 */

const EXHAUSTED_THREAT_MODIFIER = 0.5;
const IN_BASE_THREAT_MODIFIER = 0.75;
export const evaluateMinionThreatOnBoard = (game: Game, minion: MinionCard) => {
  if (!minion.isOnBoard) return 0;
  let value = stats(minion.atk + minion.commandment + minion.remainingHp);
  if (minion.isExhausted) {
    value *= EXHAUSTED_THREAT_MODIFIER;
  }
  if (minion.location === CARD_LOCATIONS.BASE) {
    value *= IN_BASE_THREAT_MODIFIER;
  }

  return value;
};

/**
 * Commandment projection
 */

const canScoreOnBattlefieldThisTurn = (minion: MinionCard, zone: BattlefieldZone) => {
  if (minion.isExhausted) return false;
  if (minion.location === zone) return true;
  return (
    minion.canMoveManually &&
    minion.potentialMoveTargets.some(space => space.position.zone === zone)
  );
};

// the opponent's hand is hidden: assume they can field one more point of commandment if they can still play a card
const HIDDEN_HAND_COMMANDMENT_ESTIMATE = 1;

/**
 * the commandment a player could still add from their hand this turn
 * the AI knows its own hand, but only uses public information for the opponent's
 */
const getHandCommandmentEstimate = (player: Player, perspective: Player) => {
  if (!player.equals(perspective)) {
    const canPlayACard = player.cardManager.hand.length > 0 && player.mana > 0;
    return canPlayACard ? HIDDEN_HAND_COMMANDMENT_ESTIMATE : 0;
  }

  // a minion played this turn still needs to be played, moved, then score: count only the best one
  const playableMinions = player.cardManager.hand.filter(
    (card): card is MinionCard => isMinion(card) && card.canPlay()
  );
  return Math.max(0, ...playableMinions.map(minion => minion.commandment));
};

/**
 * the commandment a player has on a battlefield, plus what it could still score there this turn
 * excluded minions are considered unable to score (destroyed or exhausted)
 */
const getPotentialCommandment = (
  player: Player,
  zone: BattlefieldZone,
  perspective: Player,
  excluded: MinionCard[] = []
) => {
  const current = getBattlefield(player, zone).commandmentScore;
  const fromBoard = player.minions
    .filter(
      m => !excluded.some(e => e.equals(m)) && canScoreOnBattlefieldThisTurn(m, zone)
    )
    .reduce((total, m) => total + m.commandment, 0);

  return current + fromBoard + getHandCommandmentEstimate(player, perspective);
};

/**
 * projected outcome of a battlefield if both players score everything they can this turn
 * 1: won, 0: draw, -1: lost
 */
const getProjectedBattlefieldOutcome = (
  player: Player,
  zone: BattlefieldZone,
  excluded: MinionCard[] = []
) => {
  const ally = getPotentialCommandment(player, zone, player, excluded);
  const enemy = getPotentialCommandment(player.opponent, zone, player, excluded);
  return Math.sign(ally - enemy);
};

/**
 * End of turn
 */

/**
 * the victory point swing if the turn ended right now, in battlefield value
 */
export const evaluateEndOfTurn = (game: Game, player: Player) => {
  const outcome = BATTLEFIELD_ZONES.reduce((total, zone) => {
    const battlefield = getBattlefield(player, zone);
    return (
      total +
      Math.sign(battlefield.commandmentScore - battlefield.opponentCommandmentScore)
    );
  }, 0);

  return outcome * getBattlefieldWinValue(game, player);
};

/**
 * passing ends the turn if the opponent just passed: it is then worth the end of turn outcome
 * otherwise it hands a free action to the opponent, which is the baseline every other move must beat
 */
export const evaluatePass = (game: Game, player: Player) => {
  if (!game.turnSystem.willPassEndTurn) return AI_SCORE.PASS;
  return evaluateEndOfTurn(game, player);
};

/**
 * Combat
 */

export type CombatPrediction = {
  damageToTarget: number;
  damageToAttacker: number;
  targetDies: boolean;
  attackerDies: boolean;
};

export type CombatPredictionOptions = {
  // pretends the target has this much more hp, to evaluate effects like heals before they happen
  targetHpBonus?: number;
};

/**
 * predicts the outcome of a combat without mutating the game state
 * assumes the defender always retaliates when allowed to
 */
export const predictCombat = (
  attacker: MinionCard,
  target: MinionCard,
  { targetHpBonus = 0 }: CombatPredictionOptions = {}
): CombatPrediction => {
  const targetHp = target.remainingHp + targetHpBonus;
  const attackerDamage = new CombatDamage(attacker, target).getFinalAmount(target);
  const canRetaliate =
    attacker.canBeRetaliatedBy(target) &&
    (!target.isExhausted || target.canRetaliateWhileExhausted(attacker));
  const retaliationDamage = canRetaliate
    ? new CombatDamage(target, attacker).getFinalAmount(attacker)
    : 0;

  const attackerFirst = attacker.shouldDealDamageFirst && !target.shouldDealDamageFirst;
  const defenderFirst = target.shouldDealDamageFirst && !attacker.shouldDealDamageFirst;

  let damageToTarget = attackerDamage;
  let damageToAttacker = retaliationDamage;
  if (attackerFirst && attackerDamage >= targetHp) {
    damageToAttacker = 0;
  }
  if (defenderFirst && retaliationDamage >= attacker.remainingHp) {
    damageToTarget = 0;
  }

  return {
    damageToTarget,
    damageToAttacker,
    targetDies: damageToTarget >= targetHp,
    attackerDies: damageToAttacker >= attacker.remainingHp
  };
};

// a trade is only worth it if the target is clearly more threatening than the attacker
const TRADE_THREAT_RATIO = 1.2;
// damage persists until a minion leaves the board: chip damage is worth more early in the game
const CHIP_DAMAGE_BASE_VALUE_MODIFIER = 0.3;
const CHIP_DAMAGE_REMAINING_TURNS_VALUE_MODIFIER = 0.4;
// per point of damage taken
const DAMAGE_TAKEN_PENALTY = stats(0.5);

const evaluateCombatTrade = (game: Game, attacker: MinionCard, target: MinionCard) => {
  const prediction = predictCombat(attacker, target);
  const attackerThreat = evaluateMinionThreatOnBoard(game, attacker);
  const targetThreat = evaluateMinionThreatOnBoard(game, target);

  if (prediction.attackerDies) {
    if (!prediction.targetDies) return -attackerThreat;
    if (targetThreat <= attackerThreat * TRADE_THREAT_RATIO) {
      return -attackerThreat;
    }
    return targetThreat - attackerThreat;
  }

  const damageTakenPenalty = prediction.damageToAttacker * DAMAGE_TAKEN_PENALTY;
  if (prediction.targetDies) {
    return targetThreat - damageTakenPenalty;
  }

  const chipModifier =
    CHIP_DAMAGE_BASE_VALUE_MODIFIER +
    CHIP_DAMAGE_REMAINING_TURNS_VALUE_MODIFIER * getRemainingTurnsRatio(game);
  const chipValue =
    (prediction.damageToTarget / target.remainingHp) * targetThreat * chipModifier;
  return chipValue - damageTakenPenalty;
};

/**
 * how an attack changes the projected outcome of the battlefield it happens on
 * the attacker is exhausted (or destroyed) afterwards so it cannot score anymore, and a destroyed target cannot either
 */
const evaluateAttackBattlefieldSwing = (
  game: Game,
  attacker: MinionCard,
  target: MinionCard
) => {
  const zone = attacker.battlefield?.zone;
  if (!zone) return 0;

  const prediction = predictCombat(attacker, target);
  const removedAfterAttack = prediction.targetDies ? [attacker, target] : [attacker];

  const before = getProjectedBattlefieldOutcome(attacker.player, zone);
  const after = getProjectedBattlefieldOutcome(attacker.player, zone, removedAfterAttack);

  return (after - before) * getBattlefieldWinValue(game, attacker.player);
};

/**
 * looks for attacks that would destroy the minion with the highest threat
 * should not attack a minion with a similar or lower threat if it will suicide in the process
 * favors taking the least damage in return
 * also accounts for how the attack changes who wins the battlefield
 */
export const evaluateMinionThreatForAttack = (
  game: Game,
  attacker: MinionCard,
  target: MinionCard
) => {
  const value =
    evaluateCombatTrade(game, attacker, target) +
    evaluateAttackBattlefieldSwing(game, attacker, target);

  const zone = attacker.battlefield?.zone;
  return zone ? applySecretRisk(attacker.player, zone, value) : value;
};

/**
 * Cards in hand
 */

// favors the most expensive card among equally efficient ones, so the biggest card of a combo is played first
const MANA_COST_TIE_BREAK = 0.01;

/**
 * evaluates if playing the card is the most efficient use of the player's mana
 * taking into account combination of multiple playable cards
 * returns the ratio of mana that would be spent this turn by playing this card
 * followed by the best combination of other playable cards (0 to 1), meant to be used as a multiplier
 */
export const evaluateManaEfficiency = (game: Game, card: AnyCard) => {
  const availableMana = card.player.mana;
  if (availableMana <= 0) return 1;

  const otherPlayableCards = card.player.cardManager.hand.filter(
    c => !c.equals(card) && c.canPlay()
  );

  const remainingMana = availableMana - card.manaCost;
  // subset sum: which amounts of mana can be spent exactly with the other cards
  const reachable = new Set<number>([0]);
  for (const other of otherPlayableCards) {
    for (const amount of [...reachable]) {
      const total = amount + other.manaCost;
      if (total <= remainingMana) reachable.add(total);
    }
  }
  const bestComboCost = Math.max(...reachable);

  return (
    (card.manaCost + bestComboCost) / availableMana + card.manaCost * MANA_COST_TIE_BREAK
  );
};

/**
 * the worth of playing a card: its own value, scaled by how efficiently it uses the player's mana
 */
export const evaluateCardValueInHand = (game: Game, card: AnyCard, cardValue: number) =>
  cardValue * evaluateManaEfficiency(game, card);

/**
 * a minion is worth the threat it will have on board
 */
export const evaluateMinionValueInHand = (game: Game, minion: MinionCard) =>
  evaluateCardValueInHand(game, minion, evaluateMinionThreatOnBoard(game, minion));

/**
 * Scoring
 */

const CONTESTED_SCORING_VALUE_MODIFIER = 0.5;
const SECURED_SCORING_VALUE_MODIFIER = 0.25;

type ScoringOutcome = 'secured' | 'decisive' | 'contested';

/**
 * what scoring with a minion would do on a battlefield, whether it is already there or not
 * - secured: the battlefield is won no matter what the opponent does
 * - decisive: this minion's commandment is what lets the player outscore the opponent
 * - contested: the battlefield cannot be won this turn
 */
const getScoringOutcome = (minion: MinionCard, zone: BattlefieldZone): ScoringOutcome => {
  const player = minion.player;
  const current = getBattlefield(player, zone).commandmentScore;
  const allyPotential = getPotentialCommandment(player, zone, player, [minion]);
  const opponentPotential = getPotentialCommandment(player.opponent, zone, player);

  if (current > opponentPotential) return 'secured';
  if (allyPotential + minion.commandment > opponentPotential) return 'decisive';
  return 'contested';
};

const evaluateScoringOnBattlefield = (
  game: Game,
  minion: MinionCard,
  zone: BattlefieldZone
) => {
  const outcome = getScoringOutcome(minion, zone);
  const value =
    outcome === 'decisive'
      ? getBattlefieldWinValue(game, minion.player)
      : outcome === 'secured'
        ? stats(minion.commandment) * SECURED_SCORING_VALUE_MODIFIER
        : // the battlefield cannot be secured this turn but scoring still pressures the opponent
          stats(minion.commandment) * CONTESTED_SCORING_VALUE_MODIFIER;

  return applySecretRisk(minion.player, zone, value);
};

/**
 * evaluates the scoring reward for a minion on the battlefield
 * looks at remaining minion on board who are on the same battlefield, or who can move to this battlefield and score,
 * and this cards and their total commandment is higher than the total commandment the opponent could have
 */
export const evaluateMinionScoringReward = (game: Game, minion: MinionCard) => {
  if (!minion.battlefield) return 0;

  return evaluateScoringOnBattlefield(game, minion, minion.battlefield.zone);
};

/**
 * Movement
 */

const isThreatenedOnBattlefield = (
  minion: MinionCard,
  zone: BattlefieldZone,
  hpBonus = 0
) =>
  minion.player.enemyMinions.some(
    enemy =>
      enemy.location === zone &&
      !enemy.isExhausted &&
      minion.canBeAttacked(enemy) &&
      predictCombat(enemy, minion, { targetHpBonus: hpBonus }).targetDies
  );

const getBestKillOnBattlefield = (
  game: Game,
  minion: MinionCard,
  zone: BattlefieldZone
) => {
  const values = minion.player.enemyMinions
    .filter(
      enemy =>
        enemy.location === zone &&
        enemy.canBeAttacked(minion) &&
        predictCombat(minion, enemy).targetDies
    )
    .map(enemy => evaluateCombatTrade(game, minion, enemy));

  return Math.max(0, ...values);
};

const canWinByScoringOnBattlefield = (minion: MinionCard, zone: BattlefieldZone) =>
  getScoringOutcome(minion, zone) === 'decisive';

// moving then acting takes two actions, so the reward is worth less than acting right away
const MOVE_REWARD_MODIFIER = 0.75;
const NO_MOVE_INCENTIVE_VALUE = vp(-0.1);

/**
 * evaluates the reward for moving a minion to a specific space on the board
 * if a minion would get destroyed by an enemy attack, it should look to retreat to base unless
 *  - it can attack and destroy another minion here
 *  - it can score, and by doing so would win on score on this battlefield
 *  if it is in base, it should try to move to the more advantageous battlefield
 *  - scoring on the battlefield would turn the tide in favor of the player
 *  - there is an opportunity to destroy an enemy minion by attacking
 *  - if there are no immediate incentive to move, stay in base: it is a more flexible position
 *  - when moving hands the initiative to the opponent, avoid moving where an enemy could destroy the minion first
 */
export const evaluateMinionMovementReward = (
  game: Game,
  minion: MinionCard,
  space: BoardSpace
) => {
  const destination = space.position.zone;
  const threat = evaluateMinionThreatOnBoard(game, minion);

  if (destination === CARD_LOCATIONS.BASE) {
    const currentZone = minion.battlefield?.zone;
    if (!currentZone) return NO_MOVE_INCENTIVE_VALUE;
    if (!isThreatenedOnBattlefield(minion, currentZone)) return NO_MOVE_INCENTIVE_VALUE;

    const shouldHoldGround =
      getBestKillOnBattlefield(game, minion, currentZone) > 0 ||
      canWinByScoringOnBattlefield(minion, currentZone);
    if (shouldHoldGround) return NO_MOVE_INCENTIVE_VALUE;

    return threat;
  }

  const danger =
    minion.shouldSwitchInitiativeAfterMovingManually &&
    isThreatenedOnBattlefield(minion, destination)
      ? threat
      : 0;

  const scoringReward = canWinByScoringOnBattlefield(minion, destination)
    ? getBattlefieldWinValue(game, minion.player)
    : 0;
  const killReward = getBestKillOnBattlefield(game, minion, destination);
  const reward = applySecretRisk(
    minion.player,
    destination,
    Math.max(scoringReward, killReward)
  );
  if (reward <= 0) return NO_MOVE_INCENTIVE_VALUE - danger;

  return reward * MOVE_REWARD_MODIFIER - danger;
};

/**
 * Healing
 */

/**
 * the worth for a player of healing a minion:
 * - the hp actually restored (healing an undamaged minion is worthless)
 * - plus the minion's threat if the heal takes it out of lethal range of an enemy attack
 * healing an enemy minion is worth the opposite
 */
export const evaluateHeal = (
  game: Game,
  healer: Player,
  target: MinionCard,
  amount: number
) => {
  const restoredHp = Math.min(amount, target.maxHp - target.remainingHp);
  if (restoredHp <= 0) return 0;

  let value = stats(restoredHp);
  const zone = target.battlefield?.zone;
  if (
    zone &&
    isThreatenedOnBattlefield(target, zone) &&
    !isThreatenedOnBattlefield(target, zone, restoredHp)
  ) {
    value += evaluateMinionThreatOnBoard(game, target);
  }

  return target.player.equals(healer) ? value : -value;
};

/**
 * the worth of the best heal a player could make right now, 0 if no heal is worth making
 */
export const evaluateBestHeal = (game: Game, healer: Player, amount: number) => {
  const values = game.cardSystem
    .getAllCardsInPlay()
    .filter(isMinion)
    .map(minion => evaluateHeal(game, healer, minion, amount));

  return Math.max(0, ...values);
};
