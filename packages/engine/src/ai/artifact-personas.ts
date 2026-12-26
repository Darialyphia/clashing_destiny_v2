import type { Game } from '../game/game';
import type { ArtifactCard } from '../card/entities/artifact.entity';
import type { AnyCard } from '../card/entities/card.entity';
import type { MinionCard } from '../card/entities/minion.entity';
import type { AbilityBlueprint } from '../card/card-blueprint';
import { singleAllyMinionTargetRules } from '../card/card-utils';
import {
  canScoreOnBattlefieldThisTurn,
  evaluateCommandmentGain,
  evaluateMinionThreatForAttack,
  evaluateRecurringEffect,
  evaluateStatBuff,
  type CombatPredictionOptions
} from './evaluation';
import { AI_SCORE } from './ai-score';
import type { ArtifactPersona } from './hint-personas';
import { evaluateBestTarget, type CardTargeting } from './targeting';

/**
 * an artifact is worth what it will do once on the board: AIMoveEvaluator weighs it against the other cards the mana could go to
 * an artifact worth nothing or less is never played: it scores at or below passing
 */
export const artifactPersona = (
  evaluateArtifact: (game: Game, card: ArtifactCard) => number
): ArtifactPersona => ({
  shouldPlay: (game, card) => evaluateArtifact(game, card)
});

/**
 * for artifacts whose value comes from a targeted ability: worth using it on its best target
 * pair it with targetedAbilityHints and pickTarget on the ability
 */
export const abilityArtifactPersona = <T extends AnyCard>(
  targeting: CardTargeting<ArtifactCard, T>
): ArtifactPersona =>
  artifactPersona((game, card) => evaluateBestTarget(game, card, targeting));

/**
 * what the AI knows of an ability boosting an ally minion this turn
 */
export type MinionBoost = {
  getStats: (card: ArtifactCard) => { cmd: number; atk: number };
  /**
   * the worth of what the boosted minion's attack does on top of its damage (On Attack, On Kill...)
   * options has the attack the boost gives, while the minion does not have it yet: pass it to predictCombat
   */
  evaluateAttackEffect?: (
    game: Game,
    card: ArtifactCard,
    attacker: MinionCard,
    target: MinionCard,
    options: CombatPredictionOptions
  ) => number;
};

/**
 * the worth of the best thing a minion can do right now, as it is and once boosted
 * a boost only lasts this turn: it is worth nothing on a minion that can't make use of it right away
 */
const evaluateBoost = (
  game: Game,
  card: ArtifactCard,
  minion: MinionCard,
  { getStats, evaluateAttackEffect }: MinionBoost
) => {
  const { player } = card;
  const { cmd, atk } = getStats(card);
  const options = { attackerAtkBonus: atk };
  const current: number[] = [AI_SCORE.PASS];
  const boosted: number[] = [AI_SCORE.PASS];

  for (const target of minion.potentialAttackTargets) {
    if (!target.canBeAttacked(minion)) continue;
    const attack = game.aiEvaluation.evaluate(
      'attack',
      minion.blueprint.aiHints.shouldAttack(game, minion, target),
      { player, attacker: minion, target }
    );
    current.push(attack);
    boosted.push(
      attack +
        evaluateMinionThreatForAttack(game, minion, target, options) -
        evaluateMinionThreatForAttack(game, minion, target) +
        (evaluateAttackEffect?.(game, card, minion, target, options) ?? 0)
    );
  }

  const zone = minion.battlefield?.zone;
  // not minion.canScore, which is false while the target of the boost is being chosen
  if (zone && canScoreOnBattlefieldThisTurn(minion, zone)) {
    const score = minion.blueprint.aiHints.shouldScore(game, minion);
    current.push(score);
    boosted.push(score + evaluateCommandmentGain(game, player, zone, cmd));
  }

  return { current: Math.max(...current), boosted: Math.max(...boosted) };
};

/**
 * the targeting of a boost: the ally that gets the most out of it
 */
export const boostTargeting = (
  boost: MinionBoost
): CardTargeting<ArtifactCard, MinionCard> => ({
  getCandidates: (game, card) => singleAllyMinionTargetRules.getCandidates(game, card),
  evaluate: (game, card, target) => {
    const { current, boosted } = evaluateBoost(game, card, target, boost);
    return boosted - current;
  }
});

/**
 * a boost has to come before the action it improves: using it is worth that action once boosted,
 * which is more than the same action without it
 */
export const boostAbilityHints = (
  boost: MinionBoost
): AbilityBlueprint<ArtifactCard, MinionCard>['aiHints'] => {
  const { getCandidates, evaluate } = boostTargeting(boost);

  return {
    shouldUse: (game, card) => {
      const best = getCandidates(game, card)
        .map(target => ({ target, gain: evaluate(game, card, target) }))
        .sort((a, b) => b.gain - a.gain)[0];
      if (!best || best.gain <= 0) return AI_SCORE.PASS;
      return evaluateBoost(game, card, best.target, boost).boosted;
    }
  };
};

/**
 * for artifacts boosting an ally minion each turn: worth their stats on the ally that would use them best, over the next turns
 * what the boost gives besides stats is not evaluated until it can be used
 */
export const boostArtifactPersona = (boost: MinionBoost): ArtifactPersona =>
  artifactPersona((game, card) => {
    const perTurn = evaluateBestTarget<ArtifactCard, MinionCard>(game, card, {
      getCandidates: () => singleAllyMinionTargetRules.getCandidates(game, card),
      evaluate: (_game, _card, ally) =>
        evaluateStatBuff(game, card.player, ally, boost.getStats(card), {
          thisTurnOnly: true
        })
    });
    return evaluateRecurringEffect(game, perTurn);
  });
