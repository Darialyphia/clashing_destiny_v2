<script setup lang="ts">
import { onKeyStroke } from '@vueuse/core';
import { assets } from '@/assets';
import DeckPicker from './DeckPicker.vue';
import PixelSprite from './PixelSprite.vue';
import { isFull } from './prototypeLobbies';
import { centerOf, usePrototype } from './usePrototype';

/** Play, the deck and the mode it starts with: in the same corner on every screen. */
const {
  section,
  collection,
  lobbies,
  deck,
  deckIndex,
  selectDeck,
  mode,
  playColors,
  isChoosingMode,
  toggleModes,
  setup,
  startSetup,
  duel,
  matchStatus,
  progress,
  play,
  cancelSearch,
  fx,
  shake,
  playSound
} = usePrototype();

const { decks, isEditing } = collection;
const isSearching = computed(() => matchStatus.value === 'searching');
const isDeckVisible = computed(
  () =>
    section.value === 'home' ||
    (section.value === 'lobbies' && !lobbies.isWatching.value) ||
    isChoosingMode.value
);
const isPickingDeck = ref(false);
watch([isDeckVisible, isSearching, section], () => {
  isPickingDeck.value = false;
});
// what is waited for: another player, or the end of the game of two AIs
const waiting = computed(() =>
  duel.value
    ? {
        label: 'The AIs are playing their game',
        progress: `Turn ${progress.value + 1}`
      }
    : {
        label: 'Looking for an opponent',
        progress: `0:${String(progress.value).padStart(2, '0')}`
      }
);

// on the screens that prepare a game, Play does what comes next there
type Action = {
  label: string;
  run: () => boolean | void;
  isDisabled?: boolean;
  /** goes back rather than forward */
  isQuiet?: boolean;
};
const { joined, selected } = lobbies;
const sectionAction = computed((): Action | null => {
  if (isChoosingMode.value || isSearching.value) return null;
  if (section.value === 'setup') {
    return {
      label: mode.value.cta,
      run: startSetup,
      isDisabled: !setup.isReady.value
    };
  }
  if (section.value !== 'lobbies') return null;
  if (joined.value) {
    return lobbies.isOwner.value
      ? {
          label: 'Start',
          run: lobbies.start,
          isDisabled: !lobbies.isReady.value
        }
      : { label: 'Leave', run: lobbies.leave, isQuiet: true };
  }
  // a form has its own button to go on
  if (lobbies.isCreating.value) {
    return { label: 'Cancel', run: lobbies.stopCreating, isQuiet: true };
  }
  if (lobbies.isAskingPassword.value) {
    return { label: 'Cancel', run: lobbies.resetPassword, isQuiet: true };
  }
  if (!selected.value) {
    return { label: 'Create', run: lobbies.startCreating, isQuiet: true };
  }
  if (selected.value.status === 'ongoing') {
    return { label: 'In game', run() {}, isDisabled: true };
  }
  return {
    label: isFull(selected.value) ? 'Watch' : 'Join',
    run: lobbies.join
  };
});
const isQuiet = computed(
  () => isSearching.value || !!sectionAction.value?.isQuiet
);
const label = computed(
  () => sectionAction.value?.label ?? (joined.value ? 'Lobby' : mode.value.cta)
);

const button = useTemplateRef('button');
const celebrate = () => {
  fx.value.burst({
    ...centerOf(button.value!),
    colors: ['#ffffff', ...playColors.value],
    count: 60,
    power: 1.5
  });
  shake(0.7);
  playSound('sfx_ui_booster_packexplode');
};
const onPlay = () => {
  if (sectionAction.value) {
    const { run, isQuiet } = sectionAction.value;
    const isDone = run();
    if (isQuiet) playSound('cancel-interaction');
    else if (isDone) celebrate();
    return;
  }
  if (isSearching.value) {
    cancelSearch();
    playSound('cancel-interaction');
    return;
  }
  play();
  // refused, or nothing to start
  if (matchStatus.value !== 'idle') celebrate();
};

const step = (offset: number) => selectDeck(deckIndex.value + offset);
const stepWithKey = (offset: number) => (event: KeyboardEvent) => {
  const isTyping =
    event.target instanceof HTMLInputElement ||
    event.target instanceof HTMLTextAreaElement;
  if (isDeckVisible.value && !isSearching.value && !isTyping) step(offset);
};
onKeyStroke('ArrowLeft', stepWithKey(-1));
onKeyStroke('ArrowRight', stepWithKey(1));
</script>

<template>
  <!-- the deck editor needs the room, and ends with a button of its own -->
  <section
    v-if="!isEditing"
    class="dock"
    :class="{ 'is-quiet': isQuiet }"
    aria-label="Play"
  >
    <Transition name="deck">
      <div
        v-if="isDeckVisible"
        class="deck"
        :style="{ '--accent': deck.accent }"
      >
        <i class="px-frame px-cut" />
        <button
          class="step"
          aria-label="Previous deck"
          :disabled="isSearching"
          @click="step(-1)"
        >
          <span class="i-mdi-chevron-left" />
        </button>
        <Transition name="swap" mode="out-in">
          <button
            :key="deck.id"
            class="current"
            :aria-label="`${deck.name}: choose another deck`"
            :aria-expanded="isPickingDeck"
            :disabled="isSearching"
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
                {{ deck.missing ? 'Unfinished' : deck.faction }}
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
          :disabled="isSearching"
          @click="step(1)"
        >
          <span class="i-mdi-chevron-right" />
        </button>
        <Transition name="picker">
          <DeckPicker v-if="isPickingDeck" @close="isPickingDeck = false" />
        </Transition>
      </div>
    </Transition>

    <button
      class="mode"
      :disabled="isSearching || !!joined"
      :aria-expanded="isChoosingMode"
      @click="toggleModes()"
    >
      <template v-if="isSearching">{{ waiting.label }}</template>
      <template v-else-if="isChoosingMode">Back</template>
      <template v-else>
        {{ joined ? 'You’re in a lobby' : mode.name }}
        <span v-if="!joined" class="change">Change</span>
      </template>
    </button>

    <button
      ref="button"
      class="play"
      :disabled="sectionAction?.isDisabled"
      @click="onPlay"
    >
      <i class="glow" />
      <i class="lip px-cut" />
      <span class="face play-face px-cut">
        <i class="sheen" />
        <Transition name="label" mode="out-in">
          <span v-if="isSearching" key="searching" class="label searching">
            <span class="time">{{ waiting.progress }}</span>
            <small>Cancel</small>
          </span>
          <span v-else :key="label" class="label">{{ label }}</span>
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
  animation: proto-in 0.9s var(--spring) backwards 0.4s;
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
  justify-self: center;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.6rem 1.2rem 0.75rem;
  font-size: 1.2rem;
  font-weight: 700;
  text-shadow: 0 0.12rem 0.4rem var(--ink);
  .change {
    color: var(--cyan);
    font-weight: 400;
    text-decoration: underline;
    text-underline-offset: 0.25em;
  }
  &:not(:disabled):hover .change {
    color: white;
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
