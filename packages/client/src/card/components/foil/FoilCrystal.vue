<script setup lang="ts">
import { RARITIES, CARD_KINDS } from '@game/engine/src/card/card.enums';
import type { CardKind, Rarity } from '@game/engine/src/card/card.enums';
import { match } from 'ts-pattern';
import type { SpriteData } from '@/assets';
import { CARD_LAYOUT, type Rect } from './small-card/foilLayouts';
import { useFoilActor } from './small-card/useFoilActor';

/**
 * The foil of the small card, on the normal sized one. It adds a plate under everything on the card,
 * and another one over its sprite.
 */
const {
  kind,
  rarity,
  sprite,
  spriteFrame,
  angle,
  hasDiamonds,
  hasFlames,
  hasLightning,
  lightningSpeed = 1,
  lightningDistance = 6
} = defineProps<{
  kind: CardKind;
  rarity: Rarity;
  sprite: SpriteData;
  /** a getter: the card must not render again at each frame of its sprite */
  spriteFrame: () => number;
  /** how much the card is tilted, in degrees */
  angle: { x: number; y: number };
  /** cuts the diamonds painted behind the sprite in crystal, otherwise they stay as they are */
  hasDiamonds?: boolean;
  /** makes the sprite burn */
  hasFlames?: boolean;
  /** makes lightning turn around the sprite */
  hasLightning?: boolean;
  /** how fast it spins: 2 is twice as fast */
  lightningSpeed?: number;
  /** how far from the sprite it is, in art pixels */
  lightningDistance?: number;
}>();

// where CardArt puts the sprite
const SPRITE_BOTTOM = 84;
const spriteRect = computed<Rect>(() => {
  const { w, h } = sprite.frameSize;
  const offset = match(kind)
    .with(CARD_KINDS.SPELL, CARD_KINDS.SECRET, CARD_KINDS.ARTIFACT, () => -15)
    .with(CARD_KINDS.LOCATION, () => 3)
    .with(CARD_KINDS.MINION, () => 0)
    .exhaustive();
  return {
    x: (CARD_LAYOUT.size.w - w) / 2,
    y: SPRITE_BOTTOM - h + offset,
    w,
    h
  };
});

// how far its parallax moves the sprite for each degree of tilt, it must be the same as in CardArt
const PARALLAX = { x: 1.5, y: 1 };

// the lightning turns around the card too when it is far from the sprite
const margin = computed(() =>
  hasLightning ? { x: 24, y: 16 } : { x: 4, y: 4 }
);
// whole pixels away from the sprite, so both are on the same grid
const frontPlate = computed<Rect>(() => {
  const s = spriteRect.value;
  const x = s.x + Math.floor(Math.min(0, s.x) - margin.value.x - s.x);
  const y = s.y + Math.floor(Math.min(0, s.y) - margin.value.y - s.y);
  return {
    x,
    y,
    w: Math.ceil(Math.max(CARD_LAYOUT.size.w, s.x + s.w) - x) + margin.value.x,
    h: Math.ceil(Math.max(CARD_LAYOUT.size.h, s.y + s.h) - y) + margin.value.y
  };
});

// the mana cost, the supply, the faction and the text
const KEEP_CLEAR: Rect[] = [
  { x: 0, y: 0, w: 29, h: 28 },
  { x: 3, y: 28, w: 20, h: 20 },
  { x: 97, y: 0, w: 30, h: 28 },
  { x: 4, y: 92, w: 119, h: 84 }
];

const frames = computed(() =>
  rarity === RARITIES.LEGENDARY
    ? {
        frame: 'ui/card/v3/card-front-legendary-foil',
        goldFrame: 'ui/card/v3/card-front-legendary'
      }
    : {
        frame: 'ui/card/v3/card-front-foil',
        goldFrame: 'ui/card/v3/card-front'
      }
);

const back = useTemplateRef<HTMLCanvasElement>('back');
const front = useTemplateRef<HTMLCanvasElement>('front');

const { isActive } = useFoilActor({
  isEnabled: true,
  root: computed(() => back.value?.closest<HTMLElement>('.card') ?? null),
  back,
  front,
  sprite: () => sprite,
  getState: () => ({
    layout: CARD_LAYOUT,
    ...frames.value,
    hasDiamonds,
    hasFlames,
    hasLightning,
    lightningSpeed,
    lightningDistance,
    spriteFrame: spriteFrame(),
    spriteRect: spriteRect.value,
    spriteShift: {
      x: (angle.y * PARALLAX.x) / 2,
      y: (-angle.x * PARALLAX.y) / 2
    },
    frontPlate: frontPlate.value,
    keepClear: KEEP_CLEAR,
    maxScale: 1,
    isDormant: false
  })
});

const toPixels = (value: number) => `calc(${value}px * var(--pixel-scale))`;
// placed from the middle of the card, like the sprite, so both are rounded the same way
const toStyle = (rect: Rect) => ({
  top: toPixels(rect.y),
  width: toPixels(rect.w),
  height: toPixels(rect.h),
  transform: `translateX(${toPixels(rect.x - CARD_LAYOUT.size.w / 2)})`
});
</script>

<template>
  <!-- without WebGL there is nothing here, and the card keeps its other effects -->
  <canvas
    v-if="isActive"
    ref="back"
    class="foil foil-crystal back"
    :style="toStyle(CARD_LAYOUT.backPlate)"
  />
  <canvas
    v-if="isActive"
    ref="front"
    class="foil foil-crystal parallax"
    :style="{
      ...toStyle(frontPlate),
      '--parallax-strength-x': PARALLAX.x,
      '--parallax-strength-y': PARALLAX.y
    }"
  />
</template>

<style scoped lang="postcss">
.foil-crystal {
  position: absolute;
  left: 50%;
  max-width: none;
  pointer-events: none;
  backface-visibility: hidden;
}

/* over the background of the card, under everything else */
.back {
  z-index: -1;
}

/* the crystal has its own light and its own shadows */
:global(.card-v3:has(.foil-crystal) :is(.sprite-shadow, .card-front > .glare)) {
  display: none;
}
</style>
