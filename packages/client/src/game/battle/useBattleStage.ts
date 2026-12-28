import type { InjectionKey, Ref } from 'vue';
import { useElementSize } from '@vueuse/core';
import { useSafeInject } from '@/shared/composables/useSafeInject';

/** The sizes the two versions of a layout are designed for. */
const DESIGNS = {
  phone: { width: 844, height: 390 },
  desktop: { width: 1920, height: 1080 }
};

/** In pixels, from the top left corner of the stage. */
export type StagePoint = { x: number; y: number };
export type BattleStage = {
  element: Readonly<Ref<HTMLElement | null>>;
  /** from a point of the window */
  toStage: (point: StagePoint) => StagePoint;
  /** screen pixels per unit */
  unit: Ref<number>;
  /**
   * Screen pixels per pixel of a painting, that is made of pixels of this many units.
   * Never less than one: on a stage that is almost flat, or while it's resized, its canvas would be gigantic.
   */
  pixelSize: (units: number) => number;
  isPhone: Ref<boolean>;
  width: Ref<number>;
  height: Ref<number>;
  /** made with a finger, or with the mouse on the preview of a phone, that has to work like one */
  isTouchLike: (event: PointerEvent) => boolean;
};
const STAGE_KEY = Symbol('battle_stage') as InjectionKey<BattleStage>;

/**
 * What the board is shown on. Everything on it is a number of units, that scale with the stage and not with the window:
 * a phone can then be previewed inside of a larger screen.
 */
export const provideBattleStage = (
  element: Readonly<Ref<HTMLElement | null>>,
  /** a phone, however large it's drawn */
  isPhonePreview: Readonly<Ref<boolean>>
) => {
  const { width, height } = useElementSize(element);
  const isPhone = computed(
    () => isPhonePreview.value || (height.value > 0 && height.value < 560)
  );
  const unit = computed(() => {
    const design = isPhone.value ? DESIGNS.phone : DESIGNS.desktop;
    if (!height.value) return 0;
    return Math.min(width.value / design.width, height.value / design.height);
  });
  const toStage = ({ x, y }: StagePoint) => {
    const box = element.value!.getBoundingClientRect();
    return { x: x - box.left, y: y - box.top };
  };
  const stage: BattleStage = {
    element,
    toStage,
    unit,
    pixelSize: units => Math.max(1, units * unit.value),
    isPhone,
    width,
    height,
    isTouchLike: event => event.pointerType !== 'mouse' || isPhone.value
  };
  provide(STAGE_KEY, stage);
  return stage;
};
export const useBattleStage = () => useSafeInject(STAGE_KEY);
