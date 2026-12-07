<script setup lang="ts">
import { isDefined, type Nullable } from '@game/shared';
import { CARD_KINDS, type CardKind } from '@game/engine/src/card/card.enums';
import CardGlare from './CardGlare.vue';
import { useCardTilt } from '../composables/useCardtilt';
import FoilScanlines from './foil/FoilScanlines.vue';
import FoilSheen from './foil/FoilSheen.vue';
import FoilOil from './foil/FoilOil.vue';
import FoilGradient from './foil/FoilGradient.vue';
import FoilLightGradient from './foil/FoilLightGradient.vue';
import FoilGoldenGlare from './foil/FoilGoldenGlare.vue';
import FoilBrightShine from './foil/FoilBrightShine.vue';
import FoilGlitter from './foil/FoilGlitter.vue';
import { type SpriteData } from '@/assets';
import type { CardArt } from '@game/engine/src/card/card-blueprint';
import { match } from 'ts-pattern';
import { ANIMATIONS_NAMES } from '@game/engine/src/game/game.enums.js';
import { useSprite } from '@/shared/composables/useSprite.js';

const {
  card,
  isFoil,
  showStats = false,
  sprite,
  animationSequence,
  spriteScale = 1,
  repeatAnimation = true
} = defineProps<{
  card: {
    id: string;
    art: CardArt;
    kind: CardKind;
    atk?: number | null;
    baseAtk?: number | null;
    hp?: number | null;
    countdown?: number | null;
    maxHp?: number | null;
    baseMaxHp?: number | null;
    commandment?: number | null;
    baseCommandment?: number | null;
    durability?: number | null;
    manaCost?: number | null;
  };
  isFoil?: boolean;
  showStats?: boolean;
  sprite: Nullable<SpriteData>;
  animationSequence?: string[];
  spriteScale?: number;
  repeatAnimation?: boolean;
}>();

const emit = defineEmits<{
  artSequenceEnd: [{ animationSequence: string[] }];
}>();

const root = useTemplateRef('card');
const { pointerStyle } = useCardTilt(root, {
  maxAngle: 10,
  isEnabled: ref(true)
});
const _animationSequence = computed(() => {
  if (animationSequence) return animationSequence;

  return match(card.kind)
    .with(CARD_KINDS.MINION, () => [ANIMATIONS_NAMES.BREATHING])
    .with(
      CARD_KINDS.SPELL,
      CARD_KINDS.ARTIFACT,
      CARD_KINDS.LOCATION,
      CARD_KINDS.SECRET,
      () => [ANIMATIONS_NAMES.DEFAULT]
    )
    .exhaustive();
});

const { activeFrameRect, bgPosition, imageBg, on } = useSprite({
  animationSequence: _animationSequence,
  sprite: computed(() => sprite ?? null),
  kind: computed(() => card.kind),
  scale: spriteScale,
  repeat: computed(() => repeatAnimation),
  scalePositionByPixelScale: true
});

const onSequenceEnd = (e: { animationSequence: string[] }) => {
  emit('artSequenceEnd', e);
};
on('sequenceEnd', onSequenceEnd);

// counts the HP drops, so the HP stat bumps again on each one
const hpHitCount = ref(0);
watch(
  () => card.hp,
  (hp, previousHp) => {
    if (isDefined(hp) && isDefined(previousHp) && hp < previousHp) {
      hpHitCount.value++;
    }
  }
);
</script>

<template>
  <div
    class="small-card"
    :class="card.kind.toLocaleLowerCase()"
    :data-flip-id="`card_${card.id}`"
    ref="card"
  >
    <div class="card-front">
      <div
        class="art"
        v-if="sprite"
        :style="{
          '--bg-position': bgPosition,
          '--width': `${activeFrameRect.width}px`,
          '--height': `${activeFrameRect.height}px`,
          '--sprite-scale': spriteScale,
          '--background-width': `calc(${sprite?.sheetSize.w ?? 0}px * var(--sprite-scale) * var(--pixel-scale))`,
          '--background-height': `calc(${sprite?.sheetSize.h ?? 0}px * var(--sprite-scale) * var(--pixel-scale))`
        }"
      >
        <FoilScanlines v-if="isFoil && card.art.foil.scanlines" />
        <FoilGlitter v-if="isFoil && card.art.foil.glitter" />
        <div class="sprite" />
        <FoilBrightShine v-if="isFoil && card.art.foil.brightShine" />
      </div>

      <template v-if="showStats">
        <div
          v-if="isDefined(card.commandment)"
          class="stat commandment"
          :class="{
            buffed:
              isDefined(card.baseCommandment) &&
              card.commandment > card.baseCommandment,
            debuffed:
              isDefined(card.baseCommandment) &&
              card.commandment < card.baseCommandment
          }"
          data-label="Commandment"
        >
          <div class="dual-text" :data-text="card.commandment">
            {{ card.commandment }}
          </div>
        </div>

        <div
          v-if="isDefined(card.atk)"
          class="stat atk"
          :class="{
            buffed: isDefined(card.baseAtk) && card.atk > card.baseAtk,
            debuffed: isDefined(card.baseAtk) && card.atk < card.baseAtk
          }"
        >
          <div class="dual-text" :data-text="card.atk">
            {{ card.atk }}
          </div>
        </div>

        <div
          v-if="isDefined(card.hp)"
          :key="`hp-${hpHitCount}`"
          class="stat hp"
          :class="{
            'is-hit': hpHitCount > 0,
            buffed: isDefined(card.baseMaxHp) && card.hp > card.baseMaxHp,
            debuffed: isDefined(card.maxHp) && card.hp < card.maxHp
          }"
        >
          <div class="dual-text" :data-text="card.hp">
            {{ card.hp }}
          </div>
        </div>

        <div v-if="isDefined(card.durability)" class="stat durability">
          <div class="dual-text" :data-text="card.durability">
            {{ card.durability }}
          </div>
        </div>

        <div
          v-if="isDefined(card.durability) && showStats"
          class="stat durability"
        >
          <div class="dual-text" :data-text="card.durability">
            {{ card.durability }}
          </div>
        </div>
      </template>

      <template v-if="isFoil">
        <FoilSheen v-if="card.art.foil.sheen" />
        <FoilOil v-if="card.art.foil.oil" />
        <FoilGradient v-if="card.art.foil.gradient" />
        <FoilLightGradient v-if="card.art.foil.lightGradient" />
        <FoilGoldenGlare v-if="card.art.foil.goldenGlare" />
      </template>
      <CardGlare />
    </div>
    <div class="card-back">
      <CardGlare />
    </div>
  </div>
</template>

<style scoped lang="postcss">
.small-card {
  --glare-x: calc(1px * v-bind('pointerStyle?.glareX'));
  --glare-y: calc(1px * v-bind('pointerStyle?.glareY'));
  --foil-oil-x: calc(1px * v-bind('pointerStyle?.foilOilX'));
  --foil-oil-y: calc(1px * v-bind('pointerStyle?.foilOilY'));
  --foil-animated-toggle: ;
  width: calc(var(--card-small-v3-width) * var(--pixel-scale));
  height: calc(var(--card-small-v3-height) * var(--pixel-scale));
  display: grid;
  font-family: 'Lato', sans-serif;
  transform-style: preserve-3d;
  position: relative;
  --art-pixel-scale: calc(2 * var(--pixel-scale));
  --root-pixel-scale: var(--pixel-scale);
  &:hover {
    --foil-x: calc(1% * v-bind('pointerStyle?.foilX'));
    --foil-y: calc(1% * v-bind('pointerStyle?.foilY'));
    --foil-animated-toggle: initial;
  }
  > * {
    grid-column: 1;
    grid-row: 1;
  }

  &.location {
    overflow: hidden;
  }
}

.card-front {
  backface-visibility: hidden;
  background: url('@/assets/ui/card/v3/card-front-small.png');
  background-size: cover;
  color: #fcffcb;
  font-size: 16px;
  position: relative;
  transform-style: preserve-3d;
  --glare-mask: url('@/assets/ui/card/masks/frame-overflow-mask.png');
  --foil-mask: url('@/assets/ui/card/masks/frame-overflow-mask.png');
}

.card-back {
  transform: rotateY(0.5turn);
  backface-visibility: hidden;
  background: url('@/assets/ui/card/v3/card-back-small.png');
  background-size: cover;
  --glare-mask: url('@/assets/ui/card/card_backs/default-small.png');
}

.image {
  position: absolute;
  display: grid;
  transform-origin: center center;
  width: calc(var(--card-small-v2-width) * var(--pixel-scale));
  height: calc(var(--card-small-v2-height) * var(--pixel-scale));
  left: 50%;
  top: 50%;
  translate: -50% -50%;
}

.art-frame {
  position: absolute;
  inset: 0;
  background: url('@/assets/ui/card/v2/art-frame.png');
  background-size: cover;
}

.stat {
  width: calc(32px * var(--pixel-scale));
  height: calc(20px * var(--pixel-scale));
  background-repeat: no-repeat;
  background-size: cover;
  position: absolute;
  font-size: calc(var(--pixel-scale) * 14px);
  text-align: right;
  font-weight: var(--font-weight-9);
  font-family: 'Lato', sans-serif;
  display: grid;
  place-content: center;
  paint-order: stroke fill;
  z-index: 0;
  &.buffed {
    --top-color: var(--green-2);
    --bottom-color: var(--green-6);
  }
  &.debuffed {
    --top-color: var(--red-5);
    --bottom-color: var(--red-9);
  }
}

.atk {
  background-image: url('@/assets/ui/card/v3/attack.png');
  left: calc(1px * var(--pixel-scale));
  bottom: calc(1px * var(--pixel-scale));
  padding-left: calc(25px * var(--pixel-scale));

  --dual-text-offset-y: calc(4px * var(--pixel-scale));
  --dual-text-offset-x: calc(-8px * var(--pixel-scale));
}

/* the HP stat bumps and flares red when it drops */
@keyframes hp-hit {
  0% {
    scale: 1;
  }
  20% {
    scale: 1.7;
    rotate: -8deg;
    filter: brightness(1.8) drop-shadow(0 0 4px red);
  }
  45% {
    scale: 1.2;
    rotate: 5deg;
  }
  100% {
    scale: 1;
    rotate: 0deg;
    filter: none;
  }
}

@keyframes hp-hit-flare {
  20% {
    filter: brightness(1.8) drop-shadow(0 0 4px red);
  }
}

.hp {
  &.is-hit {
    z-index: 1;
    animation: hp-hit 0.5s var(--ease-out-3);
    @media (prefers-reduced-motion: reduce) {
      animation-name: hp-hit-flare;
    }
  }
  background-image: url('@/assets/ui/card/v3/health.png');
  right: calc(1px * var(--pixel-scale));
  bottom: calc(1px * var(--pixel-scale));
  text-align: right;
  padding-left: calc(18px * var(--pixel-scale));
  --dual-text-offset-y: calc(4px * var(--pixel-scale));
  --dual-text-offset-x: calc(-2px * var(--pixel-scale));
}

.commandment {
  background-image: url('@/assets/ui/card/v3/commandment.png');
  right: calc(1px * var(--pixel-scale));
  top: calc(0px * var(--pixel-scale));
  text-align: right;
  padding-left: calc(18px * var(--pixel-scale));
  --dual-text-offset-y: calc(4px * var(--pixel-scale));
  --dual-text-offset-x: calc(-2px * var(--pixel-scale));
}

.durability {
  background-image: url('@/assets/ui/card/v3/durability.png');
  right: calc(1px * var(--pixel-scale));
  bottom: calc(1px * var(--pixel-scale));
  text-align: right;
  padding-left: calc(18px * var(--pixel-scale));
  --dual-text-offset-y: calc(4px * var(--pixel-scale));
  --dual-text-offset-x: calc(-2px * var(--pixel-scale));
}

.mana-cost {
  background-image: url('@/assets/ui/card/v3/mana-cost.png');
  background-repeat: no-repeat;
  background-size: cover;
  width: calc(22px * var(--pixel-scale));
  height: calc(20px * var(--pixel-scale));
  position: absolute;
  top: calc(2px * var(--pixel-scale));
  left: calc(12px * var(--pixel-scale));
  display: grid;
  place-content: center;
  padding-right: calc(0px * var(--pixel-scale));
  padding-top: calc(0px * var(--pixel-scale));
  font-weight: var(--font-weight-7);
  font-size: 10px;
  --dual-text-offset-y: 1px;
  scale: 2;
}

.small-card:not(:hover) .art {
  z-index: 1;
}
.art {
  position: absolute;
  width: calc(var(--pixel-scale) * var(--width));
  height: calc(var(--pixel-scale) * var(--height));
  left: 50%;
  transform: translateX(-50%);
  bottom: calc(10px * var(--pixel-scale));
  pointer-events: none;
  transform-style: preserve-3d;

  .artifact & {
    transform: translateX(-50%) translateY(calc(-16px * var(--pixel-scale)));
  }

  .spell &,
  .secret & {
    transform: translateX(-50%) translateY(calc(-12px * var(--pixel-scale)));
  }
}

.sprite {
  position: absolute;
  inset: 0;
  background: v-bind(imageBg);
  background-position: var(--bg-position);
  background-repeat: no-repeat;
  background-size: var(--background-width) var(--background-height);
  translate: calc(var(--parallax-x, 0)) var(--parallax-y, 0) !important;
  pointer-events: none;
}
</style>
