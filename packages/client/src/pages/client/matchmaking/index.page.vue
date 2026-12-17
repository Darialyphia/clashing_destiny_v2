<script setup lang="ts">
import {
  useJoinMatchmaking,
  useLeaveMatchmaking
} from '@/matchmaking/composables';
import { useMatchmakingList } from './useMatchmakingList';
import { useMe } from '@/auth/composables/useMe';
import { useDecks, type UserDeck } from '@/card/composables/useDecks';
import FancyButton from '@/ui/components/FancyButton.vue';
import type { DeckId } from '@game/api';
import MatchmakingTimer from '@/matchmaking/components/MatchmakingTimer.vue';
import PlayerDeckCard from '@/player/components/PlayerDeckCard.vue';
import DeckCarousel from '@/player/components/DeckCarousel.vue';
import PageTitle from '@/shared/components/PageTitle.vue';
import BackButton from '@/shared/components/BackButton.vue';
import CardQuiz from '@/matchmaking/components/CardQuiz.vue';

definePage({
  name: 'Matchmaking',
  meta: {
    wrapperClass: 'page-blur'
  }
});

const { data: me } = useMe();
const { data: decks, isLoading: isLoadingDecks } = useDecks();

const { data: matchmakings } = useMatchmakingList();
const { mutate: join, isLoading: isJoining } = useJoinMatchmaking();
const { mutate: leave, isLoading: isLeaving } = useLeaveMatchmaking();

const selectedDeckId = ref<string | null>(null);
const selectedQueueName = ref<string | null>(null);
watch(
  matchmakings,
  newMatchmakings => {
    if (newMatchmakings?.length) {
      selectedQueueName.value = newMatchmakings[0]?.name;
    }
  },
  { immediate: true }
);
watch(
  decks,
  newDecks => {
    if (newDecks?.length) {
      selectedDeckId.value = newDecks[0]?.id;
    }
  },
  { immediate: true }
);

const isInMatchmaking = computed(() => {
  return !!me.value?.currentJoinedMatchmaking;
});

const canJoin = computed(() => {
  return (
    selectedDeckId.value && selectedQueueName.value && !isInMatchmaking.value
  );
});

// kept here so the ring comes back on the same deck after leaving the queue
const focusedDeckIndex = ref(0);
const selectDeck = (deck: UserDeck) => {
  if (deck.isValid.result === 'failure') return;
  selectedDeckId.value = deck.id;
};
</script>

<template>
  <div class="page">
    <BackButton
      class="absolute top-10 left-8 lt-lg:top-3 lt-lg:left-0"
      :to="{ name: 'SelectMode' }"
    />

    <PageTitle title="Matchmaking" />

    <Transition mode="out-in">
      <section v-if="isInMatchmaking" class="surface quiz-section">
        <CardQuiz />
      </section>
      <section v-else class="decks-section">
        <p v-if="isLoadingDecks" class="empty-state">Loading decks...</p>

        <p v-else-if="!decks?.length" class="surface empty-state">
          No decks available. Create a deck first!
        </p>

        <DeckCarousel
          v-else
          v-model:focused-index="focusedDeckIndex"
          class="carousel"
          :decks="decks"
          @select="selectDeck"
        >
          <template #default="{ deck }">
            <div
              class="deck-option"
              :class="{ selected: selectedDeckId === deck.id }"
            >
              <PlayerDeckCard
                :deck="deck"
                :card-skin-id="deck.cardSkinId ?? undefined"
              />
            </div>
          </template>
        </DeckCarousel>
      </section>
    </Transition>

    <footer class="py-8">
      <FancyButton
        v-if="!isInMatchmaking"
        :disabled="!canJoin || isJoining"
        :text="isJoining ? 'Joining...' : 'Join Queue'"
        size="lg"
        @click="
          join({
            name: selectedQueueName!,
            deckId: selectedDeckId as DeckId
          })
        "
      />

      <template v-else>
        <FancyButton
          :disabled="isLeaving"
          :text="isLeaving ? 'Leaving...' : 'Leave Queue'"
          size="lg"
          @click="leave({})"
        />
        <MatchmakingTimer :joined-at="me.currentJoinedMatchmaking!.joinedAt" />
      </template>
    </footer>
  </div>
</template>

<style scoped lang="postcss">
.page {
  height: 100dvh;
  display: flex;
  flex-direction: column;
  padding-top: var(--size-7);
  padding-bottom: var(--size-8);
  background: url('@/assets/backgrounds/main-menu-overlay.png');
  background-size: 100% 100%;
  @screen lt-lg {
    padding-top: var(--size-3);
  }
}

.decks-section {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.carousel {
  flex: 1;
}

footer {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--size-4);
}

@property --selected-deck-angle {
  syntax: '<angle>';
  inherits: false;
  initial-value: 0deg;
}

@keyframes selected-deck-rotate {
  from {
    --selected-deck-angle: 0deg;
  }
  to {
    --selected-deck-angle: 360deg;
  }
}

.deck-option {
  position: relative;
  &.selected::after {
    content: '';
    position: absolute;
    inset: 0;
    background: conic-gradient(
      from var(--selected-deck-angle) at center,
      var(--yellow-2),
      transparent,
      var(--orange-7),
      transparent,
      var(--yellow-10),
      transparent,
      cyan
    );
    animation: selected-deck-rotate 3.5s linear infinite;
    mask-image: url(@/assets/ui/card/v3/deck.png);
    mask-size: cover;
    transform-origin: center;
    scale: 1.05;
    z-index: -1;
  }
}

.quiz-section {
  min-height: 0;
  width: min(52rem, 100%);
  margin: auto;
  overflow-y: auto;
}

.empty-state {
  text-align: center;
  padding: var(--size-8);
  color: #a8a8a8;
  font-size: var(--font-size-2);
  margin-inline: auto;
}

.v-enter-active,
.v-leave-active {
  transition: all 0.3s var(--ease-3);
}
.v-enter-from,
.v-leave-to {
  opacity: 0;
  translate: 0 -10px;
  scale: 0.5;
}
</style>
