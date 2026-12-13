<script setup lang="ts">
import type { CardId } from '@game/api';
import { MAX_DECK_COPIES_PER_KIND } from '@game/engine/src/card/validators/standard.validator';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import { useCrafting } from '@/card/composables/useCrafting';
import CraftingShardIcon from '@/player/components/CraftingShardIcon.vue';
import FancyButton from '@/ui/components/FancyButton.vue';
import UiSpinner from '@/ui/components/UiSpinner.vue';
import { useCollectionPage } from './useCollectionPage';

const { card } = defineProps<{
  card: {
    card: CardBlueprint;
    id: string;
    isFoil: boolean;
    copiesOwned: number;
  };
}>();

const { selectCard } = useCollectionPage();

const {
  craftingCost,
  decraftingReward,
  upgradeCost,
  craft,
  isCrafting,
  decraft,
  isDecrafting,
  upgrade,
  isUpgrading,
  canUpgrade
} = useCrafting(
  computed(() => card),
  {
    // crafting a card the player didn't own gives it a new id
    onCraftSuccess: data => selectCard(data.cardId)
  }
);

const isBusy = computed(
  () => isCrafting.value || isDecrafting.value || isUpgrading.value
);

// copies no deck can use
const extraCopies = computed(() =>
  Math.max(0, card.copiesOwned - MAX_DECK_COPIES_PER_KIND[card.card.kind])
);
</script>

<template>
  <div class="crafting-card-panel">
    <div class="preview">
      <BlueprintCard
        :blueprint="card.card"
        :is-foil="card.isFoil"
        :class="{ unowned: card.copiesOwned === 0 }"
        show-stats
      />
    </div>

    <p class="owned">Owned: {{ card.copiesOwned }} copies</p>

    <div class="actions">
      <FancyButton
        :text="`Craft (${craftingCost})`"
        :disabled="isBusy"
        size="sm"
        @click="craft({ blueprintId: card.card.id, isFoil: card.isFoil })"
      >
        <template #left>
          <CraftingShardIcon />
        </template>
        <template v-if="isCrafting" #right>
          <UiSpinner size="5" />
        </template>
      </FancyButton>

      <FancyButton
        v-if="canUpgrade"
        :text="`Upgrade to Foil (${upgradeCost})`"
        :disabled="isBusy"
        size="sm"
        @click="upgrade({ cardId: card.id as CardId })"
      >
        <template #left>
          <CraftingShardIcon />
        </template>
        <template v-if="isUpgrading" #right>
          <UiSpinner size="5" />
        </template>
      </FancyButton>

      <FancyButton
        :text="`Disenchant (+${decraftingReward})`"
        :disabled="card.copiesOwned === 0 || isBusy"
        size="sm"
        variant="error"
        @click="decraft({ cardId: card.id as CardId, amount: 1 })"
      >
        <template #left>
          <CraftingShardIcon />
        </template>
        <template v-if="isDecrafting" #right>
          <UiSpinner size="5" />
        </template>
      </FancyButton>

      <FancyButton
        v-if="extraCopies"
        :text="`Disenchant extras (+${decraftingReward * extraCopies})`"
        :disabled="isBusy"
        size="sm"
        variant="error"
        @click="decraft({ cardId: card.id as CardId, amount: extraCopies })"
      >
        <template #left>
          <CraftingShardIcon />
        </template>
      </FancyButton>
    </div>
  </div>
</template>

<style scoped lang="postcss">
.crafting-card-panel {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--size-3);
}

.preview {
  --pixel-scale: 2;
  width: calc(var(--card-v3-width) * var(--pixel-scale));
  height: calc(var(--card-v3-height) * var(--pixel-scale));
  @screen lt-lg {
    --pixel-scale: 1;
  }
}

.unowned {
  filter: grayscale(50%) brightness(60%);
}

.owned {
  font-weight: var(--font-weight-7);
}

.actions {
  --pixel-scale: 1;
  display: flex;
  flex-direction: column;
  gap: var(--size-2);
  width: 100%;

  > * {
    width: 100%;
  }
}
</style>
