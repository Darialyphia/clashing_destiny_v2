<script setup lang="ts">
import { onKeyStroke } from '@vueuse/core';
import { assets } from '@/assets';
import { useMe } from '@/auth/composables/useMe';
import MatchmakingTimer from '@/matchmaking/components/MatchmakingTimer.vue';
import { usePlay, type PlayAction } from '../composables/usePlay';
import { centerOf, useStage } from '../composables/useStage';
import DeckPicker from './DeckPicker.vue';
import PixelSprite from './PixelSprite.vue';

/** Play, the deck and the mode it starts with: in the same corner on every screen. */
const { data: me } = useMe();
const { fx, shake, playSound } = useStage();
const {
  decks,
  areDecksLoading,
  deck,
  deckIndex,
  stepDeck,
  mode,
  look,
  queue,
  lobby,
  isQueueKnown,
  isQueueBusy,
  joinQueue,
  leaveQueue,
  action: pageAction
} = usePlay();
const router = useRouter();
const route = useRoute();

const isChoosingMode = computed(() => route.name === 'ClientV2Modes');
const isDeckVisible = computed(
  () =>
    !areDecksLoading.value &&
    (isChoosingMode.value ||
      route.name === 'ClientV2Home' ||
      !!pageAction.value?.hasDeck)
);
// the editor of a deck needs the whole side
const isHidden = computed(
  () => route.name === 'ClientV2Collection' && !!route.query.deck
);
const isPickingDeck = ref(false);
watch([isDeckVisible, queue, () => route.name], () => {
  isPickingDeck.value = false;
});

const waiting = computed(() =>
  queue.value ? { label: 'Looking for an opponent' } : pageAction.value?.waiting
);

// what the button does here and now: leave the queue, then what the page asks for, then the chosen mode
const action = computed<PlayAction>(() => {
  if (queue.value) {
    return {
      label: 'Cancel',
      isQuiet: true,
      isDisabled: isQueueBusy.value,
      run: () => void leaveQueue()
    };
  }
  if (pageAction.value) return pageAction.value;
  const { id, cta, sides } = mode.value;
  if (lobby.value) {
    const { id } = lobby.value;
    return {
      label: 'Lobby',
      run: () =>
        void router.push({ name: 'ClientV2Lobbies', query: { lobby: id } })
    };
  }
  if (id === 'lobby') {
    return {
      label: cta,
      run: () => void router.push({ name: 'ClientV2Lobbies' })
    };
  }
  if (sides) {
    return {
      label: cta,
      run: () =>
        void router.push({ name: 'ClientV2Setup', params: { mode: id } })
    };
  }
  return {
    label: cta,
    isDisabled:
      !me.value || !deck.value || !isQueueKnown.value || isQueueBusy.value,
    run() {
      if (!joinQueue()) {
        playSound('sfx_ui_error');
        return false;
      }
      if (isChoosingMode.value) router.push({ name: 'ClientV2Home' });
      return true;
    }
  };
});

const button = useTemplateRef('button');
const onPlay = () => {
  const { run, isQuiet } = action.value;
  const isStarted = run();
  if (isQuiet) playSound('cancel-interaction');
  if (!isStarted) return;
  fx.value.burst({
    ...centerOf(button.value!),
    colors: ['#ffffff', ...look.value.colors],
    count: 60,
    power: 1.5
  });
  shake(0.7);
  playSound('sfx_ui_booster_packexplode');
};

const toggleModes = () => {
  playSound('sfx_ui_panel_swoosh_enter');
  router.push({
    name: isChoosingMode.value ? 'ClientV2Home' : 'ClientV2Modes'
  });
};

const stepWithKey = (offset: number) => (event: KeyboardEvent) => {
  const isTyping =
    event.target instanceof HTMLInputElement ||
    event.target instanceof HTMLTextAreaElement;
  if (isDeckVisible.value && !queue.value && !isTyping) stepDeck(offset);
};
onKeyStroke('ArrowLeft', stepWithKey(-1));
onKeyStroke('ArrowRight', stepWithKey(1));
</script>

<template>
  <section
    v-if="!isHidden"
    class="dock"
    :class="{ 'is-quiet': action.isQuiet }"
    aria-label="Play"
  >
    <Transition name="deck">
      <div
        v-if="isDeckVisible"
        class="deck"
        :style="{ '--accent': deck?.accent }"
      >
        <i class="px-frame px-cut" />
        <template v-if="deck">
          <button
            class="step"
            aria-label="Previous deck"
            :disabled="!!queue"
            @click="stepDeck(-1)"
          >
            <span class="i-mdi-chevron-left" />
          </button>
          <Transition name="swap" mode="out-in">
            <button
              :key="deck.id"
              class="current"
              :aria-label="`${deck.name}: choose another deck`"
              :aria-expanded="isPickingDeck"
              :disabled="!!queue"
              @click="isPickingDeck = !isPickingDeck"
            >
              <span class="portrait">
                <PixelSprite :id="deck.champion" :size="1.9" />
              </span>
              <span class="deck-info">
                <strong>{{ deck.name }}</strong>
                <span class="faction">
                  <img
                    :src="assets[`ui/faction-crest-${deck.faction}`].path"
                    alt=""
                  />
                  {{ deck.problem ? 'Unfinished' : deck.faction }}
                </span>
              </span>
              <span class="all-decks">
                <span class="i-mdi-view-grid" />
                {{ deckIndex + 1 }}/{{ decks.length }}
              </span>
            </button>
          </Transition>
          <button
            class="step"
            aria-label="Next deck"
            :disabled="!!queue"
            @click="stepDeck(1)"
          >
            <span class="i-mdi-chevron-right" />
          </button>
          <Transition name="picker">
            <DeckPicker v-if="isPickingDeck" @close="isPickingDeck = false" />
          </Transition>
        </template>
        <RouterLink v-else class="no-deck" :to="{ name: 'ClientV2Collection' }">
          <strong>You don’t have a deck yet</strong>
          <span>Build one in your collection</span>
        </RouterLink>
      </div>
    </Transition>

    <button
      class="mode px-cut"
      :disabled="!!waiting || !!lobby"
      @click="toggleModes"
    >
      <template v-if="waiting">{{ waiting.label }}</template>
      <template v-else-if="lobby">You’re in “{{ lobby.name }}”</template>
      <template v-else-if="isChoosingMode">Back</template>
      <template v-else>
        {{ look.name }}
        <span class="change">
          Change mode
          <span class="i-mdi-chevron-right" />
        </span>
      </template>
    </button>

    <button
      ref="button"
      class="play"
      :disabled="action.isDisabled"
      @click="onPlay"
    >
      <i class="glow" />
      <i class="lip px-cut" />
      <span class="face play-face px-cut">
        <i class="sheen" />
        <Transition name="label" mode="out-in">
          <span v-if="waiting" key="waiting" class="label searching">
            <MatchmakingTimer
              v-if="queue?.joinedAt"
              class="time"
              :joined-at="queue.joinedAt"
            />
            <span v-else class="time">{{ pageAction?.waiting?.progress }}</span>
            <small>Cancel</small>
          </span>
          <span v-else :key="action.label" class="label">
            {{ action.label }}
          </span>
        </Transition>
      </span>
    </button>
  </section>
</template>

<style scoped lang="postcss">
.dock {
  position: absolute;
  z-index: 20;
  right: 3rem;
  bottom: 2.75rem;
  width: 27rem;
  display: grid;
  animation: v2-in 0.9s var(--spring) backwards 0.4s;
}

.deck {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  height: 6.75rem;
  margin-bottom: 0.4rem;
}
.step {
  width: 3.2rem;
  height: 100%;
  display: grid;
  place-items: center;
  font-size: 2.2rem;
  color: var(--gold);
  transition:
    translate 0.4s var(--spring),
    color 0.2s;
  &:not(:disabled):hover {
    color: white;
    &:first-of-type {
      translate: -0.25rem;
    }
    &:last-of-type {
      translate: 0.25rem;
    }
  }
  &:disabled {
    opacity: 0.3;
  }
}
.current {
  min-width: 0;
  height: 100%;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  &:not(:disabled):hover {
    background: linear-gradient(90deg, #0000, var(--raised) 30% 70%, #0000);
    .all-decks {
      color: white;
    }
  }
}
.deck-info {
  flex: 1;
  min-width: 0;
  strong {
    display: block;
    overflow: hidden;
    font: 700 1.75rem/1.15 var(--display);
    white-space: nowrap;
    text-overflow: ellipsis;
  }
}
.all-decks {
  display: grid;
  justify-items: center;
  gap: 0.15rem;
  font-size: 0.95rem;
  font-variant-numeric: tabular-nums;
  color: var(--cyan);
  > span {
    font-size: 1.6rem;
  }
}
.picker-enter-active {
  transition:
    opacity 0.12s,
    scale 0.45s var(--spring);
}
.picker-leave-active {
  transition: opacity 0.1s;
}
.picker-enter-from {
  opacity: 0;
  scale: 0.92;
}
.picker-leave-to {
  opacity: 0;
}
.portrait {
  position: relative;
  width: 6.6rem;
  height: 6.75rem;
  flex: none;
  /* the champion stands a little higher than its panel */
  > * {
    left: 50%;
    bottom: 1.3rem;
  }
}
.no-deck {
  grid-column: 1 / -1;
  padding-inline: 1.6rem;
  strong {
    display: block;
    font: 700 1.75rem/1.15 var(--display);
  }
  span {
    font-size: 1.1rem;
    color: var(--cyan);
  }
}
.faction {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 1.05rem;
  text-transform: capitalize;
  color: var(--accent);
  img {
    height: 1.4rem;
  }
}
.mode {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 3.1rem;
  margin-bottom: 0.5rem;
  padding-inline: 1.2rem;
  font-size: 1.25rem;
  font-weight: 700;
  text-shadow: 0 0.12rem 0.4rem var(--ink);
  .change {
    display: flex;
    align-items: center;
    gap: 0.2rem;
    margin-left: auto;
    color: var(--cyan);
    > span {
      font-size: 1.6rem;
      transition: translate 0.4s var(--spring);
    }
  }
  /* the corners are cut: an outline around the button would be too */
  &:focus-visible {
    outline-offset: -0.4rem;
  }
  /* only a line of text while there is nothing to change */
  &:not(:disabled) {
    background: var(--raised);
    transition: background-color 0.2s;
    &:hover {
      background: color-mix(in srgb, var(--raised), white 14%);
      .change {
        color: white;
        > span {
          translate: 0.25rem;
        }
      }
    }
  }
}

.play {
  --lip-color: color-mix(in srgb, var(--play-deep) 42%, var(--ink));
  --light: var(--play);
  position: relative;
  height: 6.9rem;
  color: white;
  text-align: center;
  transition:
    scale 0.6s var(--spring),
    --play 0.4s,
    --play-deep 0.4s;
  &:hover {
    scale: 1.045;
  }
  .is-quiet & {
    --play: #655d70;
    --play-deep: #443e4c;
    --lip-color: var(--sunk);
    --light: #8d7f9b;
  }
}
.play:disabled {
  --light: #0000;
  filter: saturate(0.2) brightness(0.55);
  scale: 1;
  .sheen {
    display: none;
  }
}
.glow {
  position: absolute;
  inset: 0.5rem 0.25rem -0.2rem;
  background: var(--light);
  filter: blur(1.7rem);
  opacity: 0.45;
  animation: breathe 2.6s ease-in-out infinite;
  .play:hover & {
    opacity: 0.95;
    animation: none;
  }
}
@keyframes breathe {
  50% {
    opacity: 0.8;
  }
}
/* a thick key: the face sinks to the lip when it is pressed */
.lip,
.face {
  --step: 0.38rem;
  position: absolute;
  inset: 0 0 0.6rem;
}
.lip {
  translate: 0 0.6rem;
  background: var(--lip-color);
}
.face {
  display: grid;
  place-items: center;
  overflow: hidden;
  transition: translate 0.35s var(--spring);
  .play:active & {
    translate: 0 0.5rem;
    transition-duration: 0.04s;
  }
  &::after {
    content: '';
    position: absolute;
    inset: 0.42rem;
    clip-path: inherit;
    border: 0.12rem solid #ffffff59;
  }
}
.sheen {
  position: absolute;
  inset: 0 auto 0 -40%;
  width: 28%;
  background: linear-gradient(90deg, #fff0, #ffffffa6, #fff0);
  transform: skewX(-24deg);
  animation: sheen 4.5s ease-in-out infinite;
  .play:hover & {
    animation-duration: 1.1s;
  }
}
@keyframes sheen {
  0%,
  45% {
    left: -40%;
  }
  100% {
    left: 130%;
  }
}
.label {
  font: 800 3.9rem/1 var(--display);
  letter-spacing: 0.05em;
  padding-bottom: 0.5rem;
  &.searching {
    display: flex;
    align-items: baseline;
    gap: 1.2rem;
    letter-spacing: 0;
    small {
      font:
        700 1.3rem/1 'Lato',
        sans-serif;
      color: #ffc6d9;
    }
  }
  .time {
    font: inherit;
    font-variant-numeric: tabular-nums;
  }
}

.label-enter-active,
.label-leave-active,
.swap-enter-active,
.swap-leave-active {
  transition:
    opacity 0.12s,
    translate 0.35s var(--spring);
}
.label-enter-from,
.swap-enter-from {
  opacity: 0;
  translate: 0 1.4rem;
}
.label-leave-to,
.swap-leave-to {
  opacity: 0;
  translate: 0 -1rem;
  transition-duration: 0.1s;
}
.deck-enter-active {
  transition:
    opacity 0.2s,
    translate 0.5s var(--spring);
}
.deck-leave-active {
  position: absolute;
  bottom: 100%;
  inset-inline: 0;
  transition:
    opacity 0.15s,
    translate 0.2s ease-in;
}
.deck-enter-from,
.deck-leave-to {
  opacity: 0;
  translate: 0 3rem;
}
</style>
