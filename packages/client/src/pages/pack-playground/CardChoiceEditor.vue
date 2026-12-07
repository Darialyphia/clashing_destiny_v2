<script setup lang="ts">
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import type { Rarity } from '@game/engine/src/card/card.enums';
import type { FakeCardChoice } from '@/card/components/packV2/fakePackSource';
import { PACK_RARITIES } from './playgroundPresets';

const { pool } = defineProps<{ pool: CardBlueprint[] }>();
/** edited in place */
const choice = defineModel<FakeCardChoice>({ required: true });

const cardsOfRarity = computed(() =>
  pool
    .filter(card => card.rarity === choice.value.rarity)
    .sort((a, b) => a.name.localeCompare(b.name))
);

// a card chosen by hand no longer fits once its rarity changes
const setRarity = (rarity: Rarity) => {
  choice.value.rarity = rarity;
  choice.value.blueprintId = undefined;
};
</script>

<template>
  <div class="choice">
    <slot />
    <select
      :value="choice.rarity"
      @change="setRarity(($event.target as HTMLSelectElement).value as Rarity)"
    >
      <option v-for="rarity in PACK_RARITIES" :key="rarity" :value="rarity">
        {{ rarity }}
      </option>
    </select>
    <select v-model="choice.blueprintId" class="card-select">
      <option :value="undefined">Any {{ choice.rarity }}</option>
      <option v-for="card in cardsOfRarity" :key="card.id" :value="card.id">
        {{ card.name }}
      </option>
    </select>
    <label class="foil">
      <input v-model="choice.isFoil" type="checkbox" />
      foil
    </label>
  </div>
</template>

<style scoped lang="postcss">
.choice {
  display: flex;
  align-items: center;
  gap: var(--size-1);
}

select {
  min-width: 0;
}

.card-select {
  flex: 1;
}

.foil {
  display: flex;
  align-items: center;
  gap: var(--size-1);
}
</style>
