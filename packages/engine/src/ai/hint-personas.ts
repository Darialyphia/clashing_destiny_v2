import type { MinionBlueprint } from '../card/card-blueprint';
import {
  evaluateMinionMovementReward,
  evaluateMinionScoringReward,
  evaluateMinionThreatForAttack,
  evaluateMinionThreatOnBoard,
  evaluateMinionValueInHand
} from './evaluation';

export type MinionPersona = MinionBlueprint['aiHints'];
type MinionHintKey = keyof MinionPersona;

/**
 * a trait adjusts the persona's evaluation: each of its hints receives the same arguments as the persona's,
 * plus the score computed so far, and returns the new score
 * this lets a trait add a bonus, scale the score, or override it entirely
 */
export type MinionTrait = {
  [K in MinionHintKey]?: (
    ...args: [...hintArgs: Parameters<MinionPersona[K]>, base: number]
  ) => number;
};

export const defaultAIMinion: MinionBlueprint['aiHints'] = {
  getThreatScore(game, card) {
    return evaluateMinionThreatOnBoard(game, card);
  },
  shouldAttack(game, card, target) {
    return evaluateMinionThreatForAttack(game, card, target);
  },
  shouldScore(game, card) {
    return evaluateMinionScoringReward(game, card);
  },
  shouldMove(game, card, space) {
    return evaluateMinionMovementReward(game, card, space);
  },
  shouldPlay(game, card) {
    return evaluateMinionValueInHand(game, card);
  }
};

type MinionHint<K extends MinionHintKey> = (
  ...args: Parameters<MinionPersona[K]>
) => number;
type MinionTraitHint<K extends MinionHintKey> = (
  ...args: [...hintArgs: Parameters<MinionPersona[K]>, base: number]
) => number;

const combineMinionHint = <K extends MinionHintKey>(
  key: K,
  persona: MinionPersona,
  traits: MinionTrait[]
): MinionPersona[K] => {
  const traitHints = traits
    .map(trait => trait[key])
    .filter(hint => hint !== undefined) as MinionTraitHint<K>[];
  if (!traitHints.length) return persona[key];

  const personaHint = persona[key] as MinionHint<K>;
  const combined: MinionHint<K> = (...args) =>
    traitHints.reduce((score, hint) => hint(...args, score), personaHint(...args));
  return combined as MinionPersona[K];
};

/**
 * returns a new persona where every hint starts from the persona's evaluation,
 * then goes through the matching hint of each trait, in order
 * the original persona and traits are left untouched
 */
export const mergeMinionTraits = (
  persona: MinionPersona,
  ...traits: MinionTrait[]
): MinionPersona => {
  const keys = Object.keys(persona) as MinionHintKey[];
  return Object.fromEntries(
    keys.map(key => [key, combineMinionHint(key, persona, traits)])
  ) as MinionPersona;
};
