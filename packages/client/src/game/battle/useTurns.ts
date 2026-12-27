import type { InjectionKey, Ref } from 'vue';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import type { BattleSide } from './battle';

/** In milliseconds: a victory point, from the battlefield to the player who won it. */
export const SCORING = 640;
/** In milliseconds: long enough to read who goes first. */
export const BANNER = 1700;
/** In seconds: the player has to be told. */
export const HURRY = 15;

export type TurnClock = { side: BattleSide; max: number; remaining: number };
/** A battlefield that gives its victory point. */
export type Scoring = { fieldId: string; side: BattleSide };
export type Banner = { title: string; detail: string };
/** Who is playing, for someone who only watches. */
export type Watched = { name: string; detail: string };

/** Whose move it is, and what comes between two turns. */
export type Turns = {
  isBetweenTurns: Readonly<Ref<boolean>>;
  isLastTurn: Readonly<Ref<boolean>>;
  scoring: Readonly<Ref<Scoring | null>>;
  banner: Readonly<Ref<Banner | null>>;
  /** nothing when the player who has the move can take their time */
  clock: Readonly<Ref<TurnClock | null>>;
  /** nothing for someone who plays */
  watched?: Readonly<Ref<Watched | null>>;
  /** why the player has to wait, in their words */
  whyNot: () => string | null;
  pass: () => void;
};
const TURNS_KEY = Symbol('turns') as InjectionKey<Turns>;

export const provideTurns = (turns: Turns) => provide(TURNS_KEY, turns);
export const useTurns = () => {
  const turns = useSafeInject(TURNS_KEY);
  const { clock } = turns;
  return {
    ...turns,
    isHurried: computed(() => !!clock.value && clock.value.remaining <= HURRY)
  };
};
