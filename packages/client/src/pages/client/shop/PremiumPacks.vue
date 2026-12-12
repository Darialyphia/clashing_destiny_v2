<script setup lang="ts">
import { Icon } from '@iconify/vue';
import UiSpinner from '@/ui/components/UiSpinner.vue';
import { useToast } from '@/ui/composables/useToast';
import type { PremiumPack } from '@game/api';
import PremiumPackOffer from './PremiumPackOffer.vue';
import { useBuyPremiumPack } from './useShop';

const { packs, isLoading, hasError } = defineProps<{
  packs: PremiumPack[];
  isLoading: boolean;
  hasError: boolean;
}>();

const emit = defineEmits<{ reload: [] }>();

const { add: addToast } = useToast();
const buyingPriceId = ref<string | null>(null);
const { mutate: createCheckout } = useBuyPremiumPack(() => {
  buyingPriceId.value = null;
  addToast({
    title: 'Could not start the purchase',
    description: 'Please try again in a moment.',
    variant: 'error'
  });
});

const buy = (priceId: string) => {
  buyingPriceId.value = priceId;
  // on success the page navigates to Stripe, so the loading state is left on
  createCheckout({ priceId });
};
</script>

<template>
  <div v-if="isLoading" class="state">
    <UiSpinner size="8" />
    <span>Loading gem packs...</span>
  </div>
  <div v-else-if="hasError" class="state">
    <Icon icon="mdi:alert-circle-outline" width="48" height="48" class="state-icon" />
    <h3>Gem packs could not be loaded</h3>
    <button type="button" class="retry" @click="emit('reload')">Try again</button>
  </div>
  <div v-else-if="packs.length === 0" class="state">
    <Icon
      icon="mdi:emoticon-sad-outline"
      width="48"
      height="48"
      class="state-icon"
    />
    <h3>No gem pack available right now</h3>
  </div>
  <ul v-else class="offer-grid">
    <li v-for="pack in packs" :key="pack.priceId">
      <PremiumPackOffer
        :pack="pack"
        :is-loading="buyingPriceId === pack.priceId"
        :disabled="buyingPriceId !== null"
        @buy="buy(pack.priceId)"
      />
    </li>
  </ul>
</template>

<style scoped lang="postcss">
.offer-grid {
  display: flex;
  gap: var(--size-5);
  flex-wrap: wrap;
  margin: 0;
  padding: 0;
  list-style: none;
}

.state {
  height: 100%;
  min-height: 360px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: var(--size-3);
  border: 1px dashed hsl(var(--color-primary-hsl) / 0.25);
  color: var(--text-2);
  text-align: center;

  h3 {
    margin: 0;
    font-size: var(--font-size-3);
  }
}

.state-icon {
  color: var(--primary);
}

.retry {
  padding: var(--size-2) var(--size-4);
  border: 1px solid hsl(var(--color-primary-hsl) / 0.5);
  color: var(--primary);
}
</style>
