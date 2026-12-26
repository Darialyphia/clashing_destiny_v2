<script setup lang="ts">
import gsap from 'gsap';
import { COSMETIC_KINDS } from '@game/api';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { assets } from '@/assets';
import { getCardSkinPreviews } from '@/card/card-skin-display';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import { getFoilPreviewCards } from '@/card/foil-effect-display';
import CardStrip from './CardStrip.vue';
import {
  OFFER_CATEGORIES,
  OFFERS,
  type Offer,
  type OfferCategory
} from './prototypeData';
import { centerOf, usePrototype } from './usePrototype';

const {
  scale,
  isCompact,
  wallet,
  bought,
  buy,
  fx,
  shake,
  playSound,
  toast,
  packs,
  isMotionReduced,
  offerId,
  collection,
  deck,
  goTo
} = usePrototype();

const offer = computed(() => OFFERS.find(({ id }) => id === offerId.value)!);
const offers = computed(() =>
  OFFERS.filter(({ category }) => category === offer.value.category)
);
const selectOffer = (next: Offer) => {
  if (offerId.value === next.id) return;
  offerId.value = next.id;
  playSound('whoosh2');
};
const selectCategory = (category: OfferCategory) =>
  selectOffer(OFFERS.find(offer => offer.category === category)!);
const isOwned = computed(() => bought.has(offer.value.id));

// --- what an offer contains
const contentsOf = ({ contents }: Offer) => {
  let packCount = 0;
  let shards = 0;
  for (const reward of contents) {
    if (reward.type === 'boosterPack') packCount += reward.quantity;
    else if (reward.type === 'currency') shards += reward.amount;
  }
  const cosmetic = contents.find(reward => reward.type === 'cosmetic');
  return { packCount, shards, cosmetic };
};
const contents = computed(() => contentsOf(offer.value));
const ART: Partial<Record<OfferCategory, string>> = {
  packs: 'ui/packs/core',
  gems: 'shop/gems-500',
  bundles: 'shop/alpha_welcome_bundle_icon'
};

// --- a card skin or a foil effect is tried on real cards
type Sample = { blueprint: CardBlueprint; isFoil: boolean };
const samplesOf = (item: Offer): Sample[] => {
  const { cosmetic } = contentsOf(item);
  if (!cosmetic) return [];
  return cosmetic.kind === COSMETIC_KINDS.CARD_SKIN
    ? getCardSkinPreviews(cosmetic.itemId)
    : getFoilPreviewCards(cosmetic.itemId)
        .slice(0, 5)
        .map(blueprint => ({ blueprint, isFoil: true }));
};
const samples = computed(() => samplesOf(offer.value));
const sampleIndex = ref(0);
watch(offerId, () => {
  sampleIndex.value = 0;
});
const sample = computed(() => samples.value[sampleIndex.value]);
const cosmeticId = (kind: string, { contents }: Offer) => {
  const reward = contents.find(reward => reward.type === 'cosmetic');
  return reward?.kind === kind ? reward.itemId : undefined;
};
const wear = (item: Offer) => ({
  cardSkinId: cosmeticId(COSMETIC_KINDS.CARD_SKIN, item),
  foilEffectId: cosmeticId(COSMETIC_KINDS.FOIL_EFFECT, item)
});

// --- buying
const COLORS = {
  gold: ['#ffe28a', '#f0b63c', '#fff6cf'],
  gems: ['#ff9fd2', '#d93a8a', '#ffe3f1'],
  shards: ['#ffffff', '#8df0ff', '#4aa8ff']
};
const product = useTemplateRef('product');
const isBuying = ref(false);

const describePurchase = (item: Offer) => {
  const { packCount, shards } = contentsOf(item);
  if (shards) return `${packCount} packs and ${shards} shards added`;
  if (!packCount) return `${item.name} is yours`;
  return `${packCount} ${packCount > 1 ? 'packs' : 'pack'} added. You have ${packs.value}`;
};
const purchase = async (currency: 'gold' | 'gems') => {
  if (isBuying.value) return;
  const item = offer.value;
  const from = centerOf(document.querySelector(`#proto-${currency}`)!);
  if (!buy(item, currency)) {
    playSound('sfx_ui_error');
    toast(`Not enough ${currency}`);
    return;
  }
  isBuying.value = true;
  const to = centerOf(product.value!);
  if (item[currency]) {
    fx.value.flow({
      from,
      to,
      colors: COLORS[currency],
      count: item[currency] > 100 ? 60 : 26
    });
  }
  playSound('sfx_loot_crate_currency_reward_reveal_0');

  // the product swells while the coins hit it, then pops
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
  isBuying.value = false;
  toast(describePurchase(item));
  // the player left the shop in the meantime
  if (!product.value) return;
  fx.value.burst({
    ...to,
    colors: ['#ffffff', '#45e6f5', ...COLORS[currency]],
    count: 110,
    power: 2
  });
  if (contentsOf(item).shards) {
    fx.value.flow({
      from: to,
      to: centerOf(document.querySelector('#proto-shards')!),
      colors: COLORS.shards,
      count: 60
    });
  }
  shake(1.2);
  playSound('sfx_ui_booster_packexplode');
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

/** puts what was just bought on the current deck, and shows it there */
const equip = () => {
  const { cardSkinId, foilEffectId } = wear(offer.value);
  goTo('collection');
  collection.openLook(deck.value.id);
  if (cardSkinId) collection.builder.value.setCardSkin(cardSkinId);
  if (foilEffectId) collection.builder.value.setFoilEffect(foilEffectId);
  toast(`${deck.value.name} now uses ${offer.value.name}`);
};
</script>

<template>
  <main class="shop-section">
    <nav class="categories" data-in="left" aria-label="Categories">
      <button
        v-for="category in OFFER_CATEGORIES"
        :key="category.id"
        :aria-pressed="offer.category === category.id"
        @click="selectCategory(category.id)"
      >
        {{ category.label }}
      </button>
    </nav>

    <ul :key="offer.category" class="offers">
      <li
        v-for="(item, index) in offers"
        :key="item.id"
        data-in="left"
        :style="{ '--i': index }"
      >
        <button :aria-pressed="offerId === item.id" @click="selectOffer(item)">
          <i class="px-frame px-cut" />
          <img
            v-if="ART[item.category]"
            :src="assets[ART[item.category]!].path"
            :class="{ 'is-pixelated': item.category === 'bundles' }"
            alt=""
          />
          <span
            v-else
            class="mini-card"
            :style="{ '--pixel-scale': 0.8 * scale }"
          >
            <BlueprintCard
              v-bind="{ ...wear(item), 'is-foil': item.category === 'foils' }"
              :blueprint="samplesOf(item)[0].blueprint"
              :is-tilt-enabled="false"
            />
          </span>
          <span>
            <strong>{{ item.name }}</strong>
            <small>{{ item.description }}</small>
          </span>
          <em v-if="bought.has(item.id)" class="owned">Owned</em>
          <em v-else-if="item.ribbon">{{ item.ribbon }}</em>
        </button>
      </li>
    </ul>

    <div class="stage" :class="{ 'has-samples': samples.length }">
      <i class="portal" />
      <div ref="product" class="product">
        <Transition name="product" mode="out-in">
          <div :key="`${offer.id}-${sampleIndex}`" class="product-art">
            <div
              v-if="sample"
              class="sample"
              :style="{ '--pixel-scale': (isCompact ? 2.4 : 3) * scale }"
            >
              <BlueprintCard
                v-bind="{ ...wear(offer), 'is-foil': sample.isFoil }"
                :blueprint="sample.blueprint"
              />
            </div>
            <template v-else-if="offer.category === 'bundles'">
              <img
                v-for="n in 3"
                :key="n"
                :src="assets['ui/packs/core'].path"
                alt=""
                class="bundle-pack"
              />
              <strong class="bundle-count">×{{ contents.packCount }}</strong>
              <span class="bundle-shards">
                <img :src="assets['icons/currency-shard'].path" alt="shards" />
                <strong>{{ contents.shards.toLocaleString('en') }}</strong>
              </span>
            </template>
            <template v-else>
              <img :src="assets[ART[offer.category]!].path" alt="" />
              <strong v-if="contents.packCount > 1">
                ×{{ contents.packCount }}
              </strong>
            </template>
          </div>
        </Transition>
      </div>
      <div v-if="samples.length" class="samples" aria-label="Try it on">
        <button
          v-for="(item, index) in samples"
          :key="index"
          :aria-label="`${item.blueprint.name}${item.isFoil ? ', foil' : ''}`"
          :title="`${item.blueprint.name}${item.isFoil ? ', foil' : ''}`"
          :aria-pressed="sampleIndex === index"
          @click="sampleIndex = index"
        >
          <CardStrip :card="item.blueprint" :size="1.4" class="sample-art" />
          <span
            v-if="item.isFoil && offer.category === 'skins'"
            class="foil-tag"
          >
            Foil
          </span>
        </button>
      </div>
    </div>

    <div class="checkout" data-in>
      <h1>{{ offer.name }}</h1>
      <div class="prices">
        <template v-if="isOwned">
          <button
            v-if="contents.cosmetic"
            class="price equip px-cut"
            @click="equip"
          >
            Use it on {{ deck.name }}
          </button>
          <p v-else class="claimed">Claimed</p>
        </template>
        <template v-else>
          <button
            v-if="offer.gold !== undefined"
            class="price gold px-cut"
            :disabled="isBuying"
            :class="{ 'is-short': wallet.gold < offer.gold }"
            @click="purchase('gold')"
          >
            <template v-if="offer.gold === 0">Claim for free</template>
            <template v-else>
              Buy for
              <img :src="assets['icons/currency-gold'].path" alt="gold" />
              {{ offer.gold }}
            </template>
          </button>
          <button
            v-if="offer.gems"
            class="price gems px-cut"
            :disabled="isBuying"
            :class="{ 'is-short': wallet.gems < offer.gems }"
            @click="purchase('gems')"
          >
            Buy for
            <img :src="assets['icons/currency-gem'].path" alt="gems" />
            {{ offer.gems }}
          </button>
          <button
            v-if="offer.euros"
            class="price gems px-cut"
            @click="toast('Checkout isn’t part of this prototype')"
          >
            Buy for {{ offer.euros }}
          </button>
        </template>
      </div>
    </div>
  </main>
</template>

<style scoped lang="postcss">
.categories {
  position: absolute;
  left: 3rem;
  top: 7.5rem;
  display: flex;
  gap: 0.35rem;
  button {
    padding: 0.7rem 1.1rem;
    font-size: 1.2rem;
    font-weight: 700;
    white-space: nowrap;
    background: rgb(from var(--ink) r g b / 0.6);
    transition: translate 0.4s var(--spring);
    &:hover {
      background: var(--raised);
      translate: 0 -0.15rem;
    }
    &[aria-pressed='true'] {
      color: var(--ink);
      background: var(--cyan);
    }
  }
}

.offers {
  position: absolute;
  left: 3rem;
  top: 13rem;
  width: 34rem;
  display: grid;
  gap: 1rem;
  padding: 0;
  list-style: none;
  button {
    --frame-line: rgb(from var(--line) r g b / 0.5);
    position: relative;
    isolation: isolate;
    display: flex;
    align-items: center;
    gap: 1rem;
    width: 100%;
    height: 8.4rem;
    padding-right: 1.5rem;
    transition: translate 0.5s var(--spring);
    > img {
      width: 9.5rem;
      margin-block: -1rem;
      transition: transform 0.5s var(--spring);
      &.is-pixelated {
        width: 8.5rem;
        margin-inline: 0.5rem;
        image-rendering: pixelated;
      }
    }
    &:hover {
      --frame-line: linear-gradient(var(--gold), var(--bronze));
      translate: 0.5rem;
      > img,
      .mini-card {
        transform: scale(1.1) rotate(-4deg);
      }
    }
    &[aria-pressed='true'] {
      --frame-line: linear-gradient(var(--cyan), var(--cyan-deep));
      --frame-fill: linear-gradient(
        90deg,
        color-mix(in srgb, var(--cyan) 22%, var(--surface)),
        var(--surface) 80%
      );
      translate: 1.5rem;
    }
  }
  strong {
    display: block;
    font: 700 1.9rem/1.1 var(--display);
  }
  small {
    display: block;
    font-size: 1.05rem;
    line-height: 1.3;
    color: var(--soft);
  }
  em {
    position: absolute;
    top: -0.6rem;
    right: 1.5rem;
    padding: 0.25rem 0.8rem;
    font-size: 1rem;
    font-weight: 900;
    font-style: normal;
    color: #06281a;
    background: #5fe39b;
    &.owned {
      color: var(--ink);
      background: var(--gold);
    }
  }
}
.mini-card {
  flex: none;
  display: grid;
  place-items: center;
  width: 9rem;
  margin-block: -1.5rem;
  transition: transform 0.5s var(--spring);
}

/* over the portal of the background: see the .shop layer in Scene.vue */
.stage {
  position: absolute;
  /* 63% of a background that covers the window */
  left: calc(50% + 0.13 * max(100vw, 100dvh * 16 / 9));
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

.checkout {
  position: absolute;
  left: 3rem;
  bottom: 3rem;
  h1 {
    font-size: 3.4rem;
    margin-bottom: 1.2rem;
  }
}
.prices {
  display: flex;
  gap: 1rem;
}
.price {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  height: 4.6rem;
  padding-inline: 1.8rem;
  font-size: 1.45rem;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  transition: scale 0.45s var(--spring);
  img {
    height: 2.2rem;
  }
  &.gold {
    color: #2b1a05;
    background: linear-gradient(#ffeeb5, #eebb52 50%, #d6993a 52%, #e4ab49);
  }
  &.gems {
    background: linear-gradient(#ff9fd0, #d63f8d 50%, #b42873 52%, #c93882);
  }
  &.equip {
    color: var(--ink);
    background: linear-gradient(#a5fbff, #38d3ea 50%, #1fb4d4 52%, #38d3ea);
  }
  &:hover {
    scale: 1.06;
  }
  &:active {
    scale: 0.95;
  }
  &.is-short {
    filter: saturate(0.3) brightness(0.75);
  }
}
.claimed {
  height: 4.6rem;
  font-size: 1.4rem;
  line-height: 4.6rem;
  color: var(--gold);
}

.is-compact {
  .categories {
    top: 6.2rem;
  }
  .offers {
    top: 10.4rem;
    gap: 0.6rem;
    button {
      height: 5.9rem;
      > img {
        width: 6.5rem;
      }
    }
    strong {
      font-size: 1.6rem;
    }
  }
  .mini-card {
    height: 5.6rem;
    overflow: hidden;
    margin-block: 0;
    place-items: start center;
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
  .checkout {
    bottom: 1.5rem;
    h1 {
      font-size: 2.2rem;
      margin-bottom: 0.7rem;
    }
  }
  .price {
    height: 4rem;
  }
}
</style>
