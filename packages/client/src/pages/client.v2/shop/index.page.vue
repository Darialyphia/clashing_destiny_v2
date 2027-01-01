<script setup lang="ts">
import { useRouteQuery } from '@vueuse/router';
import { useAuthedQuery } from '@/auth/composables/useAuth';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import { getCardSkinPreviews } from '@/card/card-skin-display';
import { getFoilPreviewCards } from '@/card/foil-effect-display';
import {
  useOfferPurchase,
  type OfferPrice
} from '@/client-v2/composables/useOfferPurchase';
import { useStage } from '@/client-v2/composables/useStage';
import { getPackForShortfall } from '@/pages/client/shop/useShop';
import BoardPreview from '@/game/battle/BoardPreview.vue';
import { SHOP_GEMS_CATEGORY } from '@/player/composables/usePremiumCurrency';
import { useToast } from '@/ui/composables/useToast';
import { api, SHOP_CATEGORIES } from '@game/api';
import ShopCheckout from './ShopCheckout.vue';
import ShopStage from './ShopStage.vue';
import { useShopItems, type ShopItem } from './useShopItems';

definePage({
  name: 'ClientV2Shop',
  meta: {
    requiresAuth: true
  }
});

const { scale, playSound } = useStage();
const { add: addToast } = useToast();
const { shelves, gemPacks, gemReference } = useShopItems();

// --- what is looked at: in the url, so that other pages can link to it
const shelfId = useRouteQuery<string | undefined>('category');
const itemId = useRouteQuery<string | undefined>('offer');
const shelf = computed(
  () => shelves.value.find(({ id }) => id === shelfId.value) ?? shelves.value[0]
);
const item = computed(
  () =>
    shelf.value.items.find(({ id }) => id === itemId.value) ??
    shelf.value.items[0] ??
    null
);
const select = (category: string, offer?: string) => {
  if (category === shelf.value.id && (!offer || offer === item.value?.id)) {
    return;
  }
  shelfId.value = category;
  itemId.value = offer;
  playSound('whoosh2');
};

const quantity = ref(1);
watch(
  () => item.value?.id,
  () => {
    quantity.value = item.value?.offer?.quantity.min ?? 1;
  },
  { immediate: true }
);

// --- buying
const { data: unopenedPacks } = useAuthedQuery(api.cards.unopenedPacks, {});
const unopenedCount = computed(() => unopenedPacks.value?.packs.length ?? 0);

const purchase = useOfferPurchase(
  () => item.value?.offer ?? null,
  () => quantity.value
);
const stage = useTemplateRef('stage');
const isCelebrating = ref(false);
const describePurchase = ({ name, packCount, shards }: ShopItem) => {
  if (!packCount) return { title: `${name} is yours` };
  const packs = `${packCount} ${packCount === 1 ? 'pack' : 'packs'}`;
  return {
    title: shards
      ? `${packs} and ${shards.toLocaleString('en')} shards added`
      : `${packs} added`,
    description: `You have ${unopenedCount.value} to open.`
  };
};
const buy = async (price: OfferPrice) => {
  const bought = item.value;
  if (!bought || isCelebrating.value) return;
  const packCount = bought.packCount * quantity.value;
  if (!(await purchase.buy(price))) return;
  isCelebrating.value = true;
  await stage.value?.celebrate(price, bought.shards > 0);
  isCelebrating.value = false;
  addToast({
    ...describePurchase({ ...bought, packCount }),
    variant: 'success'
  });
};

/** the gems to get for what the player can't afford */
const suggestedGems = computed(() =>
  purchase.missingGems.value
    ? getPackForShortfall(gemPacks.value, purchase.missingGems.value)
    : null
);

// --- back from the payment page
const route = useRoute();
const router = useRouter();
onMounted(() => {
  const { checkout, ...query } = route.query;
  if (checkout !== 'success' && checkout !== 'cancel') return;
  addToast(
    checkout === 'success'
      ? {
          title: 'Thank you!',
          // the payment is confirmed on its own, sometimes after the player is back
          description: 'Your gems will be there in a moment.',
          variant: 'success'
        }
      : { title: 'Payment cancelled', description: 'You were not charged.' }
  );
  router.replace({ query: { ...query, category: SHOP_GEMS_CATEGORY } });
});

const miniCardOf = ({ cardSkinId, foilEffectId }: ShopItem) => {
  if (cardSkinId) return getCardSkinPreviews(cardSkinId)[0].blueprint;
  return foilEffectId ? getFoilPreviewCards(foilEffectId)[0] : null;
};
</script>

<template>
  <main class="shop">
    <h1 class="sr-only">Shop</h1>
    <nav class="categories" data-in="left" aria-label="Categories">
      <button
        v-for="{ id, label } in shelves"
        :key="id"
        :aria-pressed="shelf.id === id"
        @click="select(id)"
      >
        {{ label }}
      </button>
    </nav>

    <p v-if="!item" class="offers status" role="status">
      <template v-if="shelf.isLoading">Loading…</template>
      <template v-else-if="shelf.hasError">
        This part of the shop could not be loaded.
        <button v-if="shelf.reload" class="link" @click="shelf.reload">
          Try again
        </button>
      </template>
      <template v-else>There is nothing here at the moment.</template>
    </p>
    <ul
      v-else
      :key="shelf.id"
      class="offers"
      :class="{ 'has-pictures': shelf.id === SHOP_CATEGORIES.BOARDS.id }"
    >
      <li
        v-for="(sold, index) in shelf.items"
        :key="sold.id"
        data-in="left"
        :style="{ '--i': index }"
      >
        <button
          :aria-pressed="item.id === sold.id"
          @click="select(shelf.id, sold.id)"
        >
          <i class="px-frame px-cut" />
          <BoardPreview
            v-if="sold.boardSkinId"
            class="picture"
            :skin-id="sold.boardSkinId"
          />
          <img
            v-else-if="sold.image"
            :src="sold.image"
            :class="{ 'is-pixelated': sold.shards }"
            alt=""
          />
          <span
            v-else-if="miniCardOf(sold)"
            class="mini-card"
            :style="{ '--pixel-scale': 0.8 * scale }"
          >
            <BlueprintCard
              :blueprint="miniCardOf(sold)!"
              :card-skin-id="sold.cardSkinId"
              :foil-effect-id="sold.foilEffectId"
              v-bind="{ 'is-foil': !!sold.foilEffectId }"
              :is-tilt-enabled="false"
            />
          </span>
          <span>
            <strong>{{ sold.name }}</strong>
            <small v-if="!sold.boardSkinId">{{ sold.description }}</small>
          </span>
          <em v-if="sold.isOwned" class="owned">
            {{ sold.packCount || sold.shards ? 'Claimed' : 'Owned' }}
          </em>
          <em v-else-if="sold.ribbon">{{ sold.ribbon }}</em>
        </button>
      </li>
    </ul>

    <ShopStage ref="stage" :item="item" :quantity="quantity" />
    <ShopCheckout
      v-if="item"
      :key="shelf.id"
      v-model:quantity="quantity"
      :item="item"
      :purchase="purchase"
      :is-busy="isCelebrating || purchase.isBuying.value"
      :gem-reference="gemReference"
      :suggested-gems="suggestedGems"
      :unopened-count="unopenedCount"
      @buy="buy"
      @see-gems="pack => select(SHOP_GEMS_CATEGORY, pack.priceId)"
    />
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
      .status {
        max-width: 30rem;
        font-size: 1.3rem;
        color: var(--soft);
      }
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
/* what is seen best in a wide picture: two by two, with only a name */
.has-pictures {
  grid-template-columns: 1fr 1fr;
  button {
    flex-direction: column;
    gap: 0.7rem;
    height: auto;
    padding: 0.7rem 0.7rem 0.8rem;
    text-align: center;
    &:hover,
    &[aria-pressed='true'] {
      translate: 0 -0.2rem;
    }
    > img {
      width: 100%;
      margin: 0;
    }
  }
  strong {
    font-size: 1.45rem;
  }
  em {
    right: 0.6rem;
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
  .has-pictures {
    width: 28rem;
    button {
      gap: 0.4rem;
      height: auto;
      padding: 0.5rem 0.5rem 0.6rem;
      > img {
        width: 100%;
      }
    }
    strong {
      font-size: 1.25rem;
    }
  }
  .mini-card {
    height: 5.6rem;
    overflow: hidden;
    margin-block: 0;
    place-items: start center;
  }
}
</style>
