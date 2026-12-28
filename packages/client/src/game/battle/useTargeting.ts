import type { InjectionKey, Ref } from 'vue';
import { useEventListener } from '@vueuse/core';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import {
  usePlaySound,
  useSoundEffect
} from '@/shared/composables/useSoundEffect';
import { useBattleStage, type StagePoint } from './useBattleStage';
import type { CardDetailsState } from './useCardDetails';
import { useSpentClick, useStageBoxes, type DropZone } from './useDrag';

/** Where the card that waits for its targets is, when it isn't on the board. */
export const WAITING = 'waiting';

export type TargetRequest = {
  label: string;
  /** how many have to be picked, when it's known */
  count: number | null;
  /** the space of the card that asks, or `WAITING` */
  sourceId: string;
  /** how the player can turn it down, if they can */
  decline: 'Cancel' | 'Skip' | null;
  /** enough of them are picked, but there could be more: the player has to say when it's done */
  canConfirm?: boolean;
  /** what is paid once the targets are picked */
  cost?: number;
};
/** Who asks for targets, and gets them. */
export type TargetSource = {
  request: Readonly<Ref<TargetRequest | null>>;
  picked: Readonly<Ref<string[]>>;
  /** what can be picked now */
  targets: Readonly<Ref<Set<string>>>;
  /** the places that are hit too when that one is picked */
  areaOf?: (id: string) => string[];
  pick: (id: string) => void;
  decline: () => void;
  confirm?: () => void;
};
export type TargetState = 'possible' | 'aimed' | 'picked';

/**
 * Asks the player to pick targets on the board, one after the other, for a card or an ability.
 * With a mouse, an arrow follows it to a click. With a finger, a tap on a target is enough, or it slides to it.
 */
const makeTargeting = (source: TargetSource, details: CardDetailsState) => {
  const { request: current, picked, targets } = source;
  const { element: stage, toStage } = useBattleStage();
  const { boxOf, zonesOf, zoneAt } = useStageBoxes();
  const spendClick = useSpentClick();
  const playSound = usePlaySound();
  const aimSound = useSoundEffect('valid-drop', { volume: 0.6 });

  const aimedAt = ref<string | null>(null);
  /** a finger only points at something while it's down */
  const isPointing = ref(false);
  const area = computed(
    () => new Set(aimedAt.value ? source.areaOf?.(aimedAt.value) : [])
  );

  let pointer: StagePoint = { x: 0, y: 0 };
  let isMouse = true;
  let isPressed = false;
  let zones: DropZone[] = [];

  watch(
    () => !!current.value,
    isAsking => {
      details.isBusy.value = isAsking;
      details.close();
      isPressed = false;
      aimedAt.value = null;
      isPointing.value = isAsking && isMouse;
    },
    // the board can be made while something is asked: the sandbox changes sides for the player who has to answer
    { immediate: true }
  );
  const measureZones = () => {
    zones = current.value ? zonesOf(targets.value) : [];
  };
  // once the board shows what was just played
  watch([targets, () => !!current.value], measureZones, { flush: 'post' });
  onMounted(measureZones);

  const decline = () => {
    if (!current.value?.decline) return;
    playSound('cancel-interaction-low');
    source.decline();
  };
  const pick = (id: string) => {
    if (!current.value || !targets.value.has(id)) return false;
    details.close();
    aimedAt.value = null;
    playSound('select');
    source.pick(id);
    return true;
  };
  const aim = () => {
    const zone = isPointing.value ? zoneAt(zones, pointer, !isMouse) : null;
    if (zone?.id === aimedAt.value) return;
    aimedAt.value = zone?.id ?? null;
    if (zone) aimSound.value?.play();
  };

  const follow = (event: PointerEvent) => {
    pointer = toStage({ x: event.clientX, y: event.clientY });
    isMouse = event.pointerType === 'mouse';
  };
  useEventListener(window, 'pointermove', event => {
    if (!stage.value) return;
    follow(event);
    if (!current.value) return;
    isPointing.value = isMouse || isPressed;
    aim();
  });
  useEventListener(window, 'pointerdown', event => {
    if (!stage.value) return;
    follow(event);
    if (!current.value || event.button !== 0) return;
    isPressed = true;
    isPointing.value = true;
    aim();
  });
  useEventListener(window, ['pointerup', 'pointercancel'], event => {
    if (!isPressed || !current.value) return;
    isPressed = false;
    const target = aimedAt.value;
    if (!isMouse) {
      isPointing.value = false;
      aimedAt.value = null;
    }
    if (event.type === 'pointercancel' || !target) return;
    if (details.wasHeld()) return;
    spendClick();
    pick(target);
  });
  useEventListener(
    window,
    'keydown',
    event => {
      if (event.key !== 'Escape' || !current.value) return;
      // it isn't meant for the menu
      event.stopPropagation();
      decline();
    },
    { capture: true }
  );
  useEventListener(window, 'contextmenu', event => {
    if (!current.value || !isMouse) return;
    event.preventDefault();
    decline();
  });

  return {
    current,
    picked,
    isPointing,
    decline,
    confirm: () => {
      if (!current.value?.canConfirm) return;
      playSound('select');
      source.confirm?.();
    },
    /** false when it can't be */
    pick,
    pointerAt: () => pointer,
    /** the middle of a space, or of the card that waits */
    placeOf: (id: string): StagePoint | null => {
      const element = stage.value?.querySelector(
        id === WAITING ? '[data-waiting]' : `[data-drop="${id}"]`
      );
      return element ? boxOf(element).center : null;
    },
    stateOf: (id: string): TargetState | null => {
      if (!current.value) return null;
      if (picked.value.includes(id)) return 'picked';
      if (aimedAt.value === id || area.value.has(id)) return 'aimed';
      return targets.value.has(id) ? 'possible' : null;
    }
  };
};

export type Targeting = ReturnType<typeof makeTargeting>;
const TARGETING_KEY = Symbol('targeting') as InjectionKey<Targeting>;

export const provideTargeting = (
  source: TargetSource,
  details: CardDetailsState
) => {
  const targeting = makeTargeting(source, details);
  provide(TARGETING_KEY, targeting);
  return targeting;
};
export const useTargeting = () => useSafeInject(TARGETING_KEY);
