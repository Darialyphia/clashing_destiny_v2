<script setup lang="ts">
import { isDefined, type Nullable } from '@game/shared';
import { CARD_KINDS, type CardKind } from '@game/engine/src/card/card.enums';
import CardGlare from './CardGlare.vue';
import { useCardTilt } from '../composables/useCardtilt';
import FoilSheen from './foil/FoilSheen.vue';
import { useSmallCardFoil } from './foil/small-card/useSmallCardFoil';
import { assets, type SpriteData } from '@/assets';
import { getCardSkinAssetKey } from '@/card/card-skin-assets';
import type { CardArt } from '@game/engine/src/card/card-blueprint';
import { match } from 'ts-pattern';
import { ANIMATIONS_NAMES } from '@game/engine/src/game/game.enums.js';
import { useSprite } from '@/shared/composables/useSprite.js';

const {
  card,
  isFoil,
  isFoilDormant = false,
  showStats = false,
  sprite,
  animationSequence,
  spriteScale = 1,
  repeatAnimation = true,
  cardSkinId = 'default'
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
  // the foil stops shining, e.g. while the card is exhausted
  isFoilDormant?: boolean;
  showStats?: boolean;
  sprite: Nullable<SpriteData>;
  animationSequence?: string[];
  spriteScale?: number;
  repeatAnimation?: boolean;
  cardSkinId?: string;
}>();

const frontBgKey = computed(() => getCardSkinAssetKey(cardSkinId, 'small'));
const frontBg = computed(() => assets[frontBgKey.value].css);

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

const { activeFrameRect, bgPosition, currentFrame, imageBg, on } = useSprite({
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

// where the CSS below puts the sprite on the card
const CARD_SIZE = { w: 97, h: 81 };
const SPRITE_BOTTOM = 10;
const spriteRect = computed(() => {
  const { width: w, height: h } = activeFrameRect.value;
  const offset = match(card.kind)
    .with(CARD_KINDS.ARTIFACT, () => -16)
    .with(CARD_KINDS.SPELL, CARD_KINDS.SECRET, () => -12)
    .with(CARD_KINDS.MINION, CARD_KINDS.LOCATION, () => 0)
    .exhaustive();
  return {
    x: (CARD_SIZE.w - w) / 2,
    y: CARD_SIZE.h - SPRITE_BOTTOM - h + offset,
    w,
    h
  };
});

const {
  isActive: isFoilActive,
  isTilted: isFoilTilted,
  tilt: foilTilt,
  backStyle: foilBackStyle,
  frontStyle: foilFrontStyle,
  surge: surgeFoil
} = useSmallCardFoil({
  isEnabled: () => !!isFoil,
  effects: () => card.art.foil,
  frame: frontBgKey,
  isDormant: () => isFoilDormant,
  root,
  back: useTemplateRef<HTMLCanvasElement>('foilBack'),
  front: useTemplateRef<HTMLCanvasElement>('foilFront'),
  sprite: () => sprite,
  spriteFrame: currentFrame,
  spriteRect,
  stats: () => ({
    topRight: showStats && isDefined(card.commandment),
    bottomLeft: showStats && isDefined(card.atk),
    bottomRight: showStats && (isDefined(card.hp) || isDefined(card.durability))
  })
});

// the foil flares up when the card attacks
watch(
  () => _animationSequence.value[0],
  animation => {
    if (animation === ANIMATIONS_NAMES.ATTACK) surgeFoil();
  }
);

defineExpose({
  /** makes the foil flare up, as when the card attacks */
  surge: () => surgeFoil()
});

// counts each stat's changes, so it bumps again on each one: up and green for a gain, red for a loss
type BumpedStat = 'commandment' | 'atk' | 'hp';
const statBumps = reactive<
  Record<BumpedStat, { count: number; direction: 'up' | 'down' }>
>({
  commandment: { count: 0, direction: 'up' },
  atk: { count: 0, direction: 'up' },
  hp: { count: 0, direction: 'down' }
});
(['commandment', 'atk', 'hp'] as const).forEach(stat => {
  watch(
    () => card[stat],
    (value, previous) => {
      if (!isDefined(value) || !isDefined(previous) || value === previous) {
        return;
      }
      statBumps[stat].count++;
      statBumps[stat].direction = value > previous ? 'up' : 'down';
    }
  );
});
const bumpClass = (stat: BumpedStat) =>
  statBumps[stat].count > 0 ? `bump-${statBumps[stat].direction}` : null;
</script>

<template>
  <div
    class="small-card"
    :class="[
      card.kind.toLocaleLowerCase(),
      { foil: isFoilActive, 'foil-tilted': isFoilTilted }
    ]"
    :data-flip-id="`card_${card.id}`"
    ref="card"
  >
    <div
      class="card-front"
      :style="
        isFoilTilted && {
          '--foil-tilt-x': foilTilt.x,
          '--foil-tilt-y': foilTilt.y,
          '--foil-lift': foilTilt.lift
        }
      "
    >
      <canvas
        v-if="isFoilActive"
        ref="foilBack"
        class="foil-plate"
        :style="foilBackStyle"
      />
      <!-- on the background of the card, behind its sprite and its stats -->
      <slot name="behind-art" />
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
        <div class="sprite">
          <canvas
            v-if="isFoilActive"
            ref="foilFront"
            class="foil-plate"
            :style="foilFrontStyle"
          />
        </div>
      </div>

      <template v-if="showStats">
        <div
          v-if="isDefined(card.commandment)"
          :key="`commandment-${statBumps.commandment.count}`"
          class="stat commandment"
          :class="[
            bumpClass('commandment'),
            {
              buffed:
                isDefined(card.baseCommandment) &&
                card.commandment > card.baseCommandment,
              debuffed:
                isDefined(card.baseCommandment) &&
                card.commandment < card.baseCommandment
            }
          ]"
          data-label="Commandment"
        >
          <div class="dual-text" :data-text="card.commandment">
            {{ card.commandment }}
          </div>
        </div>

        <div
          v-if="isDefined(card.atk)"
          :key="`atk-${statBumps.atk.count}`"
          class="stat atk"
          :class="[
            bumpClass('atk'),
            {
              buffed: isDefined(card.baseAtk) && card.atk > card.baseAtk,
              debuffed: isDefined(card.baseAtk) && card.atk < card.baseAtk
            }
          ]"
        >
          <div class="dual-text" :data-text="card.atk">
            {{ card.atk }}
          </div>
        </div>

        <div
          v-if="isDefined(card.hp)"
          :key="`hp-${statBumps.hp.count}`"
          class="stat hp"
          :class="[
            bumpClass('hp'),
            {
              buffed: isDefined(card.baseMaxHp) && card.hp > card.baseMaxHp,
              debuffed: isDefined(card.maxHp) && card.hp < card.maxHp
            }
          ]"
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

      <!-- for the browsers that cannot draw the real one -->
      <FoilSheen v-if="isFoil && !isFoilActive" />
      <CardGlare v-if="!isFoilActive" />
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

  &.location:not(.foil) {
    overflow: hidden;
  }

  /* flat: the leaning card must not sink into the board, only its own layers have depth */
  &.foil-tilted {
    transform-style: flat;
    z-index: 1;
  }
}

.card-front {
  backface-visibility: hidden;
  background: v-bind(frontBg);
  background-size: cover;
  color: #fcffcb;
  font-size: 16px;
  position: relative;
  transform-style: preserve-3d;
  --glare-mask: url('@/assets/ui/card/masks/frame-overflow-mask.png');
  --foil-mask: url('@/assets/ui/card/masks/frame-overflow-mask.png');

  .foil-tilted > & {
    transform: perspective(calc(380px * var(--pixel-scale)))
      translateZ(calc(14px * var(--pixel-scale) * var(--foil-lift)))
      rotateX(calc(-17deg * var(--foil-tilt-y)))
      rotateY(calc(17deg * var(--foil-tilt-x)));
  }
}

.foil-plate {
  position: absolute;
  max-width: none;
  pointer-events: none;
  backface-visibility: hidden;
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

/* a stat bumps and flares when it changes: red when it drops, green when it rises */
@keyframes stat-down {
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

@keyframes stat-down-flare {
  20% {
    filter: brightness(1.8) drop-shadow(0 0 4px red);
  }
}

@keyframes stat-up {
  0% {
    scale: 1;
  }
  25% {
    scale: 1.8;
    translate: 0 calc(-4px * var(--pixel-scale));
    filter: brightness(2) drop-shadow(0 0 5px var(--green-4));
  }
  55% {
    scale: 1.15;
    translate: 0 0;
    filter: brightness(1.4) drop-shadow(0 0 3px var(--green-4));
  }
  100% {
    scale: 1;
    filter: none;
  }
}

@keyframes stat-up-flare {
  25% {
    filter: brightness(2) drop-shadow(0 0 5px var(--green-4));
  }
}

.stat {
  &.bump-down {
    z-index: 1;
    animation: stat-down 0.5s var(--ease-out-3);
    @media (prefers-reduced-motion: reduce) {
      animation-name: stat-down-flare;
    }
  }
  &.bump-up {
    z-index: 1;
    animation: stat-up 0.6s var(--ease-out-3);
    @media (prefers-reduced-motion: reduce) {
      animation-name: stat-up-flare;
    }
  }
}

.hp {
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
/* the sprite comes out of the card, and the stats stay in front of it */
.foil-tilted .art {
  translate: 0 0 calc(20px * var(--pixel-scale) * var(--foil-lift));
}
.foil-tilted .stat {
  translate: 0 0 calc(26px * var(--pixel-scale) * var(--foil-lift));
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
