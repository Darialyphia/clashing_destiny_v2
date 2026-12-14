<script setup lang="ts">
import { useConvexQuery } from '@/convex/composables';
import { api } from '@game/api';
import { RARITIES } from '@game/engine/src/card/card.enums';
import type {
  RarityPercentages,
  RerollableRarity
} from '@game/engine/src/card/booster/booster';
import UiModal from '@/ui/components/UiModal.vue';
import { rarityCssColor } from './rarityColor';

/**
 * The published rates of a Booster Pack type: its Pull Rates per slot type and its
 * Reroll Rates per original Rarity. The numbers always come from the server, which
 * rolls packs and rerolls with the very same weights.
 */
const { packType } = defineProps<{ packType: string }>();
const isOpened = defineModel<boolean>('isOpened', { required: true });

// public: the rates are readable without being signed in
const { data: rates, isLoading } = useConvexQuery(
  api.cards.packRates,
  computed(() => ({ packType }))
);

const RARITY_ORDER: RerollableRarity[] = [
  RARITIES.COMMON,
  RARITIES.RARE,
  RARITIES.EPIC,
  RARITIES.LEGENDARY
];

const RARITY_NAMES: Record<RerollableRarity, string> = {
  [RARITIES.COMMON]: 'Common',
  [RARITIES.RARE]: 'Rare',
  [RARITIES.EPIC]: 'Epic',
  [RARITIES.LEGENDARY]: 'Legendary'
};

const pullRows = computed(() =>
  rates.value
    ? [
        { label: 'Standard slot', rates: rates.value.pullRates.standard },
        {
          label: 'Guaranteed Rare slot',
          rates: rates.value.pullRates.guaranteedRare
        }
      ]
    : []
);

const rerollRows = computed(() =>
  rates.value
    ? RARITY_ORDER.map(rarity => ({
        rarity,
        rates: rates.value!.rerollRates[rarity]
      }))
    : []
);

/** A percentage with at most two decimals, or a dash for a rarity that can't come up. */
const formatRate = (rates: RarityPercentages, rarity: RerollableRarity) => {
  const rate = rates[rarity];
  return rate ? `${Number(rate.toFixed(2))}%` : '–';
};
</script>

<template>
  <UiModal
    v-model:is-opened="isOpened"
    title="Rates"
    description="The Pull Rates and Reroll Rates of this Booster Pack"
    :style="{ '--ui-modal-size': 'var(--size-lg)' }"
  >
    <div class="rates surface">
      <p v-if="isLoading || !rates" class="loading">Loading rates…</p>

      <template v-else>
        <section>
          <h2>Pull Rates</h2>
          <p class="explainer">
            The chance of each Rarity for a card of the pack, by slot.
          </p>
          <table>
            <thead>
              <tr>
                <th scope="col">Slot</th>
                <th
                  v-for="rarity in RARITY_ORDER"
                  :key="rarity"
                  scope="col"
                  :style="{ color: rarityCssColor(rarity) }"
                >
                  {{ RARITY_NAMES[rarity] }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in pullRows" :key="row.label">
                <th scope="row">{{ row.label }}</th>
                <td v-for="rarity in RARITY_ORDER" :key="rarity">
                  {{ formatRate(row.rates, rarity) }}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <section>
          <h2>Reroll Rates</h2>
          <p class="explainer">
            The chance of each Rarity for the new card, by Rarity of the card
            you reroll. A reroll never lowers the Rarity.
          </p>
          <table>
            <thead>
              <tr>
                <th scope="col">Rerolled card</th>
                <th
                  v-for="rarity in RARITY_ORDER"
                  :key="rarity"
                  scope="col"
                  :style="{ color: rarityCssColor(rarity) }"
                >
                  {{ RARITY_NAMES[rarity] }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in rerollRows" :key="row.rarity">
                <th scope="row" :style="{ color: rarityCssColor(row.rarity) }">
                  {{ RARITY_NAMES[row.rarity] }}
                </th>
                <td v-for="rarity in RARITY_ORDER" :key="rarity">
                  {{ formatRate(row.rates, rarity) }}
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      </template>
    </div>
  </UiModal>
</template>

<style scoped lang="postcss">
.rates {
  display: grid;
  gap: var(--size-5);
  padding: var(--size-5);
}

h2 {
  font-size: var(--font-size-4);
  font-weight: var(--font-weight-7);
}

.explainer,
.loading {
  font-size: var(--font-size-1);
  opacity: 0.8;
}

table {
  width: 100%;
  margin-top: var(--size-2);
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}

th,
td {
  padding: var(--size-1) var(--size-2);
  text-align: right;
  border-bottom: solid 1px hsl(0 0% 100% / 0.1);
}

th[scope='row'],
thead th:first-child {
  text-align: left;
}

thead th {
  font-weight: var(--font-weight-7);
}
</style>
