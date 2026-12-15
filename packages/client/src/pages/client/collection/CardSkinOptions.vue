<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { SHOP_CATEGORIES } from '@game/api';
import {
  CARD_SKINS,
  DEFAULT_CARD_SKIN,
  getCardSkin
} from '@game/engine/src/card/card-skins';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import { CARD_SKIN_DISPLAY } from '@/card/card-skin-display';
import { useMyCardSkins } from '@/card/composables/useMyCardSkins';
import { getDeckCover } from '@/card/deck-cover';
import { useCollectionPage } from './useCollectionPage';

const { deckBuilder, goToCosmeticShop } = useCollectionPage();
const { ownsCardSkin } = useMyCardSkins();

// every skin is shown on the card of the cover of the deck
const cover = computed(() =>
  getDeckCover(
    deckBuilder.value.mainDeckCards,
    deckBuilder.value.deck.coverBlueprintId
  )
);

const options = computed(() =>
  Object.values(CARD_SKINS).map(skin => ({
    skin,
    isOwned: ownsCardSkin(skin.id),
    preview: cover.value?.blueprint ?? CARD_SKIN_DISPLAY[skin.id].showcase
  }))
);

const selectedId = computed(
  () =>
    getCardSkin(deckBuilder.value.deck.cardSkinId ?? DEFAULT_CARD_SKIN.id).id
);

const select = (id: string) => {
  // the default skin is stored as none, like for the decks that never had one
  deckBuilder.value.setCardSkin(id === DEFAULT_CARD_SKIN.id ? null : id);
};
</script>

<template>
  <ul class="card-skin-options">
    <li v-for="option in options" :key="option.skin.id">
      <button
        class="option"
        :class="{
          selected: option.skin.id === selectedId,
          'not-owned': !option.isOwned
        }"
        :aria-pressed="option.skin.id === selectedId"
        @click="
          option.isOwned
            ? select(option.skin.id)
            : goToCosmeticShop(SHOP_CATEGORIES.CARD_SKINS.id)
        "
      >
        <BlueprintCard
          class="preview"
          :blueprint="option.preview"
          :card-skin-id="option.skin.id"
          :is-tilt-enabled="false"
        />
        <span class="name">{{ option.skin.name }}</span>
        <span v-if="!option.isOwned" class="locked">
          <Icon icon="mdi:lock" />
          Sold in the shop
        </span>
      </button>
    </li>
  </ul>
</template>

<style scoped lang="postcss">
.card-skin-options {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
  gap: var(--size-4);
}

.option {
  --pixel-scale: 1;
  width: 100%;
  height: 100%;
  padding: var(--size-4) var(--size-3);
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
    border-color: var(--primary);
    box-shadow: inset 0 0 24px -8px var(--primary);
  }
}

.not-owned :is(.preview, .name) {
  filter: grayscale(1);
}

.name {
  font-size: var(--font-size-3);
  font-weight: var(--font-weight-7);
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
