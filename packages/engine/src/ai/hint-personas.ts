import type {
  ArtifactBlueprint,
  MinionBlueprint,
  SecretBlueprint,
  SpellBlueprint
} from '../card/card-blueprint';
import {
  evaluateMinionMovementReward,
  evaluateMinionScoringReward,
  evaluateMinionThreatForAttack,
  evaluateMinionThreatOnBoard,
  evaluateMinionValueInHand,
  evaluateSummonPosition
} from './evaluation';
import { PLAY_TIMING } from './play-plan';

/**
 * a persona is a complete set of AI hints for a kind of card
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Persona = Record<string, (...args: any[]) => number>;

/**
 * a trait adjusts the persona's evaluation: each of its hints receives the same arguments as the persona's,
 * plus the score computed so far, and returns the new score
 * this lets a trait add a bonus, scale the score, or override it entirely
 */
export type Trait<P extends Persona> = {
  [K in keyof P]?: (...args: [...hintArgs: Parameters<P[K]>, base: number]) => number;
};

type Hint<P extends Persona, K extends keyof P> = (...args: Parameters<P[K]>) => number;
type TraitHint<P extends Persona, K extends keyof P> = (
  ...args: [...hintArgs: Parameters<P[K]>, base: number]
) => number;

const combineHint = <P extends Persona, K extends keyof P>(
  key: K,
  persona: P,
  traits: Trait<P>[]
): P[K] => {
  const traitHints = traits
    .map(trait => trait[key])
    .filter(hint => hint !== undefined) as TraitHint<P, K>[];
  if (!traitHints.length) return persona[key];

  const personaHint = persona[key] as Hint<P, K>;
  const combined: Hint<P, K> = (...args) =>
    traitHints.reduce((score, hint) => hint(...args, score), personaHint(...args));
  return combined as P[K];
};

/**
 * returns a new persona where every hint starts from the persona's evaluation,
 * then goes through the matching hint of each trait, in order
 * the original persona and traits are left untouched
 */
export const mergeTraits = <P extends Persona>(persona: P, ...traits: Trait<P>[]): P => {
  const keys = Object.keys(persona) as (keyof P)[];
  return Object.fromEntries(
    keys.map(key => [key, combineHint(key, persona, traits)])
  ) as unknown as P;
};

/**
 * Minions
 */

export type MinionPersona = MinionBlueprint['aiHints'];
export type MinionTrait = Trait<MinionPersona>;

export const defaultAIMinion: MinionPersona = {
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
  },
  shouldSummonAt(game, card, space) {
    return evaluateSummonPosition(game, card, space);
  },
  getPlayTiming() {
    return PLAY_TIMING.ANY;
  }
};

export const mergeMinionTraits = (persona: MinionPersona, ...traits: MinionTrait[]) =>
  mergeTraits(persona, ...traits);

/**
 * Spells
 * there is no default spell persona: a spell is worth what its effect is worth, see spell-personas.ts
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SpellPersona = SpellBlueprint<any>['aiHints'];
export type SpellTrait = Trait<SpellPersona>;

export const mergeSpellTraits = (persona: SpellPersona, ...traits: SpellTrait[]) =>
  mergeTraits(persona, ...traits);

/**
 * Artifacts
 * no default persona either: see artifact-personas.ts
 */

export type ArtifactPersona = ArtifactBlueprint['aiHints'];
export type ArtifactTrait = Trait<ArtifactPersona>;

export const mergeArtifactTraits = (
  persona: ArtifactPersona,
  ...traits: ArtifactTrait[]
) => mergeTraits(persona, ...traits);

/**
 * Secrets
 * no default persona either: see secret-personas.ts
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SecretPersona = SecretBlueprint<any>['aiHints'];
export type SecretTrait = Trait<SecretPersona>;

export const mergeSecretTraits = (persona: SecretPersona, ...traits: SecretTrait[]) =>
  mergeTraits(persona, ...traits);
