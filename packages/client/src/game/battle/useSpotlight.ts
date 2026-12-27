import type { InjectionKey } from 'vue';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import { usePlaySound } from '@/shared/composables/useSoundEffect';
import {
  secretId,
  type BattleField,
  type BattleSide,
  type CardFace
} from './battle';
import { FLOW, SPARKS, spot, type BattleFx } from './useBattleFx';

/** In milliseconds: long enough to know what the card is, its text can be read again from the last actions. */
const DURATION = 1700;
/** the targets are only shown once the card has been seen */
const ARROWS_DELAY = 500;
/** between two units there is nothing to read */
const AIM_DURATION = 650;

/** The id of the place where the card is, for the arrows that start from it. */
export const SPOTLIGHT = 'spotlight';

/** where a secret is set, for the card that comes out of it */
export const secretSpot = (field: Pick<BattleField, 'id'>, side: BattleSide) =>
  `[data-secret="${secretId(field, side)}"]`;

/** A card that was just played, for everyone to see. */
export type ShownCard = {
  key: number;
  /** nothing when it's face down */
  face: CardFace | null;
  side: BattleSide;
  label?: string;
  /** where it comes from, when it was already on the board: a selector */
  from?: string;
};
export type ShownArrows = {
  /** `SPOTLIGHT`, or the id of a space */
  from: string;
  to: string[];
  color: 'attack' | 'score' | 'move';
};

const wait = (duration: number) =>
  new Promise(resolve => window.setTimeout(resolve, duration));

/** Shows what the player didn't do themselves: the cards of the opponent and the secrets, and what they are aimed at. */
const makeSpotlight = (fx: BattleFx) => {
  const playSound = usePlaySound();
  const card = shallowRef<ShownCard | null>(null);
  const arrows = shallowRef<ShownArrows | null>(null);
  let count = 0;

  return {
    card,
    arrows,
    show: async (
      shown: Omit<ShownCard, 'key'>,
      targets: string[] = []
    ): Promise<void> => {
      playSound('whoosh');
      card.value = { ...shown, key: ++count };
      await wait(ARROWS_DELAY);
      if (targets.length) {
        arrows.value = { from: SPOTLIGHT, to: targets, color: 'attack' };
      }
      await wait(DURATION - ARROWS_DELAY - FLOW);
      for (const id of targets) {
        fx.flow('[data-spotlight]', spot(id), {
          colors: SPARKS.fire,
          count: 34
        });
      }
      await wait(FLOW);
      arrows.value = null;
      card.value = null;
    },
    /** what a unit is about to do */
    aim: async (from: string, to: string, color: ShownArrows['color']) => {
      arrows.value = { from, to: [to], color };
      await wait(AIM_DURATION);
      arrows.value = null;
    }
  };
};

export type Spotlight = ReturnType<typeof makeSpotlight>;
const SPOTLIGHT_KEY = Symbol('spotlight') as InjectionKey<Spotlight>;

export const provideSpotlight = (fx: BattleFx) => {
  const spotlight = makeSpotlight(fx);
  provide(SPOTLIGHT_KEY, spotlight);
  return spotlight;
};
export const useSpotlight = () => useSafeInject(SPOTLIGHT_KEY);
