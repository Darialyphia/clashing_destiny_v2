import type { InjectionKey, Ref } from 'vue';
import {
  damageShakeStrength,
  landingShakeStrength
} from '@/game/composables/useScreenShake';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import { usePlaySound } from '@/shared/composables/useSoundEffect';
import {
  occupantAt,
  scoreId,
  type Battle,
  type BattleField,
  type BattleSide
} from './battle';
import { FLOW, SPARKS, spot, type BattleFx } from './useBattleFx';
import type { StagePoint } from './useBattleStage';

/** In milliseconds: from the start of the landing of a card until it touches the board, see `land` in BoardSpace. */
const LANDING = 170;

/** What just happened to something of the board, to show it there. */
export type Impact = {
  key: number;
  kind: 'landing' | 'attack' | 'spell' | 'heal' | 'boost' | 'glow';
  damage?: number;
  heal?: number;
  /** where a blow comes from: it's 1 long */
  push?: StagePoint;
};
/** The animation of a unit's art that plays instead of the one it has when nothing happens. */
export type Pose = 'attack' | 'hit' | 'death' | 'run';

/** What is seen of what happens to the units. Nothing here changes the game. */
const makeImpacts = (battle: Readonly<Ref<Battle>>, fx: BattleFx) => {
  const playSound = usePlaySound();
  const impacts = shallowReactive(new Map<string, Impact>());
  const poses = shallowReactive(new Map<string, Pose>());
  let count = 0;

  const minionAt = (spaceId: string) => {
    const unit = occupantAt(battle.value, spaceId);
    return unit?.kind === 'MINION' ? unit : null;
  };
  const pose = (spaceId: string, name: Pose) => {
    const unit = minionAt(spaceId);
    if (unit) poses.set(unit.id, name);
  };
  const show = (spaceId: string, impact: Omit<Impact, 'key'>) =>
    impacts.set(spaceId, { key: ++count, ...impact });
  const raise = (spaceId: string, kind: 'heal' | 'boost', heal?: number) => {
    show(spaceId, { kind, heal });
    fx.burst(spot(spaceId), {
      colors: SPARKS[kind],
      count: 22,
      power: 0.5,
      lift: 0.8,
      weight: 0,
      spread: { x: 55, y: 30 }
    });
  };

  return {
    impactOn: (id: string) => impacts.get(id) ?? null,
    pose,
    poseOf: (unitId: string) => poses.get(unitId) ?? null,
    endPose: (unitId: string) => {
      // whoever falls doesn't stand up again
      if (poses.get(unitId) !== 'death') poses.delete(unitId);
    },
    showImpact: (id: string, kind: Impact['kind'] = 'glow') =>
      show(id, { kind }),
    /** a card that was just put on the board */
    showLanding: (spaceId: string, cost: number) => {
      window.setTimeout(() => {
        show(spaceId, { kind: 'landing' });
        fx.shake(landingShakeStrength(cost));
        fx.burst(spot(spaceId), {
          colors: SPARKS.dust,
          count: 26 + cost * 5,
          power: 0.62 + cost * 0.05,
          lift: 0.12,
          weight: 0,
          spread: { x: 60, y: 44 }
        });
      }, LANDING);
    },
    showDamage: (
      spaceId: string,
      damage: number,
      /** of an attack: what it hits is pushed */
      push?: StagePoint,
      kind: 'attack' | 'spell' = push ? 'attack' : 'spell'
    ) => {
      show(spaceId, { kind, damage, push });
      // whoever strikes at that moment goes on with its blow
      const unit = minionAt(spaceId);
      if (unit && poses.get(unit.id) !== 'attack') poses.set(unit.id, 'hit');
      const sound = unit?.face.sounds.takeDamage;
      if (sound) playSound(sound);
      fx.burst(spot(spaceId), {
        colors: kind === 'spell' ? SPARKS.fire : SPARKS.hit,
        count: 14 + damage * 6,
        power: 0.7 + damage * 0.09
      });
      fx.shake(damageShakeStrength(damage));
    },
    showHeal: (spaceId: string, amount: number) =>
      raise(spaceId, 'heal', amount),
    showBoost: (spaceId: string) => raise(spaceId, 'boost'),
    /** The influence of a unit goes to its battlefield: `add` is called when it gets there. */
    sendInfluence: async (
      field: Pick<BattleField, 'id'>,
      side: BattleSide,
      from: string,
      amount: number,
      add: () => void
    ) => {
      const id = scoreId(field);
      const number = `${spot(id)} .score.${side}`;
      fx.flow(spot(from), number, {
        colors: SPARKS.gold,
        count: 14 + amount * 6
      });
      await new Promise(resolve => window.setTimeout(resolve, FLOW));
      add();
      show(id, { kind: 'glow' });
      fx.burst(number, { colors: SPARKS.gold, count: 26, power: 0.6 });
      fx.shake(2);
      playSound('score');
    },
    /** a unit that is defeated: it falls first */
    showFall: (spaceId: string) => {
      const sound = occupantAt(battle.value, spaceId)?.face.sounds.death;
      pose(spaceId, 'death');
      if (sound) playSound(sound);
    },
    /** then it's gone */
    showDefeat: (spaceId: string) => {
      fx.burst(spot(spaceId), {
        colors: SPARKS.death,
        count: 46,
        power: 0.75,
        lift: 0.6,
        weight: 0.12,
        spread: { x: 65, y: 50 }
      });
      fx.shake(3);
    }
  };
};
export type Impacts = ReturnType<typeof makeImpacts>;
const IMPACTS_KEY = Symbol('impacts') as InjectionKey<Impacts>;

export const provideImpacts = (battle: Readonly<Ref<Battle>>, fx: BattleFx) => {
  const impacts = makeImpacts(battle, fx);
  provide(IMPACTS_KEY, impacts);
  return impacts;
};
export const useImpacts = () => useSafeInject(IMPACTS_KEY);
