import type { Game } from '..';
import type { AnyCard } from '../card/entities/card.entity';
import type { MinionCard } from '../card/entities/minion.entity';
import type { DoubleAttackModifier } from '../modifier/modifiers/double-attack.modifier';
import type { BoardSpace } from '../board/board-space.entity';
import type { Player } from '../player/player.entity';
import { CARD_LOCATIONS } from '../card/card.enums';
import { KEYWORDS } from '../card/card-keywords';
import { isMinion } from '../card/card-utils';
import { CombatDamage, type Damage } from '../utils/damage';
import { AI_SCORE, stats, vp } from './ai-score';

export type BattlefieldZone =
  | typeof CARD_LOCATIONS.LEFT_BATTLEFIELD
  | typeof CARD_LOCATIONS.RIGHT_BATTLEFIELD;

export const BATTLEFIELD_ZONES: BattlefieldZone[] = [
  CARD_LOCATIONS.LEFT_BATTLEFIELD,
  CARD_LOCATIONS.RIGHT_BATTLEFIELD
];

export const getBattlefield = (player: Player, zone: BattlefieldZone) =>
  zone === CARD_LOCATIONS.LEFT_BATTLEFIELD
    ? player.boardSide.leftBattlefield
    : player.boardSide.rightBattlefield;

/**
 * Game clock
 */

export const isLastTurn = (game: Game) =>
  game.turnSystem.elapsedTurns >= game.config.MAX_TURNS - 1;

// ratio of turns left after this one, from 1 on the first turn to 0 on the last
// the turns left to play, this one included
const getTurnsLeft = (game: Game) =>
  Math.max(1, game.config.MAX_TURNS - game.turnSystem.elapsedTurns);

// an effect repeating every turn counts for this turn and the next: past that, the minion is likely gone
const RECURRING_EFFECT_TURNS = 2;

/**
 * the worth of an effect that repeats every turn the minion stays on the board, from what it is worth in one turn
 */
export const evaluateRecurringEffect = (game: Game, perTurn: number) =>
  perTurn * Math.min(RECURRING_EFFECT_TURNS, getTurnsLeft(game));

const getRemainingTurnsRatio = (game: Game) => {
  const turnsAfterThisOne = game.config.MAX_TURNS - 1 - game.turnSystem.elapsedTurns;
  return Math.max(0, turnsAfterThisOne) / Math.max(1, game.config.MAX_TURNS - 1);
};

/**
 * Perspective
 */

/**
 * turns a value computed for a card's owner into the value for the player the evaluation is made for
 * what is good for one player is as bad for the other
 */
export const fromPerspectiveOf = (owner: Player, perspective: Player, value: number) =>
  owner.equals(perspective) ? value : -value;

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

export const isStunned = (minion: MinionCard) =>
  minion.modifiers.has(KEYWORDS.STUNNED.id);

// whether a minion can still attack, score or move by itself this turn
export const canStillAct = (minion: MinionCard) =>
  !minion.isExhausted && !isStunned(minion);

// how much of its stats a minion can bring to bear right now
const getThreatModifier = (minion: MinionCard) => {
  let modifier = 1;
  if (!canStillAct(minion)) {
    modifier *= EXHAUSTED_THREAT_MODIFIER;
  }
  if (minion.location === CARD_LOCATIONS.BASE) {
    modifier *= IN_BASE_THREAT_MODIFIER;
  }
  return modifier;
};

// how often a minion with Backstab finds an exhausted enemy to hit: every minion that scored is one
const BACKSTAB_TARGET_CHANCE = 0.5;

// banished at the end of the turn
export const isEphemeral = (minion: MinionCard) =>
  minion.modifiers.has(KEYWORDS.EPHEMERAL.id);

export const getBackstab = (minion: MinionCard) =>
  minion.modifiers.get(KEYWORDS.BACKSTAB.id)?.stacks ?? 0;

// from any source: its own, an aura, an effect lasting the turn...
export const hasOverwhelm = (minion: MinionCard) =>
  minion.keywordManager.keywords.includes(KEYWORDS.OVERWHELM);

const getDoubleAttack = (minion: MinionCard) =>
  minion.modifiers.get(KEYWORDS.DOUBLE_ATTACK.id) as DoubleAttackModifier | undefined;

/**
 * whether the minion's next attack readies it (Double Attack, not used yet this turn)
 */
export const willReadyAfterAttack = (minion: MinionCard) => {
  const doubleAttack = getDoubleAttack(minion);
  return !!doubleAttack && !doubleAttack.hasAttackedThisTurn;
};

/**
 * what a minion threatens on top of its stats: Backstab, and the effects of its abilities (see getAbilityThreat)
 */
const getAbilityThreat = (game: Game, minion: MinionCard) =>
  stats(getBackstab(minion)) * BACKSTAB_TARGET_CHANCE +
  minion.blueprint.aiHints.getAbilityThreat(game, minion);

/**
 * what a minion on the board threatens: its stats, as much as it can bring them to bear right now,
 * and what its abilities will do if it stays
 */
export const evaluateMinionThreatOnBoard = (game: Game, minion: MinionCard) => {
  if (!minion.isOnBoard) return 0;
  // banished at the end of the turn: once exhausted, it has nothing left to do
  if (isEphemeral(minion) && minion.isExhausted) return 0;
  return (
    stats(minion.atk + minion.commandment + minion.remainingHp) *
      getThreatModifier(minion) +
    getAbilityThreat(game, minion)
  );
};

/**
 * Stat buffs
 */

export type StatsBuff = { cmd?: number; atk?: number; hp?: number };

// a buff that only lasts this turn is worth less than a permanent one
const TEMPORARY_BUFF_VALUE_MODIFIER = 0.5;

/**
 * the worth for a player of a minion's stats changing: the threat it gains, or loses for a debuff
 */
export const evaluateStatBuff = (
  game: Game,
  player: Player,
  minion: MinionCard,
  { cmd = 0, atk = 0, hp = 0 }: StatsBuff,
  { thisTurnOnly = false }: { thisTurnOnly?: boolean } = {}
) => {
  if (!minion.isOnBoard) return 0;
  const value =
    stats(cmd + atk + hp) *
    getThreatModifier(minion) *
    (thisTurnOnly ? TEMPORARY_BUFF_VALUE_MODIFIER : 1);
  return fromPerspectiveOf(minion.player, player, value);
};

/**
 * Destruction
 */

/**
 * the worth for a player of a minion being destroyed: its threat, gained for its opponent and lost for its owner
 * cards in play can adjust it through the 'destroy' AI evaluation (On Destroyed effects...)
 */
export const evaluateDestroy = (game: Game, player: Player, target: MinionCard) =>
  game.aiEvaluation.evaluate(
    'destroy',
    fromPerspectiveOf(
      target.player.opponent,
      player,
      evaluateMinionThreatOnBoard(game, target)
    ),
    { player, target }
  );

/**
 * Exhaustion
 */

/**
 * the worth for a player of a minion being exhausted or stunned: the threat it loses by being unable to act this turn
 */
export const evaluateExhaust = (game: Game, player: Player, minion: MinionCard) => {
  if (!canStillAct(minion)) return 0;
  const lostThreat =
    evaluateMinionThreatOnBoard(game, minion) * (1 - EXHAUSTED_THREAT_MODIFIER);
  return fromPerspectiveOf(minion.player.opponent, player, lostThreat);
};

/**
 * the worth for a player of a minion being Stunned
 * its controller pays to remove the stun when that is the cheaper way out, if they have the mana for it
 * cards in play can adjust it through the 'stun' AI evaluation (effects triggered by a stun...)
 */
export const evaluateStun = (
  game: Game,
  player: Player,
  target: MinionCard,
  amount: number
) => {
  if (isStunned(target)) return 0;

  const lostThreat = evaluateExhaust(game, player, target);
  const manaPaid = evaluateManaGained(target.player.opponent, player, amount);
  const isPayingBetter =
    target.player.mana >= amount && Math.abs(manaPaid) < Math.abs(lostThreat);

  return game.aiEvaluation.evaluate('stun', isPayingBetter ? manaPaid : lostThreat, {
    player,
    target
  });
};

/**
 * the worth for the controller of a Stunned minion of paying to remove the stun: the threat it gets back
 * the mana only counts if it takes a card in hand out of reach: it is lost at the end of the turn otherwise
 */
export const evaluateStunRemoval = (game: Game, minion: MinionCard, amount: number) => {
  // it has nothing left to do this turn, or nothing to do it with
  if (minion.isExhausted || minion.atk + minion.commandment <= 0) return 0;

  const { player } = minion;
  const isManaNeeded =
    game.config.SHOULD_PAY_MANA &&
    player.cardManager.hand.some(
      card => card.manaCost <= player.mana && card.manaCost > player.mana - amount
    );
  const stunnedThreat = evaluateMinionThreatOnBoard(game, minion);
  const regainedThreat = stunnedThreat / EXHAUSTED_THREAT_MODIFIER - stunnedThreat;
  return regainedThreat - (isManaNeeded ? evaluateManaGained(player, player, amount) : 0);
};

/**
 * the worth for a player of readying an exhausted minion: the threat it gets back by being able to act this turn
 */
export const evaluateReady = (game: Game, player: Player, minion: MinionCard) => {
  if (!minion.isExhausted || isStunned(minion)) return 0;
  const exhaustedThreat = evaluateMinionThreatOnBoard(game, minion);
  const regainedThreat = exhaustedThreat / EXHAUSTED_THREAT_MODIFIER - exhaustedThreat;
  return fromPerspectiveOf(minion.player, player, regainedThreat);
};

/**
 * Cards
 */

// a card is a future play: worth a few stat points
const CARD_VALUE = stats(3);

/**
 * the worth for a player of a card being added to a hand (drawn, reserved...)
 */
export const evaluateCardsGained = (owner: Player, player: Player, count = 1) =>
  fromPerspectiveOf(owner, player, count * CARD_VALUE);

// a better next draw, not one more card
const PREDICT_VALUE_MODIFIER = 0.25;

/**
 * the worth for a player of a player predicting
 */
export const evaluatePredict = (owner: Player, player: Player) =>
  owner.cardManager.mainDeck.remaining > 0
    ? evaluateCardsGained(owner, player) * PREDICT_VALUE_MODIFIER
    : 0;

/**
 * Mana
 */

// a mana buys about two stat points: a 2 mana minion has around 5 stats, a 7 mana one around 13
const MANA_VALUE = stats(2);

/**
 * the worth for a player of mana being gained (or of a cost being reduced) by a player
 */
export const evaluateManaGained = (owner: Player, player: Player, amount: number) =>
  fromPerspectiveOf(owner, player, amount * MANA_VALUE);

/**
 * the worth for a player of a minion gaining Burn: the mana its owner has to pay to score with it
 */
export const evaluateBurn = (player: Player, target: MinionCard, stacks: number) =>
  evaluateManaGained(target.player.opponent, player, stacks) * getThreatModifier(target);

/**
 * Summons
 */

/**
 * the worth for a player of a minion being summoned in its owner's base: its threat there
 */
export const evaluateMinionSummoned = (
  owner: Player,
  player: Player,
  minion: { atk: number; commandment: number; maxHp: number },
  {
    thisTurnOnly = false,
    exhausted = false
  }: { thisTurnOnly?: boolean; exhausted?: boolean } = {}
) =>
  fromPerspectiveOf(
    owner,
    player,
    stats(minion.atk + minion.commandment + minion.maxHp) *
      IN_BASE_THREAT_MODIFIER *
      (thisTurnOnly ? TEMPORARY_BUFF_VALUE_MODIFIER : 1) *
      (exhausted ? EXHAUSTED_THREAT_MODIFIER : 1)
  );

/**
 * the worth for a player of a minion being transformed into another one: the change in what it threatens
 * the new minion is not Stunned, and it is as ready as the one it replaces unless it is readied
 * it is not destroyed: its On Destroyed effects do not count
 */
export const evaluateTransform = (
  game: Game,
  player: Player,
  target: MinionCard,
  into: { atk: number; commandment: number; maxHp: number },
  { ready = false }: { ready?: boolean } = {}
) => {
  if (!target.isOnBoard) return 0;
  const transformedThreat =
    stats(into.atk + into.commandment + into.maxHp) *
    (target.isExhausted && !ready ? EXHAUSTED_THREAT_MODIFIER : 1) *
    (target.location === CARD_LOCATIONS.BASE ? IN_BASE_THREAT_MODIFIER : 1);
  return fromPerspectiveOf(
    target.player,
    player,
    transformedThreat - evaluateMinionThreatOnBoard(game, target)
  );
};

/**
 * Commandment projection
 */

export const canScoreOnBattlefieldThisTurn = (
  minion: MinionCard,
  zone: BattlefieldZone
) => {
  if (!canStillAct(minion)) return false;
  // readied by Double Attack: it can attack again, but not score
  if (getDoubleAttack(minion)?.hasAttackedThisTurn) return false;
  if (minion.location === zone) return true;
  return (
    minion.canMoveManually &&
    minion.potentialMoveTargets.some(space => space.position.zone === zone)
  );
};

/**
 * the commandment a minion would score with at a battlefield, on the board or still in hand
 * cards in play can adjust it through the 'commandment' AI evaluation (locations changing the commandment of minions there...)
 */
export const getCommandmentAt = (
  game: Game,
  perspective: Player,
  minion: MinionCard,
  zone: BattlefieldZone
) =>
  game.aiEvaluation.evaluate('commandment', minion.commandment, {
    player: perspective,
    minion,
    zone
  });

/**
 * the share of a minion's commandment expected on a battlefield this turn: a minion scores only once,
 * so it cannot count in full on both battlefields
 * - all of it on the battlefield it stands on, and none elsewhere: moving away and scoring takes two actions
 * - from the base, an even split between the battlefields it can reach and score on
 */
const getScoringShare = (minion: MinionCard, zone: BattlefieldZone) => {
  if (!canScoreOnBattlefieldThisTurn(minion, zone)) return 0;
  if (minion.location === zone) return 1;
  if (minion.battlefield) return 0;
  const reachable = BATTLEFIELD_ZONES.filter(battlefield =>
    canScoreOnBattlefieldThisTurn(minion, battlefield)
  );
  return 1 / reachable.length;
};

// the opponent's hand is hidden: if they can still play a card, they may field one more point of commandment
const HIDDEN_HAND_COMMANDMENT_ESTIMATE = 1;
// how likely the AI assumes it is that they do
const HIDDEN_HAND_COMMANDMENT_CHANCE = 0.5;

/**
 * the commandment a player could still add from their hand this turn
 * the AI knows its own hand, but only uses public information for the opponent's:
 * it counts the hidden commandment only when told to assume the opponent has it
 */
const getHandCommandmentEstimate = (
  game: Game,
  player: Player,
  zone: BattlefieldZone,
  perspective: Player,
  assumeHiddenCommandment: boolean,
  // a minion in hand whose own commandment is evaluated separately
  excluded: MinionCard[]
) => {
  if (!player.equals(perspective)) {
    const canPlayACard = player.cardManager.hand.length > 0 && player.mana > 0;
    return assumeHiddenCommandment && canPlayACard ? HIDDEN_HAND_COMMANDMENT_ESTIMATE : 0;
  }

  // a minion played this turn still needs to be played, moved, then score: count only the best one
  const playableMinions = player.cardManager.hand.filter(
    (card): card is MinionCard =>
      isMinion(card) && card.canPlay() && !excluded.some(e => e.equals(card))
  );
  return Math.max(
    0,
    ...playableMinions.map(minion => getCommandmentAt(game, perspective, minion, zone))
  );
};

/**
 * the commandment a player has on a battlefield, plus what it can be expected to still score there this turn
 * excluded minions are considered unable to score (destroyed or exhausted, or in hand and evaluated on their own)
 */
const getPotentialCommandment = (
  game: Game,
  player: Player,
  zone: BattlefieldZone,
  perspective: Player,
  {
    excluded = [],
    assumeHiddenCommandment
  }: { excluded?: MinionCard[]; assumeHiddenCommandment: boolean }
) => {
  const current = getBattlefield(player, zone).commandmentScore;
  const fromBoard = player.minions
    .filter(m => !excluded.some(e => e.equals(m)))
    .reduce(
      (total, m) =>
        total + getCommandmentAt(game, perspective, m, zone) * getScoringShare(m, zone),
      0
    );

  return (
    current +
    fromBoard +
    getHandCommandmentEstimate(
      game,
      player,
      zone,
      perspective,
      assumeHiddenCommandment,
      excluded
    )
  );
};

/**
 * the opponent may or may not hold commandment in their hidden hand:
 * averages an evaluation over both, rather than betting on either
 */
const averageOverHiddenHand = (evaluate: (assumeHiddenCommandment: boolean) => number) =>
  evaluate(false) * (1 - HIDDEN_HAND_COMMANDMENT_CHANCE) +
  evaluate(true) * HIDDEN_HAND_COMMANDMENT_CHANCE;

/**
 * projected outcome of a battlefield if both players score everything they can this turn
 * 1: won, 0: draw (nobody gains a victory point), -1: lost
 */
const getProjectedBattlefieldOutcome = (
  game: Game,
  player: Player,
  zone: BattlefieldZone,
  {
    excluded = [],
    commandmentBonus = 0,
    assumeHiddenCommandment
  }: {
    excluded?: MinionCard[];
    commandmentBonus?: number;
    assumeHiddenCommandment: boolean;
  }
) => {
  const ally =
    getPotentialCommandment(game, player, zone, player, {
      excluded,
      assumeHiddenCommandment
    }) + commandmentBonus;
  const enemy = getPotentialCommandment(game, player.opponent, zone, player, {
    excluded,
    assumeHiddenCommandment
  });
  return Math.sign(ally - enemy);
};

/**
 * Commandment gains
 */

// commandment that does not change who wins a battlefield is still worth something
const CONTESTED_SCORING_VALUE_MODIFIER = 0.5;
const SECURED_SCORING_VALUE_MODIFIER = 0.25;

/**
 * the worth of commandment that does not change the projected outcome of a battlefield (negative for a loss)
 * it still pressures the opponent, but less on a battlefield already projected as won
 */
const evaluateCommandmentPressure = (
  game: Game,
  player: Player,
  zone: BattlefieldZone,
  amount: number
) => {
  const isProjectedWon =
    getProjectedBattlefieldOutcome(game, player, zone, {
      assumeHiddenCommandment: true
    }) > 0;
  const modifier = isProjectedWon
    ? SECURED_SCORING_VALUE_MODIFIER
    : CONTESTED_SCORING_VALUE_MODIFIER;
  return stats(amount) * modifier;
};

type CommandmentChangeOptions = {
  // minions the same effect removes from the battlefield: they cannot score there anymore
  excluded?: MinionCard[];
};

const evaluateCommandmentChange = (
  game: Game,
  player: Player,
  zone: BattlefieldZone,
  // negative for a loss
  amount: number,
  { excluded = [] }: CommandmentChangeOptions = {}
) => {
  const swing = averageOverHiddenHand(
    assumeHiddenCommandment =>
      getProjectedBattlefieldOutcome(game, player, zone, {
        excluded,
        commandmentBonus: amount,
        assumeHiddenCommandment
      }) - getProjectedBattlefieldOutcome(game, player, zone, { assumeHiddenCommandment })
  );
  if (swing !== 0) return swing * getBattlefieldWinValue(game, player);

  return evaluateCommandmentPressure(game, player, zone, amount);
};

/**
 * the worth for a player of gaining commandment at a battlefield outside of scoring (effects gaining influence)
 * - if it changes the projected outcome of the battlefield: the outcome swing, which can be negative if the effect also removes minions
 * - otherwise it still pressures the opponent, but less on a battlefield already projected as won
 */
export const evaluateCommandmentGain = (
  game: Game,
  player: Player,
  zone: BattlefieldZone,
  amount: number,
  options?: CommandmentChangeOptions
) => (amount <= 0 ? 0 : evaluateCommandmentChange(game, player, zone, amount, options));

/**
 * the worth, negative or 0, for a player of losing commandment they have at a battlefield
 */
export const evaluateCommandmentLoss = (
  game: Game,
  player: Player,
  zone: BattlefieldZone,
  amount: number
) => (amount <= 0 ? 0 : evaluateCommandmentChange(game, player, zone, -amount));

/**
 * the worth for a player of minions leaving a battlefield, on top of their threat: they cannot score there anymore
 */
export const evaluateMinionsLeaving = (
  game: Game,
  player: Player,
  zone: BattlefieldZone,
  minions: MinionCard[]
) => evaluateCommandmentChange(game, player, zone, 0, { excluded: minions });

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
export const evaluatePass = (
  game: Game,
  player: Player,
  // the cards still worth playing this turn: ending it keeps them in hand
  { heldCards = 0 }: { heldCards?: number } = {}
) => {
  if (!game.turnSystem.willPassEndTurn) return AI_SCORE.PASS;
  return evaluateEndOfTurn(game, player) - evaluateHeldCardsCost(game, player, heldCards);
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
  // pretends the attacker has this much more atk, to evaluate boosting it before it attacks
  attackerAtkBonus?: number;
  // pretends the target has this much more hp, to evaluate effects like heals before they happen
  targetHpBonus?: number;
  // pretends the target has this much more atk (or less), for effects changing it before it retaliates
  targetAtkBonus?: number;
  // pretends the target is exhausted, to evaluate what exhausting it (by scoring...) exposes it to
  assumeTargetExhausted?: boolean;
};

/**
 * predicts the outcome of a combat without mutating the game state
 * assumes the defender always retaliates when allowed to
 */
export const predictCombat = (
  attacker: MinionCard,
  target: MinionCard,
  {
    attackerAtkBonus = 0,
    targetHpBonus = 0,
    targetAtkBonus = 0,
    assumeTargetExhausted = false
  }: CombatPredictionOptions = {}
): CombatPrediction => {
  const targetHp = target.remainingHp + targetHpBonus;
  const isTargetExhausted = target.isExhausted || assumeTargetExhausted;
  // Backstab only adds its damage once the target is really exhausted
  const backstab = isTargetExhausted && !target.isExhausted ? getBackstab(attacker) : 0;
  const strike = new CombatDamage(attacker, target);
  strike.addFlatModifier(attackerAtkBonus);
  const attackerDamage = strike.getFinalAmount(target) + backstab;
  const canRetaliate = target.wouldRetaliateAgainst(attacker, {
    isExhausted: isTargetExhausted
  });
  const retaliation = new CombatDamage(target, attacker);
  retaliation.addFlatModifier(Math.max(targetAtkBonus, -retaliation.baseAmount));
  const retaliationDamage = canRetaliate ? retaliation.getFinalAmount(attacker) : 0;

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

/**
 * the worth of damage that does not destroy the target, as a share of its threat
 */
const evaluateChipDamage = (game: Game, target: MinionCard, damage: number) => {
  const chipModifier =
    CHIP_DAMAGE_BASE_VALUE_MODIFIER +
    CHIP_DAMAGE_REMAINING_TURNS_VALUE_MODIFIER * getRemainingTurnsRatio(game);
  const threat = evaluateMinionThreatOnBoard(game, target);
  return (damage / target.remainingHp) * threat * chipModifier;
};

const evaluateCombatTrade = (
  game: Game,
  attacker: MinionCard,
  target: MinionCard,
  prediction = predictCombat(attacker, target)
) => {
  const player = attacker.player;
  const killValue = prediction.targetDies ? evaluateDestroy(game, player, target) : 0;
  // negative: losing the attacker
  const lossValue = prediction.attackerDies ? evaluateDestroy(game, player, attacker) : 0;

  if (prediction.attackerDies) {
    if (!prediction.targetDies) return lossValue;
    if (killValue <= -lossValue * TRADE_THREAT_RATIO) {
      return lossValue;
    }
    return killValue + lossValue;
  }

  const damageTakenPenalty = prediction.damageToAttacker * DAMAGE_TAKEN_PENALTY;
  if (prediction.targetDies) {
    return killValue - damageTakenPenalty;
  }

  return evaluateChipDamage(game, target, prediction.damageToTarget) - damageTakenPenalty;
};

/**
 * how an attack changes the projected outcome of the battlefield it happens on
 * the attacker cannot score anymore afterwards (exhausted, destroyed, or readied by Double Attack), and a destroyed target cannot either
 */
const evaluateAttackBattlefieldSwing = (
  game: Game,
  attacker: MinionCard,
  target: MinionCard,
  prediction: CombatPrediction
) => {
  const zone = attacker.battlefield?.zone;
  if (!zone) return 0;

  const removedAfterAttack = [attacker, ...(prediction.targetDies ? [target] : [])];

  // Overwhelm turns the damage left over from destroying a minion into influence, for the attack and the retaliation
  const overwhelmedByAttacker =
    prediction.targetDies && hasOverwhelm(attacker)
      ? prediction.damageToTarget - target.remainingHp
      : 0;
  const overwhelmedByTarget =
    prediction.attackerDies && hasOverwhelm(target)
      ? prediction.damageToAttacker - attacker.remainingHp
      : 0;
  // negative: the opponent gains more than the attacker's player
  const overwhelmed = overwhelmedByAttacker - overwhelmedByTarget;
  if (overwhelmed > 0) {
    return evaluateCommandmentGain(game, attacker.player, zone, overwhelmed, {
      excluded: removedAfterAttack
    });
  }

  const swing = averageOverHiddenHand(
    assumeHiddenCommandment =>
      getProjectedBattlefieldOutcome(game, attacker.player, zone, {
        excluded: removedAfterAttack,
        commandmentBonus: overwhelmed,
        assumeHiddenCommandment
      }) -
      getProjectedBattlefieldOutcome(game, attacker.player, zone, {
        assumeHiddenCommandment
      })
  );
  if (swing === 0 && overwhelmed < 0) {
    return evaluateCommandmentPressure(game, attacker.player, zone, overwhelmed);
  }

  return swing * getBattlefieldWinValue(game, attacker.player);
};

/**
 * looks for attacks that would destroy the minion with the highest threat
 * should not attack a minion with a similar or lower threat if it will suicide in the process
 * favors taking the least damage in return
 * also accounts for how the attack changes who wins the battlefield
 * options describe what the attacker's own effects change before the strikes (On Attack...)
 */
export const evaluateMinionThreatForAttack = (
  game: Game,
  attacker: MinionCard,
  target: MinionCard,
  options?: CombatPredictionOptions
) => {
  const prediction = predictCombat(attacker, target, options);
  const value =
    evaluateCombatTrade(game, attacker, target, prediction) +
    evaluateAttackBattlefieldSwing(game, attacker, target, prediction);

  const zone = attacker.battlefield?.zone;
  return zone ? applySecretRisk(attacker.player, zone, value) : value;
};

/**
 * Cards in hand
 */

/**
 * the worth of a minion's stats once on the board, for the turns to come: it arrives in the base
 */
export const evaluateMinionStatsInHand = (minion: MinionCard) =>
  stats(minion.atk + minion.commandment + minion.maxHp) * IN_BASE_THREAT_MODIFIER;

// moving then acting takes two actions, so the reward is worth less than acting right away
const MOVE_REWARD_MODIFIER = 0.75;
// an enemy at the battlefield could destroy it before it acts there
const THREATENED_IMPACT_MODIFIER = 0.5;

/**
 * the best enemy a minion would destroy by attacking at a battlefield, surviving the retaliation
 * looks at the minion's stats: it works for a minion still in hand
 */
const getBestSafeKillOnBattlefield = (
  game: Game,
  minion: MinionCard,
  zone: BattlefieldZone
) => {
  const values = minion.player.enemyMinions
    .filter(enemy => enemy.location === zone && enemy.canBeAttacked(minion))
    .filter(enemy => {
      const prediction = predictCombat(minion, enemy);
      return prediction.targetDies && !prediction.attackerDies;
    })
    .map(enemy => evaluateDestroy(game, minion.player, enemy));

  return Math.max(0, ...values);
};

/**
 * what a minion in hand can achieve this turn at a battlefield:
 * - its influence, if scoring there changes the battlefield's result
 * - its attack, if it can destroy an enemy there and survive
 * discounted for each action the opponent gets before it acts, and when an enemy there could destroy it first:
 * playing it hands them the initiative unless it has Instant, and so does moving it there unless it can be played there directly
 */
const evaluatePlayedMinionImpactAt = (
  game: Game,
  minion: MinionCard,
  zone: BattlefieldZone
) => {
  const player = minion.player;
  if (!getBattlefield(player, zone).spaces.some(space => space.isEmpty)) return 0;

  const reward = Math.max(
    evaluateScoringSwing(game, minion, zone),
    getBestSafeKillOnBattlefield(game, minion, zone)
  );
  const playModifier = minion.shouldSwitchInitiativeAfterPlay ? MOVE_REWARD_MODIFIER : 1;
  const moveModifier = minion.canBePlayedAt(zone) ? 1 : MOVE_REWARD_MODIFIER;
  const actsRightAway = playModifier === 1 && moveModifier === 1;
  const threatModifier =
    !actsRightAway && isThreatenedOnBattlefield(minion, zone)
      ? THREATENED_IMPACT_MODIFIER
      : 1;

  return applySecretRisk(
    player,
    zone,
    reward * playModifier * moveModifier * threatModifier
  );
};

/**
 * what a minion in hand can achieve this turn at the battlefield where it is worth the most
 */
export const evaluatePlayedMinionImpact = (game: Game, minion: MinionCard) =>
  Math.max(
    0,
    ...BATTLEFIELD_ZONES.map(zone => evaluatePlayedMinionImpactAt(game, minion, zone))
  );

/**
 * the worth of playing a minion at a space rather than another:
 * the base keeps it safe and flexible, a battlefield is better only if it has something to achieve there this turn
 */
export const evaluateSummonPosition = (
  game: Game,
  minion: MinionCard,
  space: BoardSpace
) => {
  const { zone } = space.position;
  return zone === CARD_LOCATIONS.BASE
    ? 0
    : evaluatePlayedMinionImpactAt(game, minion, zone);
};

/**
 * a minion is worth its stats for the turns to come, plus what it can achieve this turn
 */
export const evaluateMinionValueInHand = (game: Game, minion: MinionCard) =>
  evaluateMinionStatsInHand(minion) + evaluatePlayedMinionImpact(game, minion);

/**
 * the worth lost by playing a minion whose effect would do nothing: the share of its mana cost paid for the effect,
 * what its cost buys beyond its stats
 * held for a later turn, the effect could still pay off
 */
export const evaluateWastedEffect = (minion: MinionCard) =>
  Math.max(
    0,
    evaluateManaGained(minion.player, minion.player, minion.manaCost) -
      evaluateMinionStatsInHand(minion)
  );

/**
 * Recall
 */

/**
 * the worth for a player of a minion being recalled to its owner's hand: its owner loses its threat on board,
 * and gets the card back for the turns to come, at the cost of the mana to play it again
 * what it could achieve this turn does not count: the mana and the action to replay it are already spent on recalling it,
 * otherwise two copies of a recalling minion would bounce each other all turn
 */
export const evaluateMinionRecalled = (game: Game, player: Player, minion: MinionCard) =>
  fromPerspectiveOf(
    minion.player,
    player,
    evaluateMinionStatsInHand(minion) -
      evaluateManaGained(minion.player, minion.player, minion.manaCost) -
      evaluateMinionThreatOnBoard(game, minion)
  );

/**
 * whether a card only pays off after more actions once played: a minion that has to move, then score or attack, this turn
 * such a card is played first, so the turn does not end before it acts
 */
export const needsFollowUpActions = (game: Game, card: AnyCard) =>
  isMinion(card) && evaluatePlayedMinionImpact(game, card) > 0;

/**
 * the worth lost by ending the turn with cards worth playing still in hand
 * the hand refills up to CARDS_DRAWN_PER_TURN at the start of the next turn: every card kept is one card fewer drawn
 */
export const evaluateHeldCardsCost = (game: Game, player: Player, heldCount: number) => {
  if (heldCount <= 0 || game.config.CARD_DRAW_MODE !== 'threshold') return 0;
  const draws = (handSize: number) =>
    Math.max(0, game.config.CARDS_DRAWN_PER_TURN - handSize);
  const handSize = player.cardManager.hand.length;
  return evaluateCardsGained(
    player,
    player,
    draws(handSize - heldCount) - draws(handSize)
  );
};

/**
 * Scoring
 */

/**
 * how many outcome steps (lost, draw, won) scoring with a minion moves a battlefield, whether the minion is there yet or not:
 * from what the player has already scored there, to what it reaches with this minion and what its allies can still score
 * reaching a draw counts: nobody gains the battlefield's victory point
 * a minion without commandment changes nothing by scoring: what its allies can score is not to its credit
 * a minion is one of the scorers the swing needs: it only gets the share of it its commandment brings,
 * otherwise every scorer would be worth the whole battlefield, and scoring would always beat everything else
 */
const getScoringSwing = (
  game: Game,
  minion: MinionCard,
  zone: BattlefieldZone,
  assumeHiddenCommandment: boolean
) => {
  const player = minion.player;
  const commandment = getCommandmentAt(game, player, minion, zone);
  if (commandment <= 0) return 0;
  const scored = getBattlefield(player, zone).commandmentScore;
  const reachable =
    getPotentialCommandment(game, player, zone, player, {
      excluded: [minion],
      assumeHiddenCommandment
    }) + commandment;
  const opponentPotential = getPotentialCommandment(game, player.opponent, zone, player, {
    assumeHiddenCommandment
  });

  const swing = Math.max(
    0,
    Math.sign(reachable - opponentPotential) - Math.sign(scored - opponentPotential)
  );
  // the influence still missing to win the battlefield
  const missing = Math.max(0, opponentPotential - scored) + 1;
  // softened: scorers with little commandment only win a battlefield together, each one must still be worth scoring
  return swing * Math.sqrt(Math.min(1, commandment / missing));
};

/**
 * the worth of the outcome swing of scoring with a minion on a battlefield
 */
const evaluateScoringSwing = (game: Game, minion: MinionCard, zone: BattlefieldZone) =>
  averageOverHiddenHand(assumeHiddenCommandment =>
    getScoringSwing(game, minion, zone, assumeHiddenCommandment)
  ) * getBattlefieldWinValue(game, minion.player);

// scoring on a battlefield the player cannot win, even with everything it can still score there:
// it only matters if the opponent does not score all they can
const LOST_CAUSE_SCORING_VALUE_MODIFIER = 0.25;
// an exhausted minion cannot act anymore this turn: scoring for nothing is worse than keeping it ready
const SCORING_EXHAUSTION_COST = stats(0.5);
// the opponent may have better to do than take a kill the AI leaves open
const EXPOSURE_RISK = 0.75;

/**
 * the worth a minion risks by exhausting itself on a battlefield (scoring...): exhausted, it cannot retaliate,
 * so an enemy there may destroy it without a fight
 * nothing if it is already exhausted, or if an enemy could already destroy it and survive while it is ready
 */
export const evaluateExhaustionExposure = (game: Game, minion: MinionCard) => {
  const zone = minion.battlefield?.zone;
  if (!zone || minion.isExhausted) return 0;

  const opensAKill = minion.player.enemyMinions.some(enemy => {
    if (enemy.location !== zone || !canStillAct(enemy) || !minion.canBeAttacked(enemy)) {
      return false;
    }
    if (!predictCombat(enemy, minion, { assumeTargetExhausted: true }).targetDies) {
      return false;
    }
    const whileReady = predictCombat(enemy, minion);
    return !whileReady.targetDies || whileReady.attackerDies;
  });

  return opensAKill ? -evaluateDestroy(game, minion.player, minion) * EXPOSURE_RISK : 0;
};

/**
 * what scoring with a minion is worth on a battlefield:
 * - the outcome swing it makes
 * - otherwise it still pressures the opponent, unless the battlefield is already won no matter what they do,
 *   and less on a battlefield the player cannot win anyway
 * less what exhausting the minion costs: an enemy may destroy it without a fight, and it cannot act anymore this turn
 */
const evaluateScoringOnBattlefield = (
  game: Game,
  minion: MinionCard,
  zone: BattlefieldZone
) => {
  const player = minion.player;
  const swing = evaluateScoringSwing(game, minion, zone);
  const isSecured =
    getBattlefield(player, zone).commandmentScore >
    getPotentialCommandment(game, player.opponent, zone, player, {
      assumeHiddenCommandment: true
    });
  const isLostCause =
    getProjectedBattlefieldOutcome(game, player, zone, {
      assumeHiddenCommandment: false
    }) < 0;
  const pressureModifier = isSecured
    ? 0
    : isLostCause
      ? LOST_CAUSE_SCORING_VALUE_MODIFIER
      : CONTESTED_SCORING_VALUE_MODIFIER;
  const value =
    swing > 0
      ? swing
      : stats(getCommandmentAt(game, player, minion, zone)) * pressureModifier;

  // banished at the end of the turn anyway: exhausting it costs nothing
  if (isEphemeral(minion)) return applySecretRisk(player, zone, value);
  return (
    applySecretRisk(player, zone, value) -
    SCORING_EXHAUSTION_COST -
    evaluateExhaustionExposure(game, minion)
  );
};

/**
 * evaluates the scoring reward for a minion on the battlefield
 * looks at remaining minion on board who are on the same battlefield, or who can move to this battlefield and score,
 * and this cards and their total commandment is higher than the total commandment the opponent could have
 */
export const evaluateMinionScoringReward = (game: Game, minion: MinionCard) => {
  if (!minion.battlefield) return 0;

  return game.aiEvaluation.evaluate(
    'score',
    evaluateScoringOnBattlefield(game, minion, minion.battlefield.zone),
    { player: minion.player, minion }
  );
};

/**
 * Movement
 */

/**
 * whether an enemy could attack and destroy the minion on a battlefield this turn
 */
export const isThreatenedOnBattlefield = (
  minion: MinionCard,
  zone: BattlefieldZone,
  hpBonus = 0
) =>
  minion.player.enemyMinions.some(
    enemy =>
      enemy.location === zone &&
      canStillAct(enemy) &&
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

const NO_MOVE_INCENTIVE_VALUE = vp(-0.1);

/**
 * evaluates the reward for moving a minion to a specific space on the board
 * if a minion would get destroyed by an enemy attack, it should look to retreat to base unless
 *  - it can attack and destroy another minion here
 *  - it can score, and by doing so would win or draw this battlefield
 *  if it is in base, it should try to move to the more advantageous battlefield
 *  - scoring on the battlefield would turn the tide in favor of the player
 *  - there is an opportunity to destroy an enemy minion by attacking
 *  - if there are no immediate incentive to move, stay in base: it is a more flexible position
 *  - when moving hands the initiative to the opponent, avoid moving where an enemy could destroy the minion first
 */
const evaluateMovementOutcome = (game: Game, minion: MinionCard, space: BoardSpace) => {
  const destination = space.position.zone;
  // what the player loses if the minion is destroyed
  const deathCost = -evaluateDestroy(game, minion.player, minion);

  if (destination === CARD_LOCATIONS.BASE) {
    const currentZone = minion.battlefield?.zone;
    if (!currentZone) return NO_MOVE_INCENTIVE_VALUE;
    if (!isThreatenedOnBattlefield(minion, currentZone)) return NO_MOVE_INCENTIVE_VALUE;

    const shouldHoldGround =
      getBestKillOnBattlefield(game, minion, currentZone) > 0 ||
      evaluateScoringSwing(game, minion, currentZone) > 0;
    if (shouldHoldGround) return NO_MOVE_INCENTIVE_VALUE;

    return deathCost;
  }

  const danger =
    minion.shouldSwitchInitiativeAfterMovingManually &&
    isThreatenedOnBattlefield(minion, destination)
      ? deathCost
      : 0;

  const scoringReward = evaluateScoringSwing(game, minion, destination);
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
 * cards in play can adjust it through the 'move' AI evaluation (effects triggered by moving somewhere...)
 */
export const evaluateMinionMovementReward = (
  game: Game,
  minion: MinionCard,
  space: BoardSpace
) =>
  game.aiEvaluation.evaluate('move', evaluateMovementOutcome(game, minion, space), {
    player: minion.player,
    minion,
    space
  });

const evaluateExposureAt = (
  game: Game,
  minion: MinionCard,
  zone: BoardSpace['position']['zone']
) =>
  zone !== CARD_LOCATIONS.BASE && isThreatenedOnBattlefield(minion, zone)
    ? -evaluateDestroy(game, minion.player, minion)
    : 0;

/**
 * the worth for a minion's owner of an effect moving it to a space
 * a minion that cannot act anymore this turn only gains or loses safety by moving
 */
export const evaluateMoveByEffect = (
  game: Game,
  minion: MinionCard,
  space: BoardSpace
) =>
  canStillAct(minion)
    ? minion.blueprint.aiHints.shouldMove(game, minion, space)
    : evaluateExposureAt(game, minion, minion.position!.position.zone) -
      evaluateExposureAt(game, minion, space.position.zone);

// sent back to the base, a minion only loses an action moving again: less than being exhausted
const FORCED_RETREAT_MODIFIER = 0.5;

/**
 * the worth for a player of an effect sending an enemy back from a battlefield to its base, 0 for any other move
 */
export const evaluateForcedRetreat = (
  game: Game,
  player: Player,
  enemy: MinionCard,
  space: BoardSpace
) =>
  enemy.isOnBattlefield && space.isInBase
    ? evaluateExhaust(game, player, enemy) * FORCED_RETREAT_MODIFIER
    : 0;

/**
 * for 'move' interceptors: the worth of a move after which the minion is exhausted on arrival
 * it cannot score or attack there anymore, so only the move's downsides remain
 */
export const evaluateMoveIntoExhaustion = (
  game: Game,
  player: Player,
  minion: MinionCard,
  moveValue: number
) => Math.min(moveValue, 0) + evaluateExhaust(game, player, minion);

/**
 * Healing
 */

/**
 * the worth for a player of healing a minion:
 * - the hp actually restored (healing an undamaged minion is worthless)
 * - plus the worth of saving it if the heal takes it out of lethal range of an enemy attack
 * healing an enemy minion is worth the opposite
 * cards in play can adjust it through the 'heal' AI evaluation
 */
export const evaluateHeal = (
  game: Game,
  healer: Player,
  target: MinionCard,
  amount: number
) => {
  const restoredHp = Math.min(amount, target.maxHp - target.remainingHp);
  if (restoredHp <= 0) return 0;

  let value = fromPerspectiveOf(target.player, healer, stats(restoredHp));
  const zone = target.battlefield?.zone;
  if (
    zone &&
    isThreatenedOnBattlefield(target, zone) &&
    !isThreatenedOnBattlefield(target, zone, restoredHp)
  ) {
    // saving the minion is worth the opposite of its destruction
    value -= evaluateDestroy(game, healer, target);
  }

  return game.aiEvaluation.evaluate('heal', value, {
    player: healer,
    target,
    amount,
    restoredHp
  });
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

/**
 * Damage
 */

/**
 * the worth for a player of dealing damage to a minion:
 * - the worth of destroying it if the damage does
 * - a share of its threat otherwise, like chip damage in combat
 * damaging an ally minion is worth the opposite
 * cards in play can adjust it through the 'damage' AI evaluation
 */
export const evaluateDamage = (
  game: Game,
  player: Player,
  target: MinionCard,
  damage: Damage
) => {
  const dealtDamage = damage.getFinalAmount(target);
  const value =
    dealtDamage <= 0
      ? 0
      : dealtDamage >= target.remainingHp
        ? evaluateDestroy(game, player, target)
        : fromPerspectiveOf(
            target.player.opponent,
            player,
            evaluateChipDamage(game, target, dealtDamage)
          );

  return game.aiEvaluation.evaluate('damage', value, {
    player,
    target,
    damage,
    dealtDamage
  });
};

export const evaluateAoeDamage = (
  game: Game,
  player: Player,
  damage: () => Damage,
  targets: MinionCard[]
) => {
  return targets.reduce(
    (acc, target) => acc + evaluateDamage(game, player, target, damage()),
    0
  );
};
