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
import UiModal from '@/ui/components/UiModal.vue';
import { useCollectionPage } from './useCollectionPage';

const { deckBuilder, foilEffectTarget } = useCollectionPage();
const { ownsFoilEffect } = useMyFoilEffects();

const isOpened = computed({
  get: () => !!foilEffectTarget.value,
  set: () => {
    foilEffectTarget.value = null;
  }
});

// null when choosing for the whole deck
const card = computed(() => {
  const target = foilEffectTarget.value;
  if (target?.type !== 'card') return null;
  return (
    deckBuilder.value.mainDeckCards.find(
      card => card.meta.cardId === target.cardId
    ) ?? null
  );
});

const firstFoil = computed(() =>
  deckBuilder.value.mainDeckCards.find(card => card.meta.isFoil)
);

const title = computed(() =>
  card.value ? `Foil effect of ${card.value.blueprint.name}` : 'Foil effect'
);
const subtitle = computed(() => {
  if (card.value) return 'It only changes this card, in this deck.';
  if (!firstFoil.value) {
    return 'This deck has no foil card yet: the ones you add will use this effect.';
  }
  return 'It is used by every foil card of this deck.';
});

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
          description: `Currently ${deckEffect.value.name}.`,
          isOwned: true
        }
      ]
    : []),
  ...Object.values(FOIL_EFFECTS).map(effect => ({
    id: effect.id,
    effect,
    name: effect.name,
    description: effect.description,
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
  isOpened.value = false;
};
</script>

<template>
  <UiModal
    v-model:is-opened="isOpened"
    :title="title"
    :description="subtitle"
    :style="{ '--ui-modal-size': 'var(--size-lg)' }"
  >
    <div class="foil-effect-picker surface fancy-scrollbar">
      <h2>{{ title }}</h2>
      <p class="subtitle">{{ subtitle }}</p>

      <ul>
        <li v-for="option in options" :key="option.id ?? 'deck'">
          <button
            class="option"
            :class="{ selected: option.id === selectedId }"
            :aria-pressed="option.id === selectedId"
            :disabled="!option.isOwned"
            :style="{
              '--effect-color': FOIL_EFFECT_DISPLAY[option.effect.id].color
            }"
            @click="select(option.id)"
          >
            <BlueprintSmallCard
              class="preview"
              :blueprint="
                (card ?? firstFoil)?.blueprint ??
                FOIL_EFFECT_DISPLAY[option.effect.id].showcase
              "
              :foil-effect-id="option.effect.id"
              is-foil
            />
            <span class="name">
              <Icon
                class="effect-icon"
                :icon="FOIL_EFFECT_DISPLAY[option.effect.id].icon"
              />
              {{ option.name }}
            </span>
            <span class="description">{{ option.description }}</span>
            <span v-if="!option.isOwned" class="locked">
              <Icon icon="mdi:lock" />
              Sold in the shop
            </span>
          </button>
        </li>
      </ul>
    </div>
  </UiModal>
</template>

<style scoped lang="postcss">
.foil-effect-picker {
  padding: var(--size-6);
  max-height: 90dvh;
  overflow-y: auto;

  h2 {
    font-size: var(--font-size-4);
  }
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
    gap: var(--size-4);
  }
}

.subtitle {
  margin-block: var(--size-1) var(--size-5);
  color: var(--text-2);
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

  &:hover:not(:disabled),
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

.description {
  font-size: var(--font-size-0);
  color: var(--text-2);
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
