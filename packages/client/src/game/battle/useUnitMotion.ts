import type { InjectionKey, Ref } from 'vue';
import { refAutoReset } from '@vueuse/core';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import { usePlaySound } from '@/shared/composables/useSoundEffect';
import { sprites } from '@/assets';
import { occupantAt, type Battle, type BattleMinion } from './battle';
import { SPARKS, spot, type BattleFx } from './useBattleFx';
import type { StagePoint } from './useBattleStage';
import { useStageBoxes } from './useDrag';
import type { Impacts } from './useImpacts';

/** In milliseconds. */
const MOVE = 300;
/** when the attacker touches its target: that follows its art, but not if it takes its time */
const CONTACT = { min: 260, max: 430 };
/** the part of an attack animation before the blow */
const SWING = 0.45;
/** everything stops for a moment when it lands */
const HIT_STOP = 70;
const RETURN = 330;
const HOP = 420;

const wait = (duration: number) =>
  new Promise(resolve => window.setTimeout(resolve, duration));

/** How the units move over the board. What comes out of it is up to whoever asks for it. */
const makeUnitMotion = (
  battle: Readonly<Ref<Battle>>,
  impacts: Impacts,
  fx: BattleFx
) => {
  const { boxOf } = useStageBoxes();
  const playSound = usePlaySound();
  /** a unit that changes places doesn't come and go like the others */
  const isMoving = refAutoReset(false, MOVE);

  const minionAt = (spaceId: string) => {
    const unit = occupantAt(battle.value, spaceId);
    return unit?.kind === 'MINION' ? unit : null;
  };
  const animate = (
    element: Element | null | undefined,
    keyframes: Keyframe[],
    duration: number
  ) =>
    fx.animate(
      element,
      // over the other units, and their numbers
      keyframes.map(keyframe => ({ zIndex: 903, ...keyframe })),
      { duration, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' }
    );
  const contactOf = ({ face }: BattleMinion) => {
    const swing = sprites[face.art.sprite]?.animations.attack;
    if (!swing) return CONTACT.min;
    const frames = swing.endFrame - swing.startFrame + 1;
    return Math.min(
      CONTACT.max,
      Math.max(CONTACT.min, frames * swing.frameDuration * SWING)
    );
  };
  const raiseDust = (space: Element, count: number) =>
    fx.burst(space, {
      colors: SPARKS.dust,
      count,
      power: 0.45,
      lift: 0.1,
      weight: 0,
      spread: { x: 50, y: 38 }
    });
  const between = (from: StagePoint, to: StagePoint, part: number) =>
    `translate(${(to.x - from.x) * part}px, ${(to.y - from.y) * part}px)`;
  const spaceOf = (id: string) => fx.find(spot(id));

  return {
    isMoving,
    /** `apply` puts it in its new place. */
    slide: async (fromId: string, toId: string, apply: () => void) => {
      const from = spaceOf(fromId);
      const to = spaceOf(toId);
      isMoving.value = true;
      apply();
      playSound('move-card');
      if (!from || !to) return;
      await nextTick();
      const path = [boxOf(to).center, boxOf(from).center] as const;
      impacts.pose(toId, 'run');
      raiseDust(from, 10);
      window.setTimeout(() => raiseDust(to, 20), MOVE * 0.8);
      animate(
        to.querySelector('.unit'),
        [
          { transform: `${between(...path, 1)} scale(1.08)` },
          { transform: `${between(...path, 0.45)} scale(1.2)`, offset: 0.45 },
          { transform: 'scale(1.07, 0.9)', offset: 0.82 },
          { transform: 'none' }
        ],
        MOVE
      );
      await wait(MOVE);
    },

    /** One hits the other, that may hit back at the same time. `onContact` gets the way the first blow goes. */
    fight: async (
      attackerId: string,
      targetId: string,
      {
        isAnswered,
        onContact
      }: { isAnswered: boolean; onContact: (push: StagePoint) => void }
    ) => {
      const element = spaceOf(attackerId)?.querySelector('.unit');
      const target = spaceOf(targetId);
      const attacker = minionAt(attackerId);
      if (!element || !target || !attacker) return onContact({ x: 0, y: -1 });
      const from = boxOf(element).center;
      const to = boxOf(target).center;
      const defender = isAnswered ? minionAt(targetId) : null;
      // both blows land at the same time, whoever has the longest swing
      const contact = Math.max(
        contactOf(attacker),
        defender ? contactOf(defender) : 0
      );
      const swing = (id: string, minion: BattleMinion) =>
        window.setTimeout(
          () => {
            playSound(minion.face.sounds.attack ?? 'attack-swing');
            impacts.pose(id, 'attack');
          },
          contact - contactOf(minion)
        );
      swing(attackerId, attacker);
      const total = contact + HIT_STOP + RETURN;
      const far = Math.hypot(to.x - from.x, to.y - from.y) || 1;
      const push = { x: (to.x - from.x) / far, y: (to.y - from.y) / far };
      // it leans to where it goes
      const lean = push.x * 9;
      const blow = `${between(from, to, 0.62)} rotate(${lean}deg) scale(1.16)`;
      animate(
        element,
        [
          { transform: 'none', easing: 'cubic-bezier(0.2, 0, 0.3, 1)' },
          {
            transform: `${between(from, to, -0.16)} rotate(${-lean}deg) scale(1.13)`,
            offset: (contact * 0.62) / total,
            easing: 'cubic-bezier(0.7, 0, 1, 0.6)'
          },
          { transform: blow, offset: contact / total },
          {
            transform: blow,
            offset: (contact + HIT_STOP) / total,
            easing: 'cubic-bezier(0.3, 0, 0.2, 1)'
          },
          { transform: 'scale(1.03, 0.94)', offset: 0.9 },
          { transform: 'none' }
        ],
        total
      );
      if (defender) {
        swing(targetId, defender);
        // it steps up to meet the blow, that then pushes it back
        animate(
          target.querySelector('.unit'),
          [
            { transform: 'none' },
            {
              transform: `${between(to, from, -0.05)} scale(1.04)`,
              offset: (contact * 0.62) / total,
              easing: 'cubic-bezier(0.7, 0, 1, 0.6)'
            },
            {
              transform: `${between(to, from, 0.16)} rotate(${-lean}deg) scale(1.1)`,
              offset: contact / total
            },
            { transform: 'none' }
          ],
          total
        );
      }
      await wait(contact);
      onContact(push);
      playSound(attacker.face.sounds.dealDamage ?? 'hit');
      await wait(HIT_STOP + RETURN);
    },

    /** It jumps, until its influence leaves it. */
    hop: async (spaceId: string) => {
      playSound('whoosh');
      animate(
        spaceOf(spaceId)?.querySelector('.unit'),
        [
          { transform: 'none' },
          { transform: 'scale(1.08, 0.88)', offset: 0.16 },
          { transform: 'translateY(-26%) scale(1.1)', offset: 0.46 },
          { transform: 'scale(1.1, 0.86)', offset: 0.78 },
          { transform: 'none' }
        ],
        HOP
      );
      await wait(HOP * 0.4);
    }
  };
};

export type UnitMotion = ReturnType<typeof makeUnitMotion>;
const UNIT_MOTION_KEY = Symbol('unit_motion') as InjectionKey<UnitMotion>;

export const provideUnitMotion = (
  battle: Readonly<Ref<Battle>>,
  impacts: Impacts,
  fx: BattleFx
) => {
  const motion = makeUnitMotion(battle, impacts, fx);
  provide(UNIT_MOTION_KEY, motion);
  return motion;
};
export const useUnitMotion = () => useSafeInject(UNIT_MOTION_KEY);
