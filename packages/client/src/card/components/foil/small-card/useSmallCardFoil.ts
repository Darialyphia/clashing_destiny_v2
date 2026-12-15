import type { MaybeRefOrGetter, Ref } from 'vue';
import type { SpriteData } from '@/assets';
import type { CardArt } from '@game/engine/src/card/card-blueprint';
import type { Nullable } from '@game/shared';
import { SMALL_CARD_LAYOUT, type Rect } from './foilLayouts';
import { useFoilActor } from './useFoilActor';

const CARD_SIZE = SMALL_CARD_LAYOUT.size;
// how far around the card the front plate can go to follow its sprite
const FRONT_LIMITS = { left: -36, top: -64, right: 137, bottom: 105 };
const FRONT_MARGIN = 4;
// the lightning and the disk of the singularity turn further away from the sprite
const WIDE_MARGIN = 24;

const toStyle = (rect: Rect, origin: { x: number; y: number }) => {
  const toPixels = (value: number) => `calc(${value}px * var(--pixel-scale))`;
  return {
    left: toPixels(rect.x - origin.x),
    top: toPixels(rect.y - origin.y),
    width: toPixels(rect.w),
    height: toPixels(rect.h)
  };
};

/**
 * The foil of a small card: two canvases, behind and over its sprite, drawn by the foil stage.
 * `spriteRect` is where the sprite is on the card, in art pixels.
 */
export const useSmallCardFoil = ({
  isEnabled,
  effects,
  frame,
  root,
  back,
  front,
  sprite,
  spriteFrame,
  spriteRect,
  stats,
  isDormant
}: {
  isEnabled: MaybeRefOrGetter<boolean>;
  /** the foil options of the card, it has the same crystal as the normal sized one */
  effects: MaybeRefOrGetter<CardArt['foil']>;
  /** the asset of the front of the card, that the foil is laid on */
  frame: MaybeRefOrGetter<string>;
  root: Readonly<Ref<HTMLElement | null>>;
  back: Readonly<Ref<HTMLCanvasElement | null>>;
  front: Readonly<Ref<HTMLCanvasElement | null>>;
  sprite: MaybeRefOrGetter<Nullable<SpriteData>>;
  spriteFrame: MaybeRefOrGetter<number>;
  spriteRect: MaybeRefOrGetter<Rect>;
  /** which stats are shown */
  stats: MaybeRefOrGetter<{
    topRight: boolean;
    bottomLeft: boolean;
    bottomRight: boolean;
  }>;
  isDormant: MaybeRefOrGetter<boolean>;
}) => {
  // It is laid out from the corner of the sprite, by whole pixels, so both are always on the same grid.
  const frontPlate = computed<Rect>(() => {
    const s = toValue(spriteRect);
    const { crystalLightning, crystalSingularity } = toValue(effects);
    const margin =
      crystalLightning || crystalSingularity ? WIDE_MARGIN : FRONT_MARGIN;
    const left = Math.max(Math.min(s.x, 0) - margin, FRONT_LIMITS.left);
    const top = Math.max(Math.min(s.y, 0) - margin, FRONT_LIMITS.top);
    const right = Math.min(
      Math.max(s.x + s.w, CARD_SIZE.w) + margin,
      FRONT_LIMITS.right
    );
    const bottom = Math.min(
      Math.max(s.y + s.h, CARD_SIZE.h) + margin,
      FRONT_LIMITS.bottom
    );
    const x = s.x + Math.floor(left - s.x);
    const y = s.y + Math.floor(top - s.y);
    return {
      x,
      y,
      w: Math.ceil(right - x),
      h: Math.ceil(bottom - y)
    };
  });

  const keepClear = computed<Rect[]>(() => {
    const { topRight, bottomLeft, bottomRight } = toValue(stats);
    return [
      ...(topRight ? [{ x: 62, y: 0, w: 35, h: 23 }] : []),
      ...(bottomLeft ? [{ x: 0, y: 57, w: 35, h: 24 }] : []),
      ...(bottomRight ? [{ x: 62, y: 57, w: 35, h: 24 }] : [])
    ];
  });

  // x and y: where the pointer pushes the card, lift: how far its layers come apart
  const tilt = reactive({ x: 0, y: 0, lift: 0 });
  const isTilted = computed(() => tilt.lift > 0);

  const { isActive, surge } = useFoilActor({
    isEnabled,
    root,
    back,
    front,
    sprite,
    getState: () => ({
      layout: SMALL_CARD_LAYOUT,
      frame: toValue(frame),
      goldFrame: toValue(frame),
      hasDiamonds: !!toValue(effects).crystalDiamonds,
      hasFlames: !!toValue(effects).crystalFlames,
      hasSingularity: !!toValue(effects).crystalSingularity,
      hasLightning: !!toValue(effects).crystalLightning,
      lightningSpeed: toValue(effects).crystalLightningSpeed ?? 1,
      lightningDistance: toValue(effects).crystalLightningDistance ?? 6,
      spriteFrame: toValue(spriteFrame),
      spriteRect: toValue(spriteRect),
      spriteShift: { x: 0, y: 0 },
      frontPlate: frontPlate.value,
      keepClear: keepClear.value,
      maxScale: 4,
      isDormant: toValue(isDormant)
    }),
    onTilt: (x, y, lift) => Object.assign(tilt, { x, y, lift })
  });

  return {
    isActive,
    isTilted,
    tilt,
    backStyle: toStyle(SMALL_CARD_LAYOUT.backPlate, { x: 0, y: 0 }),
    frontStyle: computed(() => toStyle(frontPlate.value, toValue(spriteRect))),
    surge
  };
};
