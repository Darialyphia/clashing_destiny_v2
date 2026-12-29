<script setup lang="ts">
import {
  useDocumentVisibility,
  useElementHover,
  useFocusWithin,
  useIntervalFn
} from '@vueuse/core';
import { useStage } from '@/client-v2/composables/useStage';

/** Shows its slides one after the other, until the player looks at one. */
const { slides } = defineProps<{ slides: { id: string; label: string }[] }>();
defineSlots<{ default(props: { slideId: string }): unknown }>();

const { isMotionReduced } = useStage();

const chosenId = ref<string>();
const index = computed(() =>
  Math.max(
    0,
    slides.findIndex(({ id }) => id === chosenId.value)
  )
);

const root = useTemplateRef('root');
const isHovered = useElementHover(root);
const { focused: isFocused } = useFocusWithin(root);
const visibility = useDocumentVisibility();
const SLIDE_MS = 8000;
const { pause, resume } = useIntervalFn(() => {
  chosenId.value = slides[(index.value + 1) % slides.length].id;
}, SLIDE_MS);
watchEffect(() => {
  const isStill =
    slides.length < 2 ||
    isMotionReduced.value ||
    isHovered.value ||
    isFocused.value ||
    visibility.value === 'hidden';
  if (isStill) pause();
  else resume();
});
</script>

<template>
  <div ref="root" class="news-carousel">
    <Transition name="slide">
      <div :key="slides[index].id" class="slide">
        <slot :slide-id="slides[index].id" />
      </div>
    </Transition>
    <div v-if="slides.length > 1" class="dots" role="group" aria-label="News">
      <button
        v-for="slide in slides"
        :key="slide.id"
        :aria-label="slide.label"
        :title="slide.label"
        :aria-pressed="slides[index].id === slide.id"
        @click="chosenId = slide.id"
      />
    </div>
  </div>
</template>

<style scoped lang="postcss">
.slide {
  position: absolute;
  inset: 0;
}
.dots {
  position: absolute;
  z-index: 2;
  right: 1rem;
  bottom: 0.7rem;
  display: flex;
  button {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    &::before {
      content: '';
      width: 0.75rem;
      height: 0.75rem;
      background: var(--line);
      transition:
        scale 0.4s var(--spring),
        background-color 0.2s;
    }
    &:hover::before {
      background: var(--bone);
    }
    &[aria-pressed='true']::before {
      scale: 1.3;
      background: var(--gold);
    }
  }
}
/* fingers need more */
.is-compact .dots button {
  width: 3.4rem;
  height: 3.4rem;
}
.slide-enter-active {
  transition:
    opacity 0.25s,
    translate 0.6s var(--spring);
}
.slide-leave-active {
  transition:
    opacity 0.18s,
    translate 0.2s ease-in;
}
.slide-enter-from {
  opacity: 0;
  translate: 4rem 0;
}
.slide-leave-to {
  opacity: 0;
  translate: -3rem 0;
}
</style>
