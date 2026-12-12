<script setup lang="ts">
import { useMe } from '@/auth/composables/useMe';
import BackButton from '@/shared/components/BackButton.vue';
import {
  premiumReferencePack,
  SHOP_CATEGORIES,
  type ShopCategory
} from '@game/api';
import ShopOffer from './ShopOffer.vue';
import {
  useCatalogByCategory,
  usePremiumCurrencyEnabled,
  usePremiumPacks
} from './useShop';
import UiSpinner from '@/ui/components/UiSpinner.vue';
import PlayerCurrencies from '@/player/components/PlayerCurrencies.vue';
import { Icon } from '@iconify/vue';
import PremiumPacks from './PremiumPacks.vue';
import { useToast } from '@/ui/composables/useToast';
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

// in the url so that other pages can link to a category
const selectedCategoryId = useRouteQuery<string>(
  'category',
  SHOP_CATEGORIES.BOOSTER_PACKS.id
);
const selectedCategory = computed<ShopCategory>(
  () =>
    Object.values(SHOP_CATEGORIES).find(
      category => category.id === selectedCategoryId.value
    ) ?? SHOP_CATEGORIES.BOOSTER_PACKS
);
const { data: catalog, isLoading } = useCatalogByCategory(selectedCategory);
// gem packs are sold through Stripe, not the shop catalog, so they get their own client-side category
const isGemsSelected = ref(false);
// hidden while the deployment's Stripe configuration is incomplete
const isPremiumCurrencyEnabled = usePremiumCurrencyEnabled();
const showGems = computed(
  () => isPremiumCurrencyEnabled.value && isGemsSelected.value
);
const {
  packs,
  isLoading: isLoadingPacks,
  error: packsError,
  reload: reloadPacks
} = usePremiumPacks(isPremiumCurrencyEnabled);
// gives the real money value of the offers sold for gems
const gemReferencePack = computed(() => premiumReferencePack(packs.value));
const selectCategory = (category: ShopCategory) => {
  selectedCategoryId.value = category.id;
  isGemsSelected.value = false;
};

// Stripe Checkout redirects back here with ?checkout=success|cancel
const route = useRoute();
const router = useRouter();
const { add: addToast } = useToast();
onMounted(() => {
  const checkout = route.query.checkout;
  if (checkout !== 'success' && checkout !== 'cancel') return;

  isGemsSelected.value = true;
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
  router.replace({ query: { ...route.query, checkout: undefined } });
});
</script>

<template>
  <div v-if="me" class="shop-page">
    <div class="shop-topbar">
      <BackButton />
      <PlayerCurrencies />
    </div>

    <main class="shop-layout surface-transparent">
      <aside class="shop-sidebar">
        <nav class="shop-categories" aria-label="Shop categories">
          <ul>
            <li
              v-for="category in Object.values(SHOP_CATEGORIES)"
              :key="category.id"
            >
              <button
                type="button"
                class="category"
                :class="{
                  selected: !showGems && selectedCategory.id === category.id
                }"
                :aria-current="
                  !showGems && selectedCategory.id === category.id
                    ? 'page'
                    : undefined
                "
                @click="selectCategory(category)"
              >
                <span class="category-dot" aria-hidden="true" />
                {{ category.name }}
              </button>
            </li>
            <li v-if="isPremiumCurrencyEnabled">
              <button
                type="button"
                class="category"
                :class="{ selected: showGems }"
                :aria-current="showGems ? 'page' : undefined"
                @click="isGemsSelected = true"
              >
                <span class="category-dot" aria-hidden="true" />
                Gems
              </button>
            </li>
          </ul>
        </nav>
      </aside>

      <section class="category-content">
        <PremiumPacks
          v-if="showGems"
          :packs="packs"
          :is-loading="isLoadingPacks"
          :has-error="!!packsError"
          @reload="reloadPacks"
        />
        <div v-else-if="isLoading" class="loading-state">
          <UiSpinner size="8" />
          <span>Loading catalog...</span>
        </div>
        <div v-else-if="catalog.items.length === 0" class="empty-state">
          <Icon
            icon="mdi:emoticon-sad-outline"
            width="48"
            height="48"
            class="empty-icon"
          />
          <h3>No product available for this category</h3>
          <p>Check another category for the next opportunity.</p>
        </div>
        <ul v-else class="offer-grid">
          <li v-for="offer in catalog.items" :key="offer.sku">
            <ShopOffer :offer="offer" :gem-reference-pack="gemReferencePack" />
          </li>
        </ul>
      </section>
    </main>
  </div>
</template>

<style scoped lang="postcss">
.shop-page {
  min-height: 100vh;
  background-image: url('@/assets/backgrounds/main-menu-overlay.png');
  background-size: cover;
  background-attachment: fixed;
  padding: var(--size-5) clamp(var(--size-4), 5vw, var(--size-10));
  color: var(--text-1);
}

.shop-layout {
  margin: 0 auto;
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  align-items: start;
  gap: var(--size-8);
  padding: var(--size-7);
  background: linear-gradient(to top, #000a, #0006);
}

.shop-sidebar {
  position: sticky;
  top: var(--size-5);
  min-height: 360px;
  display: flex;
  flex-direction: column;
  padding: var(--size-5) var(--size-2);
  border-inline-end: 1px solid hsl(var(--color-primary-hsl) / 0.2);
}

.sidebar-heading p,
.sidebar-heading span {
  margin: 0;
}

.sidebar-heading p {
  color: var(--primary);
  font-size: var(--font-size-00);
  font-weight: var(--font-weight-8);
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.sidebar-heading div > span {
  display: block;
  margin-block-start: var(--size-1);
  color: var(--text-3);
  font-size: var(--font-size-000);
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.sidebar-note p {
  margin: 0;
}

.shop-categories {
  padding-block-start: var(--size-5);
}

.shop-categories ul {
  display: grid;
  gap: var(--size-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.category {
  width: 100%;
  display: flex;
  align-items: center;
  gap: var(--size-2);
  padding: var(--size-3);
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-3);
  font-family: 'Lato', sans-serif;
  font-size: var(--font-size-1);
  font-weight: var(--font-weight-7);
  text-align: start;
  text-transform: capitalize;
  transition:
    color 0.2s ease,
    border-color 0.2s ease,
    background 0.2s ease;
}

.category:hover,
.category.selected {
  border-color: hsl(var(--color-primary-hsl) / 0.35);
  background: hsl(var(--color-primary-hsl) / 0.08);
  color: var(--primary);
}

.category-dot {
  width: 6px;
  height: 6px;
  border: 1px solid currentColor;
  transform: rotate(45deg);
}

.category.selected .category-dot {
  background: currentColor;
  box-shadow: 0 0 12px currentColor;
}

.category-content {
  min-width: 0;
  height: 100%;
}

.offer-grid {
  display: flex;
  gap: var(--size-5);
  flex-wrap: wrap;
  margin: 0;
  padding: 0;
  list-style: none;
}

.loading-state,
.empty-state {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: var(--size-3);
  border: 1px dashed hsl(var(--color-primary-hsl) / 0.25);
  color: var(--text-2);
  text-align: center;
}

.empty-state {
  h3 {
    font-size: var(--font-size-3);
  }

  h3,
  p {
    margin: 0;
  }
}

.empty-icon {
  color: var(--primary);
}

.shop-topbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-block-end: var(--size-5);
}

@screen lt-md {
  .shop-page {
    padding: var(--size-3);
  }

  .shop-layout {
    display: block;
    padding: var(--size-4);
  }

  .shop-sidebar {
    position: static;
    min-height: 0;
    padding: 0 0 var(--size-4);
    border-inline-end: 0;
    border-block-end: 1px solid hsl(var(--color-primary-hsl) / 0.2);
  }

  .shop-categories {
    padding-block-start: 0;
    overflow-x: auto;
    scrollbar-width: thin;
  }

  .shop-categories ul {
    display: flex;
    width: max-content;
    gap: var(--size-2);
  }

  .category {
    width: auto;
    white-space: nowrap;
  }

  .category-content {
    padding-block-start: var(--size-5);
  }
}
</style>
