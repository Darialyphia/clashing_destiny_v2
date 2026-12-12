<script setup lang="ts">
import { useIntervalFn, useMediaQuery } from '@vueuse/core';
import type { RouteLocationRaw } from 'vue-router';
import { assets } from '@/assets';
import { useSoundEffect } from '@/shared/composables/useSoundEffect';
import type { OverworldNpc } from '../useOverworldNpcs';

const { npc } = defineProps<{ npc: OverworldNpc }>();
const emit = defineEmits<{
  travel: [to: RouteLocationRaw];
  close: [];
}>();

const LETTERS_PER_TICK = 2;
const TICK_MS = 30;

const options = computed<Array<{ label: string; to?: RouteLocationRaw }>>(
  () => [...npc.choices, { label: 'Not now' }]
);

const root = useTemplateRef('root');
// screen readers follow the conversation, and the action key is not caught by the label that was clicked
onMounted(() => root.value?.focus());

const hoverSound = useSoundEffect('card-hover', { volume: 0.4 });

const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
const revealedLetters = ref(0);
const isTextComplete = computed(
  () => prefersReducedMotion.value || revealedLetters.value >= npc.text.length
);
const { pause } = useIntervalFn(() => {
  if (isTextComplete.value) return pause();
  revealedLetters.value += LETTERS_PER_TICK;
}, TICK_MS);
const splitAt = computed(() =>
  isTextComplete.value ? npc.text.length : revealedLetters.value
);

const selectedIndex = ref(0);
const select = (index: number) => {
  if (index === selectedIndex.value) return;
  selectedIndex.value = index;
  hoverSound.value?.play();
};

const choose = (index: number) => {
  const { to } = options.value[index];
  if (to) emit('travel', to);
  else emit('close');
};

defineExpose({
  moveSelection(offset: number) {
    const { length } = options.value;
    select((selectedIndex.value + offset + length) % length);
  },
  /** Shows the whole text first, then picks the selected answer. */
  confirm() {
    if (!isTextComplete.value) {
      revealedLetters.value = npc.text.length;
      return;
    }
    choose(selectedIndex.value);
  }
});
</script>

<template>
  <section
    ref="root"
    class="dialogue surface"
    tabindex="-1"
    :aria-label="`Conversation with ${npc.name}`"
  >
    <div
      class="portrait"
      :style="{ '--portrait': assets[`overworld/npc-${npc.id}`].css }"
    />

    <div class="content">
      <h2>{{ npc.name }}</h2>
      <p>
        <span class="sr-only">{{ npc.text }}</span>
        <!-- the hidden end of the text already takes its place, so that words don't jump to the next line -->
        <span aria-hidden="true">
          {{ npc.text.slice(0, splitAt) }}
          <span class="unrevealed">{{ npc.text.slice(splitAt) }}</span>
        </span>
      </p>
    </div>

    <ul class="options">
      <li v-for="(option, index) in options" :key="option.label">
        <button
          :class="{ 'is-selected': index === selectedIndex }"
          :aria-current="index === selectedIndex"
          @mouseenter="select(index)"
          @click="choose(index)"
        >
          {{ option.label }}
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped lang="postcss">
.dialogue {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: var(--size-6);
  width: min(var(--size-lg), calc(100vw - 2 * var(--size-4)));
  outline: none;
  transition:
    opacity 0.2s var(--ease-2),
    translate 0.2s var(--ease-2);
  @starting-style {
    opacity: 0;
    translate: 0 var(--size-4);
  }

  @screen lt-lg {
    gap: var(--size-4);
  }
}

/* the head of the character, cut out of the first frame of its sprite sheet */
.portrait {
  --frame-width: 36px;
  --frame-height: 44px;
  --frame-count: 4;
  --portrait-scale: 4;
  --portrait-size: 24px;
  width: calc(var(--portrait-size) * var(--portrait-scale));
  aspect-ratio: 1;
  background-color: rgb(9 13 24);
  background-image: var(--portrait);
  background-size: calc(
      var(--frame-width) * var(--frame-count) * var(--portrait-scale)
    )
    calc(var(--frame-height) * var(--portrait-scale));
  background-position: calc(-6px * var(--portrait-scale))
    calc(-10px * var(--portrait-scale));
  border: solid 2px rgb(175 125 72);

  @screen lt-lg {
    --portrait-scale: 3;
  }
}

.content {
  align-self: start;
}

h2 {
  font-size: var(--font-size-3);
  font-weight: var(--font-weight-7);
  color: var(--primary);
}

p {
  margin-block-start: var(--size-2);
  font-size: var(--font-size-3);
  text-wrap: pretty;

  @screen lt-lg {
    font-size: var(--font-size-1);
  }
}

.unrevealed {
  visibility: hidden;
}

.options {
  display: grid;
  gap: var(--size-1);
  min-width: max-content;
  font-size: var(--font-size-2);

  button {
    width: 100%;
    padding: var(--size-2) var(--size-3) var(--size-2) var(--size-6);
    text-align: left;
    position: relative;
    color: var(--text-2);
  }

  .is-selected {
    color: var(--primary);
    &::before {
      content: '▶';
      position: absolute;
      left: var(--size-1);
      font-size: 0.75em;
      line-height: 2;
    }
  }
}
</style>
