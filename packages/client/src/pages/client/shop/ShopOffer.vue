<script setup lang="ts">
import { COSMETIC_KINDS } from '@game/api';
import { assets } from '@/assets';
import BlueprintSmallCard from '@/card/components/BlueprintSmallCard.vue';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import { CARD_SKIN_DISPLAY } from '@/card/card-skin-display';
import { FOIL_EFFECT_DISPLAY } from '@/card/foil-effect-display';
import ShopCard from './ShopCard.vue';
import ShopOfferModal from './ShopOfferModal.vue';
import ShopPrice from './ShopPrice.vue';
import ShopRibbon from './ShopRibbon.vue';
import {
  getBoosterArt,
  getOfferAccent,
  getRealPrice,
  useShopContext,
  type CatalogOffer
} from './useShop';

const {
  offer,
  savings = 0,
  index = 0
} = defineProps<{
  offer: CatalogOffer;
  // how much cheaper than buying the same packs one by one, in percent
  savings?: number;
  index?: number;
}>();

const { gemReferencePack } = useShopContext();

const icon = computed(() =>
  offer.icon ? assets[`shop/${offer.icon}`]?.path : undefined
);

// foil effects are shown on a card rather than with an icon
const foilEffectId = computed(() => {
  const cosmetic = offer.contents.find(reward => reward.type === 'cosmetic');
  return cosmetic?.kind === COSMETIC_KINDS.FOIL_EFFECT
    ? cosmetic.itemId
    : undefined;
});
const showcase = computed(
  () => foilEffectId.value && FOIL_EFFECT_DISPLAY[foilEffectId.value].showcase
);
// card skins are shown on a card too, the normal sized one where they are seen best
const cardSkinId = computed(() => {
  const cosmetic = offer.contents.find(reward => reward.type === 'cosmetic');
  return cosmetic?.kind === COSMETIC_KINDS.CARD_SKIN
    ? cosmetic.itemId
    : undefined;
});
// the foil flares up as the offer is looked at
const foilPreview = useTemplateRef('foilPreview');

// offers of booster packs show the pack itself, stacked when there are several
const boosterArt = computed(() => getBoosterArt(offer, assets));
const stackLayers = computed(() =>
  Math.min(3, boosterArt.value?.quantity ?? 0)
);

const isFree = computed(() => offer.price.every(price => price.amount === 0));
const ownedLabel = computed(() =>
  offer.contents.some(reward => reward.type === 'cosmetic')
    ? 'Owned'
    : 'Purchased'
);

const isDetailsModalOpened = ref(false);
</script>

<template>
  <ShopCard
    :accent="getOfferAccent(offer)"
    :featured="offer.hot && offer.canPurchase"
    :dimmed="!offer.canPurchase"
    :seed="index + offer.sku.length"
    :index="index"
    :aria-label="`${offer.name}, ${offer.canPurchase ? 'see the offer' : ownedLabel.toLowerCase()}`"
    @select="isDetailsModalOpened = true"
    @mouseenter="foilPreview?.surge()"
    @focus="foilPreview?.surge()"
  >
    <template #ribbons>
      <template v-if="offer.canPurchase">
        <ShopRibbon v-if="offer.hot" color="red">Hot!</ShopRibbon>
        <ShopRibbon v-if="isFree" color="gold">Free</ShopRibbon>
        <ShopRibbon v-if="savings" color="green">
          Save {{ savings }}%
        </ShopRibbon>
      </template>
    </template>

    <template #art>
      <div v-if="boosterArt" class="pack-stack">
        <img
          v-for="layer in stackLayers"
          :key="layer"
          :src="boosterArt.path"
          alt=""
          class="pack"
          :class="`layer-${stackLayers - layer}`"
        />
        <span
          v-if="boosterArt.quantity > 1"
          class="pack-count dual-text"
          :data-text="`×${boosterArt.quantity}`"
        >
          ×{{ boosterArt.quantity }}
        </span>
      </div>
      <BlueprintSmallCard
        v-else-if="showcase"
        ref="foilPreview"
        class="foil-preview"
        :blueprint="showcase"
        :foil-effect-id="foilEffectId"
        is-foil
      />
      <BlueprintCard
        v-else-if="cardSkinId"
        class="card-skin-preview"
        :blueprint="CARD_SKIN_DISPLAY[cardSkinId].showcase"
        :card-skin-id="cardSkinId"
        :is-tilt-enabled="false"
      />
      <img v-else-if="icon" :src="icon" alt="" class="offer-icon" />
    </template>

    <h3 class="offer-name dual-text" :data-text="offer.name">
      {{ offer.name }}
    </h3>
    <p class="offer-description">{{ offer.description }}</p>

    <template #footer>
      <div v-if="!offer.canPurchase" class="owned">
        <span class="owned-seal" aria-hidden="true" />
        {{ ownedLabel }}
      </div>
      <div v-else-if="isFree" class="free">
        <span class="free-label dual-text" data-text="Claim">Claim</span>
        <span class="i-mdi-chevron-right free-arrow" aria-hidden="true" />
      </div>
      <div v-else class="prices">
        <template
          v-for="(price, priceIndex) in offer.price"
          :key="price.currency"
        >
          <span v-if="priceIndex > 0" class="or">or</span>
          <ShopPrice
            :amount="price.amount"
            :currency="price.currency"
            :real-price="
              getRealPrice(price.amount, price.currency, gemReferencePack)
            "
          />
        </template>
      </div>
    </template>
  </ShopCard>

  <ShopOfferModal
    v-model:is-opened="isDetailsModalOpened"
    :offer="offer"
    :savings="savings"
  />
</template>

<style scoped lang="postcss">
.offer-icon {
  width: calc(107px * 2);
  height: calc(108px * 2);
  image-rendering: pixelated;
  filter: drop-shadow(0 10px 14px #000c);
}

.pack-stack {
  position: relative;
  display: grid;
  place-items: center;
}

.pack {
  grid-area: 1 / 1;
  width: 190px;
  height: 196px;
  image-rendering: pixelated;
  filter: drop-shadow(0 10px 14px #000c);
  &.layer-1 {
    translate: -10px -6px;
    filter: brightness(0.7) drop-shadow(0 10px 14px #000c);
  }
  &.layer-2 {
    translate: 10px -11px;
    filter: brightness(0.5) drop-shadow(0 10px 14px #000c);
  }
}

.pack-count {
  position: absolute;
  right: -14px;
  bottom: -6px;
  font-family: 'Lato', sans-serif;
  font-size: 2.6rem;
  font-weight: var(--font-weight-9);
  line-height: 1;
  rotate: -8deg;
  --dual-text-stroke: 6px;
  --top-color: #fffbe0;
  --bottom-color: #f2c45a;
}

.foil-preview {
  --pixel-scale: 2;
  filter: drop-shadow(0 10px 14px #000c);
}

.card-skin-preview {
  --pixel-scale: 1;
  filter: drop-shadow(0 10px 14px #000c);
}

.offer-name {
  margin: 0;
  font-family: 'Lato', sans-serif;
  font-size: var(--font-size-4);
  font-weight: var(--font-weight-9);
  line-height: 1.2;
  --dual-text-stroke: 4px;
  --top-color: #fff6d8;
  --bottom-color: #e2b860;
}

.offer-description {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  color: var(--text-2);
  font-size: var(--font-size-0);
  line-height: 1.4;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

.prices {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: var(--size-1) var(--size-3);
}

.or {
  color: var(--text-3);
  font-size: var(--font-size-00);
  font-weight: var(--font-weight-7);
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.owned {
  display: flex;
  align-items: center;
  gap: var(--size-2);
  color: hsl(140 60% 75%);
  font-size: var(--font-size-2);
  font-weight: var(--font-weight-8);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.owned-seal {
  width: 36px;
  height: 36px;
  background: url('@/assets/shop/owned-seal.png') center / contain no-repeat;
  image-rendering: pixelated;
}

.free {
  display: flex;
  align-items: center;
  gap: var(--size-1);
  font-size: var(--font-size-4);
  font-weight: var(--font-weight-9);
  --pixel-scale: 1;
  --dual-text-stroke: 4px;
  --top-color: #e8ffd9;
  --bottom-color: #6fd58a;
}

.free-arrow {
  color: #6fd58a;
  animation: nudge 1s var(--ease-in-out-2) infinite alternate;
}

@keyframes nudge {
  to {
    translate: 4px 0;
  }
}
</style>
