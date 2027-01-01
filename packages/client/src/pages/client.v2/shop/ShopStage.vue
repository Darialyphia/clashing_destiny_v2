<script setup lang="ts">
import gsap from 'gsap';
import { CURRENCY_TYPES } from '@game/api';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { assets } from '@/assets';
import { getCardSkinPreviews } from '@/card/card-skin-display';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import { getFoilPreviewCards } from '@/card/foil-effect-display';
import CardStrip from '@/client-v2/components/CardStrip.vue';
import type { OfferPrice } from '@/client-v2/composables/useOfferPurchase';
import { centerOf, useStage } from '@/client-v2/composables/useStage';
import { CURRENCIES, findWallet } from '@/client-v2/currencies';
import BoardPreview from '@/game/battle/BoardPreview.vue';
import type { ShopItem } from './useShopItems';

/** What is being looked at, over the portal of the shop: see the .shop layer in ClientScene.vue. */
const { item, quantity } = defineProps<{
  item: ShopItem | null;
  quantity: number;
}>();

const { scale, isCompact, isMotionReduced, fx, shake, playSound } = useStage();
const packCount = computed(() => (item?.packCount ?? 0) * quantity);

// --- a card skin or a foil effect is tried on real cards
type Sample = { blueprint: CardBlueprint; isFoil: boolean };
const samples = computed<Sample[]>(() => {
  if (item?.cardSkinId) return getCardSkinPreviews(item.cardSkinId);
  if (!item?.foilEffectId) return [];
  return getFoilPreviewCards(item.foilEffectId)
    .slice(0, 5)
    .map(blueprint => ({ blueprint, isFoil: true }));
});
const sampleIndex = ref(0);
watch(
  () => item?.id,
  () => {
    sampleIndex.value = 0;
  }
);
const sample = computed(() => samples.value[sampleIndex.value]);
const nameOf = ({ blueprint, isFoil }: Sample) =>
  `${blueprint.name}${isFoil ? ', foil' : ''}`;

// --- the purchase: the currency flies into the product, that swells and pops
const product = useTemplateRef('product');
const celebrate = async (price: OfferPrice, hasShards: boolean) => {
  if (!product.value) return;
  const wallet = findWallet(price.currency);
  if (price.amount && wallet) {
    fx.value.flow({
      from: centerOf(wallet),
      to: centerOf(product.value),
      colors: price.colors,
      count: price.amount > 100 ? 60 : 26
    });
  }
  playSound('sfx_loot_crate_currency_reward_reveal_0');
  if (!isMotionReduced.value) {
    await gsap
      .timeline()
      .to(
        product.value,
        { scale: 1.16, duration: 0.75, ease: 'power2.in' },
        0.3
      )
      .to(
        product.value,
        { rotate: 4, duration: 0.05, repeat: 13, yoyo: true },
        0.4
      );
  }
  // the player left the shop in the meantime
  if (!product.value) return;
  const at = centerOf(product.value);
  fx.value.burst({
    ...at,
    colors: ['#ffffff', '#45e6f5', ...price.colors],
    count: 110,
    power: 2
  });
  const shards = findWallet(CURRENCY_TYPES.CRAFTING_SHARDS);
  if (hasShards && shards) {
    fx.value.flow({
      from: at,
      to: centerOf(shards),
      colors: CURRENCIES[CURRENCY_TYPES.CRAFTING_SHARDS].colors,
      count: 60
    });
  }
  shake(1.2);
  playSound('sfx_ui_booster_packexplode');
  if (isMotionReduced.value) return;
  gsap.fromTo(
    product.value,
    { scale: 1.4, rotate: 0, filter: 'brightness(4)' },
    {
      scale: 1,
      filter: 'brightness(1)',
      duration: 0.9,
      ease: 'elastic.out(1, 0.45)',
      clearProps: 'all'
    }
  );
};
onBeforeUnmount(() => gsap.killTweensOf(product.value));
defineExpose({ celebrate });
</script>

<template>
  <div class="stage">
    <i class="portal" />
    <div ref="product" class="product">
      <!-- it floats forever: only the transition says when it is gone -->
      <Transition name="product" mode="out-in" type="transition">
        <div v-if="item" :key="`${item.id}-${sampleIndex}`" class="product-art">
          <div
            v-if="sample"
            class="sample"
            :style="{ '--pixel-scale': (isCompact ? 2.4 : 3) * scale }"
          >
            <BlueprintCard
              :blueprint="sample.blueprint"
              :card-skin-id="item.cardSkinId"
              :foil-effect-id="item.foilEffectId"
              v-bind="{ 'is-foil': sample.isFoil }"
            />
          </div>
          <BoardPreview
            v-else-if="item.boardSkinId"
            class="board"
            :skin-id="item.boardSkinId"
          />
          <template v-else-if="packCount && item.shards">
            <img
              v-for="n in 3"
              :key="n"
              :src="assets['ui/packs/core'].path"
              alt=""
              class="bundle-pack"
            />
            <strong class="bundle-count">×{{ packCount }}</strong>
            <span class="bundle-shards">
              <img :src="assets['icons/currency-shard'].path" alt="shards" />
              <strong>{{ item.shards.toLocaleString('en') }}</strong>
            </span>
          </template>
          <template v-else-if="item.image">
            <img :src="item.image" alt="" />
            <strong v-if="packCount > 1" :key="packCount" class="count">
              ×{{ packCount }}
            </strong>
          </template>
        </div>
      </Transition>
    </div>
    <div v-if="samples.length" class="samples" aria-label="Try it on">
      <button
        v-for="(tried, index) in samples"
        :key="index"
        :aria-label="nameOf(tried)"
        :title="nameOf(tried)"
        :aria-pressed="sampleIndex === index"
        @click="sampleIndex = index"
      >
        <CardStrip :card="tried.blueprint" :size="1.4" class="sample-art" />
        <span v-if="tried.isFoil && item?.cardSkinId" class="foil-tag">
          Foil
        </span>
      </button>
    </div>
  </div>
</template>

<style scoped lang="postcss">
.stage {
  position: absolute;
  /* 63% of a background that covers the window */
  left: calc(50% + 0.13 * var(--scene-width));
  top: 50%;
  width: 0;
  height: 0;
}
.portal {
  position: absolute;
  width: 34rem;
  height: 34rem;
  translate: -50% -50%;
  border-radius: 50%;
  background: radial-gradient(
    closest-side,
    #45e6f5b3,
    #2a6fd680 35%,
    #7a3df033 70%,
    #0000
  );
  mix-blend-mode: screen;
  animation: portal 3.2s ease-in-out infinite alternate;
}
@keyframes portal {
  from {
    scale: 0.9;
    opacity: 0.65;
  }
  to {
    scale: 1.08;
    opacity: 1;
  }
}
.product {
  position: absolute;
  width: 24rem;
  height: 24rem;
  left: -12rem;
  top: -12rem;
}
.product-art {
  height: 100%;
  display: grid;
  /* a card is taller than its spot: it overflows evenly */
  grid-template: 100% / 100%;
  place-items: center;
  animation: float 4s ease-in-out infinite;
  > img {
    width: 100%;
    height: 100%;
    min-height: 0;
    object-fit: contain;
    filter: drop-shadow(0 0 1.6rem #45e6f580);
  }
  strong {
    font: 900 5.5rem/1 var(--display);
    text-shadow:
      0 0.3rem 0 var(--ink),
      0 0 1.5rem var(--ink);
  }
  > strong {
    position: absolute;
    right: 1rem;
    bottom: 0.5rem;
  }
}
.product-art > .board {
  width: 54rem;
  max-width: none;
  height: auto;
  outline: 0.25rem solid var(--bronze);
}
.sample {
  filter: drop-shadow(0 0 2rem #45e6f566);
}
.product-art > .bundle-pack {
  position: absolute;
  width: 20rem;
  height: 20rem;
  transform-origin: 50% 90%;
  &:nth-child(1) {
    transform: translate(-5rem, -1rem) rotate(-13deg);
    filter: brightness(0.7);
  }
  &:nth-child(2) {
    transform: translate(5rem, -1rem) rotate(13deg);
    filter: brightness(0.8);
  }
  &:nth-child(3) {
    transform: translateY(-1.6rem);
  }
}
.product-art > .bundle-count {
  right: 0;
  bottom: 5.5rem;
}
.bundle-shards {
  position: absolute;
  bottom: -3rem;
  display: flex;
  align-items: center;
  gap: 0.8rem;
  img {
    height: 5.5rem;
    image-rendering: pixelated;
    filter: drop-shadow(0 0 1rem #45e6f5);
  }
}
@keyframes float {
  50% {
    transform: translateY(-1.1rem) rotate(1.5deg);
  }
}
.product-enter-active {
  transition:
    scale 0.6s var(--spring),
    opacity 0.15s;
}
.product-leave-active {
  transition:
    scale 0.14s ease-in,
    opacity 0.14s;
}
.product-enter-from,
.product-leave-to {
  scale: 0.2;
  opacity: 0;
}

.samples {
  position: absolute;
  top: 19.5rem;
  left: 0;
  width: max-content;
  translate: -50%;
  display: flex;
  gap: 0.5rem;
  button {
    position: relative;
    background: rgb(from var(--ink) r g b / 0.7);
    outline: 0.16rem solid rgb(from var(--line) r g b / 0.5);
    transition: translate 0.4s var(--spring);
    .sample-art {
      width: 4.6rem;
      height: 4.6rem;
    }
    &:hover {
      translate: 0 -0.3rem;
      outline-color: var(--gold);
    }
    &[aria-pressed='true'] {
      outline-color: var(--cyan);
      background: color-mix(in srgb, var(--cyan) 22%, var(--surface));
    }
  }
}
.foil-tag {
  position: absolute;
  inset: auto 0 0;
  font-size: 0.95rem;
  font-weight: 700;
  text-align: center;
  background: rgb(from var(--ink) r g b / 0.8);
}
.count {
  animation: count 0.45s var(--spring);
}
@keyframes count {
  from {
    transform: scale(1.5);
  }
}

.is-compact {
  .product-art > .board {
    width: 42rem;
  }
  /* next to the card: Play is in the way under it */
  .samples {
    top: 0;
    left: -14rem;
    translate: -50% -50%;
    flex-direction: column;
    .sample-art {
      width: 4rem;
      height: 4rem;
    }
  }
}
</style>
