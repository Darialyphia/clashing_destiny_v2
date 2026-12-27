<script setup lang="ts">
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import {
  FACTIONS,
  type FactionId
} from '@game/engine/src/card/factions/factions';
import { assets } from '@/assets';

/** The name of a legendary, slammed under the minion that carries it. */
const { blueprint, isFoil, isNamed } = defineProps<{
  blueprint: CardBlueprint;
  isFoil: boolean;
  isNamed: boolean;
}>();

const KINDS: Record<string, string> = {
  [CARD_KINDS.MINION]: 'minion',
  [CARD_KINDS.SPELL]: 'spell',
  [CARD_KINDS.ARTIFACT]: 'artifact',
  [CARD_KINDS.SECRET]: 'secret',
  [CARD_KINDS.LOCATION]: 'location'
};
const faction = computed(() => {
  const id = (blueprint as { factionId?: FactionId | null }).factionId;
  return id ? FACTIONS[id] : null;
});
const words = computed(() => {
  let index = 0;
  return blueprint.name
    .split(' ')
    .map(word => [...word].map(letter => ({ letter, index: index++ })));
});
</script>

<template>
  <div class="legend-title">
    <i class="bar" />
    <i class="bar is-bottom" />
    <div
      v-if="isNamed"
      class="title"
      :style="{ '--fit': Math.min(1, 15 / blueprint.name.length) }"
    >
      <strong :aria-label="blueprint.name">
        <span v-for="(word, i) in words" :key="i" class="word">
          <span
            v-for="{ letter, index } in word"
            :key="index"
            class="letter"
            :style="{ '--l': index }"
          >
            {{ letter }}
          </span>
        </span>
      </strong>
      <p>
        <img
          v-if="faction"
          :src="assets[`ui/card/v3/affinity-${faction.id.toLowerCase()}`]?.path"
          alt=""
        />
        {{ isFoil ? 'Foil legendary' : 'Legendary' }}
        {{ faction?.name }} {{ KINDS[blueprint.kind] }}
      </p>
    </div>
  </div>
</template>

<style scoped lang="postcss">
.legend-title {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}
.bar {
  position: absolute;
  inset: 0 0 auto;
  height: 5.5rem;
  background: black;
  .is-compact & {
    height: 2.6rem;
  }
  .legend-enter-active &,
  .legend-leave-active & {
    transition: translate 0.6s cubic-bezier(0.3, 1, 0.4, 1);
  }
  .legend-enter-from &,
  .legend-leave-to & {
    translate: 0 -100%;
  }
  &.is-bottom {
    inset: auto 0 0;
  }
  .legend-enter-from &.is-bottom,
  .legend-leave-to &.is-bottom {
    translate: 0 100%;
  }
}

.title {
  position: absolute;
  inset: auto 0 6.2rem;
  .is-compact & {
    bottom: 3rem;
  }
  text-align: center;
  .legend-leave-active & {
    transition: opacity 0.2s;
  }
  .legend-leave-to & {
    opacity: 0;
  }
  strong {
    display: block;
    font: 900 calc(11.5rem * var(--fit)) / 0.95 var(--display);
    letter-spacing: -0.01em;
    white-space: nowrap;
    /* the metal of the letters, and the dark it is set in */
    filter: drop-shadow(0 0.35rem 0 #4a1c06) drop-shadow(0 0 0.15rem #1c0903)
      drop-shadow(0 0 2.6rem #ff8a1fb3);
  }
  p {
    display: inline-flex;
    align-items: center;
    gap: 0.6rem;
    margin-top: 0.4rem;
    padding: 0.35rem 1.6rem 0.4rem;
    font-size: 1.6rem;
    font-weight: 700;
    color: var(--gold);
    background: linear-gradient(
      90deg,
      rgb(from var(--ink) r g b / 0),
      rgb(from var(--ink) r g b / 0.85) 20% 80%,
      rgb(from var(--ink) r g b / 0)
    );
    animation: rise 0.6s var(--spring) backwards 0.45s;
  }
  img {
    height: 2.2rem;
    width: auto;
    image-rendering: pixelated;
  }
}
.word {
  display: inline-block;
  & + & {
    margin-left: 0.22em;
  }
}
.letter {
  display: inline-block;
  color: transparent;
  background: linear-gradient(
    #fffdf2 12%,
    #ffe9a8 34%,
    #ffb93d 52%,
    #c9641a 54%,
    #ffc95c 78%,
    #fff0b8
  );
  background-clip: text;
  animation: slam 0.42s cubic-bezier(0.2, 1.5, 0.4, 1) backwards;
  animation-delay: calc(var(--l) * 22ms);
}
@keyframes rise {
  from {
    opacity: 0;
    translate: 0 2rem;
  }
}
@keyframes slam {
  from {
    opacity: 0;
    transform: translateY(-3rem) scale(4.2);
  }
  45% {
    opacity: 1;
  }
}
</style>
