<script setup lang="ts">
import type { PremiumPack } from '@game/api';
import UiSpinner from '@/ui/components/UiSpinner.vue';
import PremiumPackOffer from './PremiumPackOffer.vue';
import PremiumPackModal from './PremiumPackModal.vue';
import { getPackBonus, useShopContext } from './useShop';

const { packs, isLoading, hasError } = defineProps<{
  packs: PremiumPack[];
  isLoading: boolean;
  hasError: boolean;
}>();

const emit = defineEmits<{ reload: [] }>();

const { gemReferencePack, bestValuePack } = useShopContext();

const selectedPack = ref<PremiumPack | null>(null);
const isModalOpened = ref(false);
const select = (pack: PremiumPack) => {
  selectedPack.value = pack;
  isModalOpened.value = true;
};
</script>

<template>
  <div v-if="isLoading" class="state">
    <UiSpinner size="8" />
    <span>Loading gem packs...</span>
  </div>
  <div v-else-if="hasError" class="state">
    <span class="i-game-icons-cut-diamond state-icon" aria-hidden="true" />
    <h3>Gem packs could not be loaded</h3>
    <button type="button" class="retry" @click="emit('reload')">Try again</button>
  </div>
  <div v-else-if="packs.length === 0" class="state">
    <span class="i-game-icons-cut-diamond state-icon" aria-hidden="true" />
    <h3>No gem pack available right now</h3>
  </div>
  <template v-else>
    <ul class="offer-grid">
      <li v-for="(pack, index) in packs" :key="pack.priceId">
        <PremiumPackOffer
          :pack="pack"
          :index="index"
          :bonus="getPackBonus(pack, gemReferencePack)"
          :is-best-value="bestValuePack?.priceId === pack.priceId"
          @select="select(pack)"
        />
      </li>
    </ul>
    <PremiumPackModal
      v-if="selectedPack"
      v-model:is-opened="isModalOpened"
      :pack="selectedPack"
    />
  </template>
</template>

<style scoped lang="postcss">
.offer-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(17rem, 19rem));
  gap: var(--size-6) var(--size-5);
  margin: 0;
  padding: var(--size-2) 0 var(--size-4);
  list-style: none;
}

.state {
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
  width: 56px;
  height: 56px;
  color: hsl(330 85% 70%);
}

.retry {
  padding: var(--size-2) var(--size-4);
  border: 1px solid hsl(var(--color-primary-hsl) / 0.5);
  color: var(--primary);
}
</style>
