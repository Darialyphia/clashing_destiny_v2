<script setup lang="ts">
import { onKeyStroke } from '@vueuse/core';
import { usePlay } from '@/client-v2/composables/usePlay';
import { MODES } from '@/client-v2/play-modes';
import DeckSetup from './DeckSetup.vue';

definePage({
  name: 'ClientV2Setup',
  meta: {
    requiresAuth: true
  }
});

const { decks, areDecksLoading, modeId, mode: playedMode } = usePlay();
const router = useRouter();
const route = useRoute<'ClientV2Setup'>();

// only the modes where the player chooses both decks need a setup
const mode = MODES.find(({ id, sides }) => sides && id === route.params.mode);
if (mode) modeId.value = mode.id;
else router.replace({ name: 'ClientV2Modes' });

const hasReadyDeck = computed(() => decks.value.some(deck => !deck.problem));

onKeyStroke('Escape', () => {
  router.push({ name: 'ClientV2Home' });
});
</script>

<template>
  <!-- a page needs a single root: the transition between pages animates it -->
  <DeckSetup v-if="mode && hasReadyDeck" :mode="mode" />
  <main v-else class="notice">
    <p v-if="areDecksLoading">Loading your decks…</p>
    <template v-else>
      <h1>You need a finished deck to play {{ playedMode.name }}</h1>
      <RouterLink
        class="btn is-main px-cut"
        :to="{ name: 'ClientV2Collection' }"
      >
        Build a deck
      </RouterLink>
    </template>
  </main>
</template>

<style scoped lang="postcss">
.notice {
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 2rem;
  font-size: 1.4rem;
  text-align: center;
}
h1 {
  max-width: 34rem;
  font-size: 3.4rem;
}
</style>
