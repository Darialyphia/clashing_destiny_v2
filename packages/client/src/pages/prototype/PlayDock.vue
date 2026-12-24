<script setup lang="ts">
import { onKeyStroke } from '@vueuse/core';
import { assets } from '@/assets';
import PixelSprite from './PixelSprite.vue';
import { centerOf, usePrototype } from './usePrototype';

/** Play, the deck and the mode it starts with: in the same corner on every screen. */
const {
  section,
  collection,
  deck,
  deckIndex,
  selectDeck,
  mode,
  isChoosingMode,
  toggleModes,
  matchStatus,
  searchSeconds,
  play,
  cancelSearch,
  fx,
  shake,
  playSound
} = usePrototype();

const { decks, isEditing } = collection;
const isSearching = computed(() => matchStatus.value === 'searching');
const isDeckVisible = computed(
  () => section.value === 'home' || isChoosingMode.value
);
const time = computed(
  () => `0:${String(searchSeconds.value).padStart(2, '0')}`
);

const button = useTemplateRef('button');
const onPlay = () => {
  if (isSearching.value) {
    cancelSearch();
    playSound('cancel-interaction');
    return;
  }
  play();
  // refused, or nothing to start
  if (matchStatus.value === 'idle') return;
  fx.value.burst({
    ...centerOf(button.value!),
    colors: ['#ffffff', '#45e6f5', '#1ba7d0'],
    count: 60,
    power: 1.5
  });
  shake(0.7);
  playSound('sfx_ui_booster_packexplode');
};

const step = (offset: number) => selectDeck(deckIndex.value + offset);
const canStep = () => isDeckVisible.value && !isSearching.value;
onKeyStroke('ArrowLeft', () => canStep() && step(-1));
onKeyStroke('ArrowRight', () => canStep() && step(1));
</script>

<template>
  <!-- the deck editor needs the room, and ends with a button of its own -->
  <section
    v-if="!isEditing"
    class="dock"
    :class="{ 'is-searching': isSearching }"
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
          <div :key="deck.id" class="deck-info">
            <span class="portrait">
              <PixelSprite :id="deck.champion" :size="1.9" />
            </span>
            <span>
              <strong>{{ deck.name }}</strong>
              <span class="faction">
                <img
                  :src="assets[`ui/faction-crest-${deck.faction}`].path"
                  alt=""
                />
                {{ deck.missing ? 'Unfinished' : deck.faction }}
              </span>
            </span>
          </div>
        </Transition>
        <button
          class="step"
          aria-label="Next deck"
          :disabled="isSearching"
          @click="step(1)"
        >
          <span class="i-mdi-chevron-right" />
        </button>
        <ol class="pips" aria-hidden="true">
          <li
            v-for="(item, index) in decks"
            :key="item.id"
            :class="{ 'is-current': index === deckIndex }"
          />
        </ol>
      </div>
    </Transition>

    <button
      class="mode"
      :disabled="isSearching"
      :aria-expanded="isChoosingMode"
      @click="toggleModes()"
    >
      <template v-if="isSearching">Looking for an opponent</template>
      <template v-else-if="isChoosingMode">Back</template>
      <template v-else>
        {{ mode.name }}
        <span class="change">Change</span>
      </template>
    </button>

    <button ref="button" class="play" @click="onPlay">
      <i class="glow" />
      <i class="lip px-cut" />
      <span class="face px-cut">
        <i class="sheen" />
        <Transition name="label" mode="out-in">
          <span v-if="isSearching" key="searching" class="label searching">
            <span class="time">{{ time }}</span>
            <small>Cancel</small>
          </span>
          <span v-else :key="mode.cta" class="label">{{ mode.cta }}</span>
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
.deck-info {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  strong {
    display: block;
    font: 700 1.75rem/1.1 var(--display);
  }
}
.portrait {
  position: relative;
  width: 7.4rem;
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
.pips {
  position: absolute;
  bottom: 0.55rem;
  left: 50%;
  translate: -50%;
  display: flex;
  gap: 0.35rem;
  padding: 0;
  list-style: none;
  li {
    width: 0.35rem;
    height: 0.35rem;
    background: #ffffff40;
    transition:
      width 0.4s var(--spring),
      background 0.2s;
    &.is-current {
      width: 1rem;
      background: var(--accent);
    }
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
  text-shadow: 0 0.12rem 0.4rem #0a0d1c;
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
  --face: linear-gradient(
    #a5fbff,
    #38d3ea 12%,
    #1498c4 52%,
    #0d6f9c 54%,
    #1287b2
  );
  --lip-color: #063c5c;
  --light: var(--cyan);
  position: relative;
  height: 6.9rem;
  color: white;
  text-align: center;
  transition: scale 0.6s var(--spring);
  &:hover {
    scale: 1.045;
  }
  .is-searching & {
    --face: linear-gradient(
      #5b6496,
      #353d6d 12%,
      #242b54 52%,
      #1c2246 54%,
      #272e59
    );
    --lip-color: #0d1129;
    --light: #7c88d6;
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
  background: var(--face);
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
  text-shadow:
    0 0.22rem 0 #06385499,
    0 0 1.2rem #06385499;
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
