<script setup lang="ts">
/** The one word everyone waits for: struck in gold, falling to pieces, or two halves that meet. */
const { text, outcome } = defineProps<{
  text: string;
  outcome: 'victory' | 'defeat' | 'draw';
}>();

const letters = computed(() => [...text.replaceAll(' ', '\u00a0')]);
</script>

<template>
  <h1
    class="outcome-title"
    :class="`is-${outcome}`"
    :aria-label="text"
    :style="{ '--count': letters.length }"
  >
    <template v-if="outcome === 'draw'">
      <span
        v-for="half in ['left', 'right']"
        :key="half"
        class="half"
        :class="`is-${half}`"
        aria-hidden="true"
      >
        <span
          v-for="(letter, index) in letters"
          :key="index"
          class="letter"
          :data-letter="letter"
        />
      </span>
    </template>
    <template v-else>
      <span
        v-for="(letter, index) in letters"
        :key="index"
        class="letter"
        :data-letter="letter"
        :style="{
          '--n': index,
          '--tilt': `${((index * 53) % 11) - 5}deg`,
          '--drop': `${((index * 37) % 9) * 0.08}rem`
        }"
        aria-hidden="true"
      />
    </template>
  </h1>
</template>

<style scoped lang="postcss">
.outcome-title {
  --size: min(var(--title, 18rem), 145rem / var(--count));
  position: relative;
  display: flex;
  justify-content: center;
  margin: 0;
  font-size: var(--size);
  font-weight: 900;
  line-height: 1;
  white-space: nowrap;
}

/* cast in metal: a dark edge below, then the face, lit above and dark under the middle */
.letter {
  position: relative;
  display: inline-block;
  &::before,
  &::after {
    content: attr(data-letter);
  }
  &::before {
    color: var(--edge);
    -webkit-text-stroke: 0.045em var(--ink);
    paint-order: stroke fill;
    text-shadow:
      0 0.02em 0 var(--edge),
      0 0.04em 0 var(--edge),
      0 0.06em 0 var(--edge),
      0 0.09em 0 var(--ink);
  }
  &::after {
    position: absolute;
    inset: 0;
    background: var(--face);
    background-clip: text;
    color: transparent;
  }
}

.is-victory {
  --edge: #8a4a12;
  --face: linear-gradient(
    #fffbe6 22%,
    #ffe08a 22% 40%,
    #ffc94d 40% 56%,
    #e08a22 56% 70%,
    #ffcf5c 70%
  );
  .letter {
    animation: slam 0.42s calc(var(--n) * 45ms) cubic-bezier(0.3, 0, 0.25, 1)
      backwards;
  }
}
@keyframes slam {
  0% {
    transform: translateY(-1.5rem) scale(3.6);
    opacity: 0;
  }
  55% {
    transform: scale(0.88, 0.94);
    opacity: 1;
  }
  75% {
    transform: scale(1.06, 1.08);
  }
}

.is-defeat {
  --edge: #1f1d29;
  --face: linear-gradient(
    #e3e6f2 24%,
    #a9afc6 24% 44%,
    #7d839c 44% 60%,
    #4e5268 60% 74%,
    #6c7189 74%
  );
  .letter {
    transform: translateY(var(--drop)) rotate(var(--tilt));
    /* drawn straight, then tilted: Chrome can lose the face of a tilted letter */
    will-change: transform;
    animation: fall 0.7s calc(var(--n) * 70ms) backwards;
  }
}
/* each one lands on its own, and stays crooked */
@keyframes fall {
  0% {
    transform: translateY(-32rem) rotate(calc(var(--tilt) * -5));
    animation-timing-function: cubic-bezier(0.55, 0, 0.9, 0.6);
  }
  48% {
    transform: translateY(var(--drop)) rotate(0deg);
    animation-timing-function: ease-out;
  }
  70% {
    transform: translateY(calc(var(--drop) - 1.6rem))
      rotate(calc(var(--tilt) * 1.7));
    animation-timing-function: ease-in;
  }
}

.is-draw {
  --edge: #5a3b22;
  --face: linear-gradient(
    #fff4df 24%,
    #e8c493 24% 44%,
    #c4925c 44% 60%,
    #8f6236 60% 74%,
    #c4925c 74%
  );
}
.half {
  display: flex;
  &.is-left {
    clip-path: polygon(-10% -20%, 54% -20%, 46% 130%, -10% 130%);
    animation: meet 0.4s cubic-bezier(0.6, 0, 0.9, 0.6) backwards;
    --from: -60vw;
  }
  &.is-right {
    position: absolute;
    inset: 0;
    justify-content: center;
    clip-path: polygon(54.4% -20%, 110% -20%, 110% 130%, 46.4% 130%);
    animation: meet 0.4s cubic-bezier(0.6, 0, 0.9, 0.6) backwards;
    --from: 60vw;
  }
}
@keyframes meet {
  from {
    transform: translateX(var(--from));
  }
}
</style>
