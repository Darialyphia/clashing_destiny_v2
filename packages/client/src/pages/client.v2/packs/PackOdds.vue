<script setup lang="ts">
import { onClickOutside, onKeyStroke } from '@vueuse/core';
import { api, BOOSTER_PACKS_CATALOG } from '@game/api';
import type { PackType } from '@game/api/src/convex/card/card.constants';
import { RARITIES } from '@game/engine/src/card/card.enums';
import type { RerollableRarity } from '@game/engine/src/card/booster/booster';
import { rarityCssColor } from '@/card/components/packV2/rarityColor';
import { useConvexQuery } from '@/convex/composables';

/** The odds of a pack: the server rolls it, and its rerolls, with these very numbers. */
const { packType } = defineProps<{ packType: PackType }>();
const emit = defineEmits<{ close: [] }>();

const RANKS: { id: RerollableRarity; label: string }[] = [
  { id: RARITIES.COMMON, label: 'Common' },
  { id: RARITIES.RARE, label: 'Rare' },
  { id: RARITIES.EPIC, label: 'Epic' },
  { id: RARITIES.LEGENDARY, label: 'Legendary' }
];
const pack = computed(() => BOOSTER_PACKS_CATALOG[packType]);
const { data: rates, error } = useConvexQuery(
  api.cards.packRates,
  computed(() => ({ packType }))
);
const tables = computed(() => {
  if (!rates.value) return [];
  const { pullRates, rerollRates } = rates.value;
  return [
    {
      title: 'In a pack',
      rows: [
        {
          label: `${pack.value.packSize - 1} cards`,
          rates: pullRates.standard
        },
        { label: '1 card, rare or better', rates: pullRates.guaranteedRare }
      ]
    },
    {
      title: 'When you reroll a card',
      rows: RANKS.map(({ id, label }) => ({ label, rates: rerollRates[id] }))
    }
  ];
});
const format = (rate?: number) => (rate ? `${Number(rate.toFixed(2))}%` : '–');

const panel = useTemplateRef('panel');
onClickOutside(panel, () => emit('close'));
onKeyStroke('Escape', () => emit('close'));
</script>

<template>
  <section
    ref="panel"
    class="odds"
    role="dialog"
    aria-label="Odds"
    @pointerdown.stop
  >
    <i class="px-frame px-cut" />
    <table v-for="{ title, rows } in tables" :key="title">
      <thead>
        <tr>
          <th scope="col">{{ title }}</th>
          <th
            v-for="{ id, label } in RANKS"
            :key="id"
            scope="col"
            :style="{ '--rarity': rarityCssColor(id) }"
          >
            {{ label }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="{ label, rates } in rows" :key="label">
          <th scope="row">{{ label }}</th>
          <td v-for="{ id } in RANKS" :key="id">{{ format(rates[id]) }}</td>
        </tr>
      </tbody>
    </table>
    <p v-if="error">The odds could not be loaded. Try again in a moment.</p>
    <p v-else-if="!rates">Loading…</p>
    <p v-else>
      Each card has a {{ pack.foilChance * 100 }}% chance to be foil. A reroll
      never lowers the rarity of a card.
    </p>
  </section>
</template>

<style scoped lang="postcss">
.odds {
  position: absolute;
  right: 0;
  top: calc(100% + 0.8rem);
  isolation: isolate;
  width: 41rem;
  padding: 1.6rem 1.8rem;
  animation: v2-in 0.45s var(--spring);
  --from: 0 -1.5rem;
}
table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  font-size: 1.1rem;
  & + & {
    margin-top: 1.4rem;
  }
}
th,
td {
  padding: 0.4rem 0;
  text-align: right;
  font-weight: 400;
  background: none;
  border: 0;
  &:first-child {
    width: 13.4rem;
    text-align: left;
  }
}
thead th {
  font-weight: 700;
  color: hsl(from var(--rarity) h s 76%);
  &:first-child {
    font: 700 1.4rem/1 var(--display);
    color: var(--bone);
  }
}
tbody tr {
  border-top: 0.06rem solid rgb(from var(--line) r g b / 0.5);
}
tbody th {
  color: var(--soft);
}
td {
  font-variant-numeric: tabular-nums;
}
p {
  table + & {
    margin-top: 1.2rem;
  }
  color: var(--soft);
}
</style>
