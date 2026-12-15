<script setup lang="ts">
import {
  type CardKind,
  type Rarity,
  type CardSpeed,
  CARD_KINDS
} from '@game/engine/src/card/card.enums';
import type { FactionId } from '@game/engine/src/card/factions/factions';
import { isDefined, type Nullable } from '@game/shared';
import CardGlare from '../CardGlare.vue';
import { useCardTilt } from '../../composables/useCardtilt';
import type { CardArt } from '@game/engine/src/card/card-blueprint';
import FoilSheen from '../foil/FoilSheen.vue';
import FoilOil from '../foil/FoilOil.vue';
import FoilGradient from '../foil/FoilGradient.vue';
import FoilScanlines from '../foil/FoilScanlines.vue';
import FoilLightGradient from '../foil/FoilLightGradient.vue';
import FoilGoldenGlare from '../foil/FoilGoldenGlare.vue';
import FoilGlitter from '../foil/FoilGlitter.vue';
import FoilBrightShine from '../foil/FoilBrightShine.vue';
import ManaCost from './ManaCost.vue';
// import CardLevel from './CardLevel.vue';
import Stats from './Stats.vue';
import CardName from './CardName.vue';
import Description from './Description.vue';
import CardArtComponent from './CardArt.vue';
import CardRarity from './Rarity.vue';
import { assets, type SpriteData } from '@/assets';
import FoilAuroraBorder from '../foil/FoilAuroraBorder.vue';
import FoilCRT from '../foil/FoilCRT.vue';
import FoilRain from '../foil/FoilRain.vue';
import FoilStarfield from '../foil/FoilStarfield.vue';
import FoilEmboss from '../foil/FoilEmboss.vue';
import { match } from 'ts-pattern';
import { ANIMATIONS_NAMES } from '@game/engine/src/game/game.enums.js';
import FoilBluespark from '../foil/FoilBluespark.vue';
import FoilCrystal from '../foil/FoilCrystal.vue';
import FactionCrest from './FactionCrest.vue';
import {
  getCardFrontTemplate,
  getCardSkinAssetKey
} from '@/card/card-skin-assets';

const {
  card,
  sprite,
  isFoil,
  isAnimated = true,
  maxTiltAngle = 30,
  isTiltEnabled = true,
  animationSequence,
  cardSkinId = 'default'
} = defineProps<{
  card: {
    id: string;
    name: string;
    description: string;
    art: CardArt;
    kind: CardKind;
    manaCost?: number | string | null;
    manaSupply?: number | string | null;
    baseManaSupply?: number | string | null;
    baseManaCost?: number | string | null;
    level?: number | null;
    exp?: number | null;
    rarity: Rarity;
    atk?: number | string | null;
    hp?: number | string | null;
    durability?: number | null;
    abilities?: string[];
    faction?: FactionId | null;
    subKind?: string | null;
    tags?: string[];
    speed?: CardSpeed;
    commandment?: number | string | null;
  };
  sprite: Nullable<SpriteData>;
  isFoil?: boolean;
  isAnimated?: boolean;
  maxTiltAngle?: number;
  isTiltEnabled?: boolean;
  animationSequence?: string[];
  cardSkinId?: string;
}>();

const root = useTemplateRef('card');
const cardArt = useTemplateRef('cardArt');
const getSpriteFrame = () => cardArt.value?.currentFrame ?? 0;

const { pointerStyle, angle, onMousemove, onMouseleave, onMouseEnter } =
  useCardTilt(root, {
    maxAngle: maxTiltAngle,
    isEnabled: computed(() => isTiltEnabled && isFoil)
  });

const frontBg = computed(
  () =>
    assets[
      getCardSkinAssetKey(
        cardSkinId,
        getCardFrontTemplate({ rarity: card.rarity, isFoil: !!isFoil })
      )
    ].css
);
const kindBg = computed(() => {
  return assets[`ui/card/kind-${card.kind.toLowerCase()}`].css;
});

const spriteImage = computed(() => {
  return (assets[card.art.sprite] ?? assets[card.art.main]).css;
});

const isHovered = ref(false);
const handleMousemove = (e: MouseEvent) => {
  isHovered.value = true;
  onMousemove(e);
};
const handleMouseleave = () => {
  isHovered.value = false;
  onMouseleave();
};

const _animationSequence = computed(() => {
  if (!isAnimated) return undefined;
  if (animationSequence) return animationSequence;

  return match(card.kind)
    .with(CARD_KINDS.MINION, () =>
      isHovered.value
        ? [ANIMATIONS_NAMES.ATTACK, ANIMATIONS_NAMES.IDLE]
        : [ANIMATIONS_NAMES.BREATHING]
    )
    .with(CARD_KINDS.SPELL, CARD_KINDS.ARTIFACT, CARD_KINDS.SECRET, () =>
      isHovered.value ? [ANIMATIONS_NAMES.ACTIVE] : [ANIMATIONS_NAMES.DEFAULT]
    )
    .with(CARD_KINDS.LOCATION, () => [ANIMATIONS_NAMES.DEFAULT])
    .exhaustive();
});
</script>

<template>
  <div
    class="card-perspective-wrapper card-v3"
    :class="{ 'is-hovered': isHovered }"
    @mousemove="handleMousemove"
    @mouseenter="onMouseEnter"
    @mouseleave="handleMouseleave"
    @pointerenter="onMouseEnter"
    @pointerleave="handleMouseleave"
    @pointermove="handleMousemove"
  >
    <div
      ref="card"
      class="card"
      :class="[
        card.kind.toLocaleLowerCase(),
        isAnimated && 'animated',
        card.art.isFullArt && 'full-art'
      ]"
      :data-flip-id="`card_${card.id}`"
    >
      <div class="card-front">
        <ManaCost
          v-if="isDefined(card.manaCost)"
          :cost="card.manaCost"
          :baseCost="card.baseManaCost ?? card.manaCost"
          :mana-supply="card.manaSupply"
          :base-mana-supply="card.baseManaSupply ?? card.manaSupply"
        />
        <!-- <CardSupplyExp
          v-if="isDefined(card.manaSupply) || isDefined(card.exp)"
          :mana-supply="card.manaSupply"
          :base-mana-supply="card.baseManaSupply ?? card.manaSupply"
          :exp="card.exp"
        /> -->
        <FactionCrest v-if="isDefined(card.faction)" :faction="card.faction" />
        <CardArtComponent
          v-if="sprite"
          ref="cardArt"
          class="card-art"
          :art="card.art"
          :sprite="sprite"
          :kind="card.kind"
          :animation-sequence="_animationSequence"
        />
        <template v-if="isFoil">
          <FoilCrystal
            v-if="card.art.foil.crystal && sprite"
            :kind="card.kind"
            :rarity="card.rarity"
            :sprite="sprite"
            :sprite-frame="getSpriteFrame"
            :angle="angle"
            :has-diamonds="card.art.foil.crystalDiamonds"
            :has-flames="card.art.foil.crystalFlames"
            :has-lightning="card.art.foil.crystalLightning"
            :has-singularity="card.art.foil.crystalSingularity"
            :lightning-speed="card.art.foil.crystalLightningSpeed"
            :lightning-distance="card.art.foil.crystalLightningDistance"
            :card-skin-id="cardSkinId"
          />
          <FoilRain v-if="card.art.foil.rain" />
          <FoilStarfield v-if="card.art.foil.starField" />
          <FoilSheen v-if="card.art.foil.sheen" />
          <FoilOil v-if="card.art.foil.oil" />
          <FoilGradient v-if="card.art.foil.gradient" />
          <FoilLightGradient v-if="card.art.foil.lightGradient" />
          <FoilGoldenGlare v-if="card.art.foil.goldenGlare" />
          <FoilGlitter v-if="card.art.foil.glitter" />
          <FoilEmboss v-if="card.art.foil.emboss" />
          <FoilBrightShine v-if="card.art.foil.brightShine" />
          <FoilScanlines v-if="card.art.foil.scanlines" />
          <FoilAuroraBorder v-if="card.art.foil.auroraBorder" />
          <FoilCRT v-if="card.art.foil.crt" />
          <FoilBluespark v-if="card.art.foil.blueSpark" />
        </template>
        <!--<CardLevel v-if="isDefined(card.level)" :level="card.level" />-->

        <CardRarity :rarity="card.rarity" />

        <CardName :name="card.name" />

        <div class="kind parallax" />
        <!-- <div class="tags parallax">
          {{ uppercaseFirstLetter(card.kind.toLocaleLowerCase()) }}

          <div>
            <span v-if="isDefined(card.subKind)">
              - {{ uppercaseFirstLetter(card.subKind.toLocaleLowerCase()) }}
            </span>
            <span v-if="isDefined(card.tags)" class="tags">
              <template v-if="card.tags?.length">|</template>
              {{ card.tags.join('| ') }}
            </span>
          </div>
        </div> -->
        <Description
          :description="card.description"
          :abilities="card.abilities ?? []"
        />
        <Stats
          :atk="card.atk ?? null"
          :hp="card.hp ?? null"
          :durability="card.durability ?? null"
          :commandment="card.commandment ?? null"
        />

        <CardGlare />
      </div>
      <div class="card-back">
        <CardGlare />
      </div>
    </div>
  </div>
</template>

<style scoped lang="postcss">
@property --foil-x {
  syntax: '<percentage>';
  inherits: true;
  initial-value: 0%;
}
@property --foil-y {
  syntax: '<percentage>';
  inherits: true;
  initial-value: 0%;
}

.card-perspective-wrapper {
  position: relative;
  transform-style: preserve-3d;
  align-self: start;
  transition: filter 0.3s;
  touch-action: pan-y;
}

.card {
  --glare-x: calc(1px * v-bind('pointerStyle?.glareX'));
  --glare-y: calc(1px * v-bind('pointerStyle?.glareY'));

  --foil-oil-x: calc(1px * v-bind('pointerStyle?.foilOilX'));
  --foil-oil-y: calc(1px * v-bind('pointerStyle?.foilOilY'));
  /* --pointer-from-center: calc(1% * v-bind('pointerStyle?.pointerFromCenter')); */
  width: calc(var(--card-v3-width) * var(--pixel-scale));
  height: calc(var(--card-v3-height) * var(--pixel-scale));
  display: grid;
  font-family: 'Lato', sans-serif;
  transform-style: preserve-3d;
  position: relative;

  --foil-animated-toggle: ;
  .card-perspective-wrapper.is-hovered:has(.foil) &.animated {
    --foil-x: calc(1% * v-bind('pointerStyle?.foilX'));
    --foil-y: calc(1% * v-bind('pointerStyle?.foilY'));
    --foil-animated-toggle: initial;

    transform: rotateY(calc(1deg * v-bind('angle.y')))
      rotateX(calc(1deg * v-bind('angle.x')));
  }

  .card-perspective-wrapper:not(.is-hovered):has(.foil) &.animated {
    transition: transform 0.5s;
  }

  > * {
    grid-column: 1;
    grid-row: 1;
  }
}

.card-front {
  backface-visibility: hidden;
  background: v-bind(frontBg);
  background-size: cover;
  color: #fcfcfc;
  font-size: calc(var(--pixel-scale) * 8px);
  padding: 1rem;
  position: relative;
  transform-style: preserve-3d;
  position: relative;
  &.full-art {
    text-shadow: 0 0 10px black;
    background: none;
  }

  --glare-mask: url('@/assets/ui/card/masks/card-v3.png');
  --foil-mask: url('@/assets/ui/card/masks/card-v3.png');
  --art-mask: v-bind(spriteImage);
  --art-mask-size: cover;
  --art-mask-position: center;
  --art-mask-position: calc(2px * var(--pixel-scale))
    calc(2px * var(--pixel-scale));

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    mix-blend-mode: color-dodge;
    opacity: 0.2;
    mask-size: cover;
    z-index: -1;
    pointer-events: none;
  }
}

.card.animated:has(.foil):deep(.parallax) {
  --parallax-strength: 0.7;
  --_parallax-strength-x: calc(
    var(--parallax-strength-x, var(--parallax-strength)) * var(--pixel-scale) /
      2
  );
  --_parallax-strength-y: calc(
    var(--parallax-strength-y, var(--parallax-strength)) * var(--pixel-scale) /
      2
  );
  --parallax-x: calc(v-bind('angle.y') * var(--_parallax-strength-x) * 1px);
  --parallax-y: calc(v-bind('angle.x') * var(--_parallax-strength-y) * -1px);
  --_parallax-offset-x: var(--parallax-offset-x, 0px);
  --_parallax-offset-y: var(--parallax-offset-y, 0px);
  translate: calc(var(--_parallax-offset-x) + var(--parallax-x))
    calc(var(--parallax-y) + var(--_parallax-offset-y));
}

.card-back {
  transform: rotateY(0.5turn);
  backface-visibility: hidden;
  background: url('@/assets/ui/card/v3/card-back.png');
  background-size: cover;
  --glare-mask: url('@/assets/ui/card/v3/card-back.png');
  --foil-mask: url('@/assets/ui/card/v3/card-back.png');
}

@property --foil-image-shadow-hue {
  syntax: '<number>';
  inherits: true;
  initial-value: 0;
}

/* .card-front:hover .card-art {
  z-index: 1;
} */

.text-separator {
  margin-top: calc(3px * var(--pixel-scale));
  display: flex;
  gap: var(--size-2);
  align-items: center;
  color: black;
  font-size: calc(var(--pixel-scale) * 4.5px);
  text-transform: uppercase;
  font-weight: var(--font-weight-7);
  font-family: 'Lato', sans-serif;
  opacity: 0.5;
  &::before,
  &::after {
    content: '';
    display: block;
    width: 100%;
    height: calc(0.5px * var(--pixel-scale));
    background: black;
    flex: 1;
    opacity: 0.5;
  }
}

.kind {
  position: absolute;
  bottom: 0;
  right: 0;
  width: calc(16px * var(--pixel-scale));
  aspect-ratio: 1;
  background: v-bind(kindBg);
  background-size: cover;
}

.tags {
  position: absolute;
  width: fit-content;
  display: flex;
  gap: calc(2px * var(--pixel-scale));
  font-size: calc(var(--pixel-scale) * 11px);
  top: calc(194px * var(--pixel-scale));
  left: 50%;
  transform: translateX(-50%);
  color: #e9d8c0;
  text-shadow: 0 0 0.75rem black;
  -webkit-text-stroke: 2px black;
  paint-order: stroke fill;
}
</style>
