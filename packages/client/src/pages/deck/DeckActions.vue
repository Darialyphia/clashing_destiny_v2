<script setup lang="ts">
import { api } from '@game/api';
import { assets } from '@/assets';
import { useAuthedMutation } from '@/auth/composables/useAuth';
import { useMe } from '@/auth/composables/useMe';
import { useCreateDeck } from '@/card/composables/useDecks';
import { useStage } from '@/client-v2/composables/useStage';
import { deckRoute } from '@/shared/composables/useHomeRoute';
import { useToast } from '@/ui/composables/useToast';
import { getErrorMessage } from '@/utils/formatters';
import type { SharedDeck } from './useSharedDeck';

/** Making the deck one's own: crafting what is missing, and adding it to one's decks. */
const { sharedDeck } = defineProps<{ sharedDeck: SharedDeck }>();
const {
  isLoggedIn,
  owned,
  missingCount,
  craftableCount,
  missingCost,
  cardsToCraft
} = sharedDeck;

const { playSound } = useStage();
const { add: addToast } = useToast();
const router = useRouter();
const plural = (count: number) => `${count} card${count === 1 ? '' : 's'}`;

// --- crafting: shards don't come back, so it is asked twice
const { data: me } = useMe();
const shards = computed(() => me.value?.wallet.craftingShards ?? 0);
const shortfall = computed(() => Math.max(0, missingCost.value - shards.value));
const isConfirming = ref(false);
watch(cardsToCraft, () => {
  isConfirming.value = false;
});
const { mutate: craftMissing, isLoading: isCrafting } = useAuthedMutation(
  api.cards.craftMissing,
  {
    onSuccess: ({ craftedCopies }) => {
      playSound('sfx_loot_crate_card_reward_reveal_1');
      addToast({
        title: `${plural(craftedCopies)} crafted`,
        variant: 'success'
      });
    },
    onError: error => {
      playSound('sfx_ui_error');
      addToast({
        title: 'The cards could not be crafted',
        description: getErrorMessage(error),
        variant: 'error'
      });
    }
  }
);
const craft = async () => {
  await craftMissing({ cards: cardsToCraft.value });
  isConfirming.value = false;
};

// --- adding it
const { mutate: createDeck, isLoading: isAdding } = useCreateDeck();
const add = async () => {
  if (!owned.value?.factionId) return;
  const { name, factionId, cards } = owned.value;
  const leftOut = missingCount.value;
  const created = await createDeck({ name, factionId, cards });
  if (!created) {
    addToast({ title: 'The deck could not be added', variant: 'error' });
    return;
  }
  playSound('sfx_unit_deploy');
  addToast({
    title: `${name} is in your decks`,
    description: leftOut
      ? `Without the ${plural(leftOut)} you don’t own.`
      : undefined,
    variant: 'success'
  });
  await router.push(deckRoute(created.deckId));
};
</script>

<template>
  <div class="deck-actions">
    <RouterLink
      v-if="!isLoggedIn"
      class="btn is-main px-cut"
      :to="{ name: 'Login', query: { redirect: $route.fullPath } }"
    >
      Log in to add this deck
    </RouterLink>

    <template v-else-if="owned">
      <template v-if="isConfirming">
        <span>
          Craft {{ plural(craftableCount) }} for {{ missingCost }} shards?
        </span>
        <button
          class="btn is-main px-cut"
          :disabled="isCrafting"
          @click="craft"
        >
          {{ isCrafting ? 'Crafting…' : 'Craft' }}
        </button>
        <button
          class="btn px-cut"
          :disabled="isCrafting"
          @click="isConfirming = false"
        >
          Cancel
        </button>
      </template>
      <template v-else>
        <span v-if="missingCount" class="missing">
          {{ missingCount }} missing
          <small v-if="shortfall">{{ shortfall }} shards short</small>
        </span>
        <span v-else class="complete">You own every card</span>
        <button
          v-if="craftableCount"
          class="btn px-cut"
          :disabled="shortfall > 0"
          @click="isConfirming = true"
        >
          Craft missing cards
          <img :src="assets['icons/currency-shard'].path" alt="shards" />
          {{ missingCost }}
        </button>
        <button
          class="btn is-main px-cut"
          :disabled="isAdding || !owned.factionId"
          :title="
            missingCount
              ? 'The cards you don’t own are left out'
              : 'Add a copy of this deck to yours'
          "
          @click="add"
        >
          Add to my decks
        </button>
      </template>
    </template>
  </div>
</template>

<style scoped lang="postcss">
.deck-actions {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  font-size: 1.1rem;
}
.missing {
  text-align: right;
  font-weight: 700;
  color: #ffc58a;
  small {
    display: block;
    font-weight: 400;
    color: var(--soft);
  }
}
.complete {
  color: var(--cyan);
}
img {
  height: 1.5rem;
}
</style>
