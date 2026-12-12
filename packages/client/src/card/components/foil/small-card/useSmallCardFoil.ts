import type { MaybeRefOrGetter, Ref } from 'vue';
import type { SpriteData } from '@/assets';
import { clamp, type Nullable } from '@game/shared';
import { CARD_RECT, FoilActor, getFoilStage } from './foilStage';
import type { FoilDrawing, Rect } from './foilRenderer';

// the back plate overflows the card, for what leaks out of it
const BACK_RECT: Rect = { x: -28, y: -40, w: 153, h: 145 };
// how far around the card the front plate can go to follow its sprite
const FRONT_LIMITS = { left: -36, top: -64, right: 133, bottom: 101 };
const FRONT_MARGIN = 4;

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
  root: Readonly<Ref<HTMLElement | null>>;
  back: Readonly<Ref<HTMLCanvasElement | null>>;
  front: Readonly<Ref<HTMLCanvasElement | null>>;
  sprite: MaybeRefOrGetter<Nullable<SpriteData>>;
  spriteFrame: MaybeRefOrGetter<number>;
  spriteRect: MaybeRefOrGetter<Rect>;
  stats: MaybeRefOrGetter<FoilDrawing['stats']>;
  isDormant: MaybeRefOrGetter<boolean>;
}) => {
  const isActive = computed(
    () => toValue(isEnabled) && !!toValue(sprite) && getFoilStage() !== null
  );

  // It is laid out from the corner of the sprite, by whole pixels, so both are always on the same grid.
  const frontRect = computed<Rect>(() => {
    const s = toValue(spriteRect);
    const left = Math.max(
      Math.min(s.x, CARD_RECT.x) - FRONT_MARGIN,
      FRONT_LIMITS.left
    );
    const top = Math.max(
      Math.min(s.y, CARD_RECT.y) - FRONT_MARGIN,
      FRONT_LIMITS.top
    );
    const right = clamp(s.x + s.w, CARD_RECT.w, FRONT_LIMITS.right);
    const bottom = clamp(s.y + s.h, CARD_RECT.h, FRONT_LIMITS.bottom);
    const x = s.x + Math.floor(left - s.x);
    const y = s.y + Math.floor(top - s.y);
    return {
      x,
      y,
      w: Math.ceil(right - x) + FRONT_MARGIN,
      h: Math.ceil(bottom - y) + FRONT_MARGIN
    };
  });

  // x and y: where the pointer pushes the card, lift: how far its layers come apart
  const tilt = reactive({ x: 0, y: 0, lift: 0 });
  const isTilted = computed(() => tilt.lift > 0);

  let actor: FoilActor | null = null;

  watch(
    [isActive, root, back, front, () => toValue(sprite)],
    ([active, rootEl, backEl, frontEl, spriteData], _, onCleanup) => {
      const stage = active ? getFoilStage() : null;
      if (!stage || !rootEl || !backEl || !frontEl || !spriteData) return;

      const created = new FoilActor({
        root: rootEl,
        back: backEl,
        front: frontEl,
        getState: () => ({
          sprite: spriteData,
          spriteFrame: toValue(spriteFrame),
          spriteRect: toValue(spriteRect),
          backRect: BACK_RECT,
          frontRect: frontRect.value,
          stats: toValue(stats),
          isDormant: toValue(isDormant)
        }),
        onTilt: (x, y, lift) => Object.assign(tilt, { x, y, lift })
      });
      actor = created;
      stage.sprites.acquire(spriteData);
      stage.add(created);

      onCleanup(() => {
        stage.remove(created);
        stage.sprites.release(spriteData);
        Object.assign(tilt, { x: 0, y: 0, lift: 0 });
        actor = null;
      });
    },
    { immediate: true, flush: 'post' }
  );

  return {
    isActive,
    isTilted,
    tilt,
    backStyle: toStyle(BACK_RECT, CARD_RECT),
    frontStyle: computed(() => toStyle(frontRect.value, toValue(spriteRect))),
    surge: () => actor?.surge()
  };
};
