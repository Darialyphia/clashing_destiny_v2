<script setup lang="ts">
import { assets } from '@/assets';
import { useMe } from '@/auth/composables/useMe';
import BackButton from '@/shared/components/BackButton.vue';
import {
  premiumReferencePack,
  SHOP_CATEGORIES,
  type ShopCategory
} from '@game/api';
import ShopOffer from './ShopOffer.vue';
import ShopStage from './ShopStage.vue';
import PlayerCurrencies from '@/player/components/PlayerCurrencies.vue';
import {
  SHOP_GEMS_CATEGORY,
  usePremiumCurrencyEnabled
} from '@/player/composables/usePremiumCurrency';
import {
  getBestValuePack,
  getBoosterSavings,
  getEmptyCategoryIds,
  SHOP_CONTEXT,
  useCatalogByCategory,
  usePremiumPacks
} from './useShop';
import UiSpinner from '@/ui/components/UiSpinner.vue';
import PremiumGemIcon from '@/player/components/PremiumGemIcon.vue';
import PremiumPacks from './PremiumPacks.vue';
import { useToast } from '@/ui/composables/useToast';
import { useHomeRoute } from '@/shared/composables/useHomeRoute';
import { useSoundEffect } from '@/shared/composables/useSoundEffect';
import { useRouteQuery } from '@vueuse/router';

definePage({
  name: 'Shop',
  path: '/client/shop',
  meta: {
    requiresAuth: true,
    wrapperClass: 'page-blur'
  }
});

const { data: me } = useMe();

const CATEGORY_ICONS: Record<ShopCategory['id'], string> = {
  [SHOP_CATEGORIES.BOOSTER_PACKS.id]: 'booster_packs',
  [SHOP_CATEGORIES.STARTER_DECKS.id]: 'starter_decks',
  [SHOP_CATEGORIES.BUNDLES.id]: 'bundles',
  [SHOP_CATEGORIES.CARD_SKINS.id]: 'card_skins',
  [SHOP_CATEGORIES.ALT_ARTS.id]: 'alt_arts',
  [SHOP_CATEGORIES.FOIL_EFFECTS.id]: 'foil_effects',
  [SHOP_CATEGORIES.AVATARS.id]: 'avatars',
  [SHOP_CATEGORIES.EMOTES.id]: 'emotes'
};
const categories = Object.values(SHOP_CATEGORIES);
// computed once: the sidebar marks the categories that have nothing for sale yet
const emptyCategoryIds = getEmptyCategoryIds();

// in the url so that other pages can link to a category, or to the gem packs
const selectedCategoryId = useRouteQuery<string>(
  'category',
  SHOP_CATEGORIES.BOOSTER_PACKS.id
);
const selectedCategory = computed<ShopCategory>(
  () =>
    categories.find(category => category.id === selectedCategoryId.value) ??
    SHOP_CATEGORIES.BOOSTER_PACKS
);
const {
  data: catalog,
  isLoading,
  isPlaceholderData
} = useCatalogByCategory(selectedCategory);

// gem packs are sold through Stripe, not the shop catalog, so they get their own client-side category
const isPremiumCurrencyEnabled = usePremiumCurrencyEnabled();
const showGems = computed(
  () =>
    isPremiumCurrencyEnabled.value &&
    selectedCategoryId.value === SHOP_GEMS_CATEGORY
);
const {
  packs,
  isLoading: isLoadingPacks,
  error: packsError,
  reload: reloadPacks
} = usePremiumPacks(isPremiumCurrencyEnabled);
// gives the real money value of the offers sold for gems
const gemReferencePack = computed(() => premiumReferencePack(packs.value));
const bestValuePack = computed(() => getBestValuePack(packs.value));

const tabSound = useSoundEffect('sfx_ui_tab_in', { volume: 0.5, throttle: 80 });
// on the query rather than the sidebar, as the wallet's "Get gems" link switches tabs too
watch(selectedCategoryId, () => tabSound.value?.play());
const selectCategory = (category: ShopCategory) => {
  selectedCategoryId.value = category.id;
};
const selectGems = () => {
  selectedCategoryId.value = SHOP_GEMS_CATEGORY;
};

provide(SHOP_CONTEXT, {
  packs,
  isPremiumCurrencyEnabled,
  gemReferencePack,
  bestValuePack,
  showGems: selectGems
});

type ShownContent =
  | { kind: 'gems' }
  | {
      kind: 'catalog';
      category: ShopCategory;
      catalog: typeof catalog.value;
      isLoading: boolean;
    };

// on a category switch the current content stays until the new category's offers arrive,
// so the body is swapped, and its enter animations played, only once and on the right offers.
// a computed rather than a watcher: it is read at render, after the query has flagged its data as a placeholder
const shown = computed<ShownContent>(previous => {
  if (showGems.value) return { kind: 'gems' };
  if (isPlaceholderData.value && previous) return previous;
  return {
    kind: 'catalog',
    category: selectedCategory.value,
    catalog: catalog.value,
    isLoading: isLoading.value
  };
});
const contentKey = computed(() =>
  shown.value.kind === 'gems' ? 'gems' : shown.value.category.id
);
// how much the bigger booster offers save, by sku
const savings = computed(() =>
  getBoosterSavings(
    shown.value.kind === 'catalog' ? (shown.value.catalog?.items ?? []) : []
  )
);

// Stripe Checkout redirects back here with ?checkout=success|cancel
const route = useRoute();
const router = useRouter();
const home = useHomeRoute();
const { add: addToast } = useToast();
onMounted(() => {
  const checkout = route.query.checkout;
  if (checkout !== 'success' && checkout !== 'cancel') return;
  // the payment was started from the shop of the new UI: that page speaks for itself
  if (home.value.name === 'ClientV2Home') {
    router.replace({ name: 'ClientV2Shop', query: { checkout } });
    return;
  }

  addToast(
    checkout === 'success'
      ? {
          title: 'Purchase complete',
          // the balance is credited by the Stripe webhook, which can land after the redirect
          description: 'Your gems will appear in your balance in a moment.',
          variant: 'success'
        }
      : {
          title: 'Purchase cancelled',
          description: 'You were not charged.',
          variant: 'info'
        }
  );
  router.replace({
    query: { ...route.query, category: SHOP_GEMS_CATEGORY, checkout: undefined }
  });
});
</script>

<template>
  <div v-if="me" class="shop-page">
    <header class="shop-header">
      <BackButton class="header-back" />
      <div class="shop-title">
        <span class="title-ornament" aria-hidden="true" />
        <h1 class="dual-text" data-text="Shop">Shop</h1>
        <span class="title-ornament" aria-hidden="true" />
      </div>
      <PlayerCurrencies class="header-wallet" />
    </header>

    <main class="shop-layout">
      <aside class="shop-sidebar surface">
        <nav aria-label="Shop categories">
          <button
            v-if="isPremiumCurrencyEnabled"
            type="button"
            class="gems-tab"
            :class="{ selected: showGems }"
            :aria-current="showGems ? 'page' : undefined"
            @click="selectGems"
          >
            <PremiumGemIcon class="gems-tab-icon" />
            <span class="gems-tab-text">
              <span class="gems-tab-name">Gems</span>
              <span class="gems-tab-hint">Top up your balance</span>
            </span>
            <span
              class="i-mdi-chevron-right gems-tab-arrow"
              aria-hidden="true"
            />
          </button>

          <ul class="categories">
            <li v-for="category in categories" :key="category.id">
              <button
                type="button"
                class="category"
                :class="{
                  selected: !showGems && selectedCategory.id === category.id,
                  soon: emptyCategoryIds.has(category.id)
                }"
                :aria-current="
                  !showGems && selectedCategory.id === category.id
                    ? 'page'
                    : undefined
                "
                @click="selectCategory(category)"
              >
                <span
                  class="category-icon"
                  :style="`--bg: url(${assets[`shop/${CATEGORY_ICONS[category.id]}`]?.path})`"
                  aria-hidden="true"
                />
                <span class="category-name">{{ category.name }}</span>
                <span v-if="emptyCategoryIds.has(category.id)" class="soon-tag">
                  Soon
                </span>
              </button>
            </li>
          </ul>
        </nav>
      </aside>

      <section class="category-content">
        <div :key="contentKey" class="category-body">
          <PremiumPacks
            v-if="shown.kind === 'gems'"
            :packs="packs"
            :is-loading="isLoadingPacks"
            :has-error="!!packsError"
            @reload="reloadPacks"
          />
          <div v-else-if="shown.isLoading" class="loading-state">
            <UiSpinner size="8" />
            <span>Stocking the shelves...</span>
          </div>
          <div v-else-if="!shown.catalog?.items.length" class="empty-state">
            <ShopStage class="empty-stage" :sparkles="5" :seed="3">
              <span
                class="empty-icon"
                :class="CATEGORY_ICONS[shown.category.id]"
                aria-hidden="true"
              />
            </ShopStage>
            <h3>
              New {{ shown.category.name.toLowerCase() }} are on their way
            </h3>
            <p>Nothing on these shelves yet. Check back soon!</p>
          </div>
          <ul v-else class="offer-grid">
            <li
              v-for="(offer, index) in shown.catalog?.items ?? []"
              :key="offer.sku"
            >
              <ShopOffer
                :offer="offer"
                :index="index"
                :savings="savings.get(offer.sku)"
              />
            </li>
          </ul>
        </div>
      </section>
    </main>
  </div>
</template>

<style scoped lang="postcss">
.shop-page {
  --pixel-scale: 1;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  gap: var(--size-4);
  padding: var(--size-5) clamp(var(--size-4), 4vw, var(--size-9));
  background:
    url('@/assets/backgrounds/main-menu-overlay.png'),
    url('@/assets/backgrounds/shop.webp');
  background-size:
    100% 100%,
    cover;
  background-attachment: fixed;
  color: var(--text-1);
}

/* --- header --- */
.shop-header {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: var(--size-4);
}

.header-wallet {
  justify-self: end;
}

.shop-title {
  display: flex;
  align-items: center;
  gap: var(--size-4);

  h1 {
    margin: 0;
    font-family: 'Cinzel Decorative', serif;
    font-size: var(--font-size-7);
    font-weight: var(--font-weight-9);
    line-height: 1.1;
    --dual-text-stroke: 3px;
    filter: drop-shadow(0 0 20px #000) drop-shadow(0 0 40px #000);
  }
}

.title-ornament {
  position: relative;
  width: clamp(2rem, 8vw, 9rem);
  height: 2px;
  background: linear-gradient(to right, transparent, #d1b07d);
  filter: drop-shadow(0 1px 0 #000);

  &:last-child {
    rotate: 180deg;
  }

  &::after {
    content: '';
    position: absolute;
    right: -4px;
    top: 50%;
    width: 8px;
    height: 8px;
    translate: 0 -50%;
    rotate: 45deg;
    background: var(--primary);
    box-shadow: 0 0 10px var(--primary);
  }
}

/* --- layout --- */
.shop-layout {
  flex: 1;
  display: grid;
  grid-template-columns: 22rem minmax(0, 1fr);
  align-items: stretch;
  gap: var(--size-5);
}

/* --- sidebar --- */
.shop-sidebar {
  align-self: start;
  position: sticky;
  top: var(--size-5);
  padding: var(--size-5) var(--size-4);

  nav {
    display: grid;
    gap: var(--size-4);
  }
}

.gems-tab {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--size-3);
  width: 100%;
  padding: var(--size-2) var(--size-3) var(--size-2) var(--size-2);
  overflow: hidden;
  border: 2px solid hsl(330 80% 62% / 0.55);
  background:
    linear-gradient(110deg, transparent 30%, #fff3 45%, transparent 60%) -150%
      0 / 250% 100% no-repeat,
    linear-gradient(to right, hsl(330 70% 35% / 0.7), hsl(280 60% 20% / 0.6));
  box-shadow: 0 0 16px hsl(330 85% 62% / 0.25);
  text-align: start;
  animation: gem-shimmer 4s var(--ease-in-out-2) infinite;
  transition:
    box-shadow 0.25s var(--ease-2),
    border-color 0.25s var(--ease-2),
    translate 0.2s var(--ease-out-3);

  &:hover,
  &:focus-visible,
  &.selected {
    border-color: #ffc2e2;
    box-shadow:
      0 0 24px hsl(330 85% 62% / 0.6),
      inset 0 0 12px hsl(330 85% 70% / 0.35);
  }
  &:hover {
    translate: 3px 0;
  }
}

.gems-tab-icon {
  flex-shrink: 0;
  image-rendering: pixelated;
  filter: drop-shadow(0 0 6px hsl(330 85% 62% / 0.8));
}

.gems-tab-text {
  flex: 1;
  display: grid;
  line-height: 1.2;
}

.gems-tab-name {
  color: #ffe3f1;
  font-size: var(--font-size-2);
  font-weight: var(--font-weight-9);
}

.gems-tab-hint {
  color: hsl(330 60% 82%);
  font-size: var(--font-size-00);
}

.gems-tab-arrow {
  color: #ffc2e2;
  font-size: var(--font-size-3);
}

.categories {
  display: grid;
  gap: var(--size-1);
  margin: 0;
  padding: var(--size-3) 0 0;
  border-top: 1px solid hsl(var(--color-primary-hsl) / 0.2);
  list-style: none;
}

.category {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--size-3);
  width: 100%;
  padding: var(--size-2) var(--size-3);
  border: 1px solid transparent;
  color: var(--text-2);
  font-family: 'Lato', sans-serif;
  font-size: var(--font-size-3);
  font-weight: var(--font-weight-7);
  text-align: start;
  transition:
    color 0.2s var(--ease-2),
    border-color 0.2s var(--ease-2),
    background 0.2s var(--ease-2),
    padding 0.2s var(--ease-out-3);

  &::before {
    content: '';
    position: absolute;
    left: -1px;
    top: 15%;
    bottom: 15%;
    width: 3px;
    background: var(--primary);
    box-shadow: 0 0 10px var(--primary);
    scale: 1 0;
    transition: scale 0.25s var(--ease-out-3);
  }

  &:hover {
    padding-inline-start: var(--size-4);
    color: var(--text-1);
    background: hsl(var(--color-primary-hsl) / 0.06);
  }

  &.selected {
    border-color: hsl(var(--color-primary-hsl) / 0.35);
    background: linear-gradient(
      to right,
      hsl(var(--color-primary-hsl) / 0.2),
      hsl(var(--color-primary-hsl) / 0.02)
    );
    color: var(--primary);
    &::before {
      scale: 1;
    }
  }

  &.soon:not(.selected) {
    color: var(--text-3);
    .category-icon {
      opacity: 0.5;
    }
  }
}

.category-icon {
  flex-shrink: 0;
  color: var(--primary);
  background: var(--bg) no-repeat center/cover;
  width: calc(110px / 3);
  height: calc(110px / 3);
}

.category-name {
  flex: 1;
}

.soon-tag {
  padding: 1px var(--size-2);
  border: 1px solid hsl(var(--color-primary-hsl) / 0.25);
  border-radius: var(--radius-pill);
  color: var(--text-3);
  font-size: var(--font-size-000);
  font-weight: var(--font-weight-8);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

/* --- content --- */
.category-content {
  align-self: start;
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: var(--size-6) var(--size-7) var(--size-7);
}

.category-header {
  margin-bottom: var(--size-6);
  animation: header-enter 0.45s var(--ease-out-3);
}

.category-title {
  margin: 0;
  font-family: 'Cinzel Decorative', serif;
  /* its lowercase o is a swash that turns Booster into Bꝏster: the capitals are plain */
  text-transform: uppercase;
  font-size: var(--font-size-6);
  font-weight: var(--font-weight-9);
  line-height: 1.15;
  --dual-text-stroke: 4px;
}

.category-description {
  margin: var(--size-1) 0 0;
  color: var(--text-2);
}

.category-body {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.offer-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(17rem, 19rem));
  gap: var(--size-6) var(--size-5);
  margin: 0;
  padding: var(--size-2) 0 var(--size-4);
  list-style: none;
}

.loading-state,
.empty-state {
  flex: 1;
  min-height: 360px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: var(--size-3);
  color: var(--text-2);
  text-align: center;
}

.empty-state {
  h3 {
    margin: var(--size-2) 0 0;
    font-size: var(--font-size-4);
    color: var(--text-1);
  }
  p {
    margin: 0;
  }
}

.empty-stage {
  width: 200px;
  height: 200px;
  border-radius: 50%;
  mask-image: radial-gradient(circle, black 55%, transparent 71%);
}

.empty-icon {
  width: 72px;
  height: 72px;
  color: var(--primary);
  filter: drop-shadow(0 0 12px hsl(var(--color-primary-hsl) / 0.6));
  animation: float 3s var(--ease-in-out-2) infinite alternate;
}

@keyframes header-enter {
  from {
    opacity: 0;
    translate: -16px 0;
  }
}

@keyframes float {
  from {
    translate: 0 4px;
  }
  to {
    translate: 0 -4px;
  }
}

@keyframes gem-shimmer {
  0%,
  60% {
    background-position:
      -150% 0,
      0 0;
  }
  100% {
    background-position:
      250% 0,
      0 0;
  }
}

/* --- small screens --- */
@screen lt-lg {
  .shop-page {
    padding: var(--size-3);
  }

  .shop-header {
    grid-template-columns: auto 1fr;
  }

  .shop-title {
    display: none;
  }

  .shop-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .shop-sidebar {
    position: static;
    padding: var(--size-3);

    nav {
      display: flex;
      gap: var(--size-2);
      overflow-x: auto;
      scrollbar-width: thin;
    }
  }

  .gems-tab {
    width: auto;
    flex-shrink: 0;
  }

  .gems-tab-hint,
  .gems-tab-arrow {
    display: none;
  }

  .categories {
    display: flex;
    padding: 0;
    border-top: 0;
  }

  .category {
    width: auto;
    white-space: nowrap;
  }

  .category-content {
    padding: var(--size-4);
  }

  .offer-grid {
    grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
  }
}

@media (prefers-reduced-motion: reduce) {
  .gems-tab,
  .empty-icon,
  .category-header {
    animation: none;
  }
}
</style>
