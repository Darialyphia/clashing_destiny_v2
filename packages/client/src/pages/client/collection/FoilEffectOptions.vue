<script setup lang="ts">
import { Icon } from '@iconify/vue';
import {
  DEFAULT_FOIL_EFFECT,
  FOIL_EFFECTS,
  getFoilEffect
} from '@game/engine/src/card/foil-effects';
import BlueprintSmallCard from '@/card/components/BlueprintSmallCard.vue';
import { useMyFoilEffects } from '@/card/composables/useMyFoilEffects';
import { FOIL_EFFECT_DISPLAY } from '@/card/foil-effect-display';
import { useCollectionPage } from './useCollectionPage';
import { SHOP_CATEGORIES } from '@game/api';

// null: the foil effect of the whole deck
const { cardId } = defineProps<{ cardId: string | null }>();
const emit = defineEmits<{ selected: [] }>();

const { deckBuilder, goToCosmeticShop, cardSkinId } = useCollectionPage();
const { ownsFoilEffect } = useMyFoilEffects();

const card = computed(() =>
  cardId
    ? (deckBuilder.value.mainDeckCards.find(
        card => card.meta.cardId === cardId
      ) ?? null)
    : null
);

const firstFoil = computed(() =>
  deckBuilder.value.mainDeckCards.find(card => card.meta.isFoil)
);

const deckEffect = computed(() =>
  getFoilEffect(deckBuilder.value.deck.foilEffectId)
);

const options = computed(() => [
  ...(card.value
    ? [
        {
          // null: the card has no effect of its own
          id: null,
          effect: deckEffect.value,
          name: 'Deck effect',
          isOwned: true
        }
      ]
    : []),
  ...Object.values(FOIL_EFFECTS).map(effect => ({
    id: effect.id,
    effect,
    name: effect.name,
    isOwned: ownsFoilEffect(effect.id)
  }))
]);

const selectedId = computed(() =>
  card.value
    ? (card.value.meta.foilEffectId ?? null)
    : (deckBuilder.value.deck.foilEffectId ?? DEFAULT_FOIL_EFFECT.id)
);

const select = (id: string | null) => {
  if (card.value) {
    deckBuilder.value.setCardFoilEffect(card.value.meta.cardId, id);
  } else {
    deckBuilder.value.setFoilEffect(id);
  }
  emit('selected');
};
</script>

<template>
  <ul class="foil-effect-options">
    <li v-for="option in options" :key="option.id ?? 'deck'">
      <button
        class="option"
        :class="{
          selected: option.id === selectedId,
          'not-owned': !option.isOwned
        }"
        :aria-pressed="option.id === selectedId"
        :style="{
          '--effect-color': FOIL_EFFECT_DISPLAY[option.effect.id].color
        }"
        @click="
          option.isOwned
            ? select(option.id)
            : goToCosmeticShop(SHOP_CATEGORIES.FOIL_EFFECTS.id)
        "
      >
        <BlueprintSmallCard
          class="preview"
          :blueprint="
            (card ?? firstFoil)?.blueprint ??
            FOIL_EFFECT_DISPLAY[option.effect.id].showcase
          "
          :foil-effect-id="option.effect.id"
          :card-skin-id="cardSkinId"
          is-foil
        />
        <span class="name">
          <Icon
            class="effect-icon"
            :icon="FOIL_EFFECT_DISPLAY[option.effect.id].icon"
          />
          {{ option.name }}
        </span>
        <span v-if="!option.isOwned" class="locked">
          <Icon icon="mdi:lock" />
          Sold in the shop
        </span>
      </button>
    </li>
  </ul>
</template>

<style scoped lang="postcss">
.foil-effect-options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: var(--size-4);
}

.option {
  --pixel-scale: 1.5;
  width: 100%;
  height: 100%;
  padding: var(--size-6) var(--size-3) var(--size-4);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--size-2);
  text-align: center;
  background: #0004;
  border: solid 2px hsl(var(--color-primary-hsl) / 0.2);
  transition: border-color 0.2s;

  &:hover,
  &:focus-visible {
    border-color: hsl(var(--color-primary-hsl) / 0.7);
  }
  &.selected {
    border-color: var(--effect-color);
    box-shadow: inset 0 0 24px -8px var(--effect-color);
  }
}

.preview {
  margin-bottom: var(--size-4);
}

.not-owned :is(.preview, .name) {
  filter: grayscale(1);
}

.name {
  display: flex;
  align-items: center;
  gap: var(--size-1);
  font-size: var(--font-size-3);
  font-weight: var(--font-weight-7);
}

.effect-icon {
  color: var(--effect-color);
}

.locked {
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: var(--size-1);
  color: var(--yellow-5);
  font-size: var(--font-size-0);
  font-weight: var(--font-weight-7);
}
</style>
