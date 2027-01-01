<script setup lang="ts">
import {
  onClickOutside,
  useEventListener,
  useLocalStorage
} from '@vueuse/core';
import { Icon } from '@iconify/vue';
import { useBattleStage } from '@/game/battle/useBattleStage';
import { useMyPlayer } from '@/game/composables/useGameClient';
import { useTutorial } from '@/pages/client/tutorial/useTutorial';

const { isSingle } = defineProps<{ isSingle: boolean }>();

/** The rules explained so far, to read them again: a player who skipped one isn't stuck. */
const { rules, currentStepTextBox, isCurrentStepFailed, isGameOver } =
  useTutorial();

const { isPhone } = useBattleStage();
/** There is room for them: they stay there, unless the player has put them away. */
const isPinned = computed(() => !isPhone.value);
const player = useMyPlayer();
/** The sixth card, from the Reserve, comes under the list or next to it. */
const isLargeHand = computed(() => player.value.handSize > 5);
const isPinnedOpen = useLocalStorage('tutorial-rules-open', true);
/** On a phone they cover the board, and are only there when asked for. */
const isPopupOpen = ref(false);
const isOpen = computed({
  get: () => (isPinned.value ? isPinnedOpen.value : isPopupOpen.value),
  set: value => {
    if (isPinned.value) isPinnedOpen.value = value;
    else isPopupOpen.value = value;
  }
});
/** the one that is being explained is already on the screen */
const known = computed(() =>
  rules.value.filter(({ title }) => title !== currentStepTextBox.value?.rule)
);
const isShown = computed(
  () => !!known.value.length && !isCurrentStepFailed.value && !isGameOver.value
);
const root = useTemplateRef<HTMLElement>('root');
const close = () => (isPopupOpen.value = false);
onClickOutside(root, close);
useEventListener(
  window,
  'keydown',
  event => {
    if (event.key !== 'Escape' || !isPopupOpen.value) return;
    // it isn't meant for the menu
    event.stopPropagation();
    close();
  },
  { capture: true }
);
watch(isShown, now => {
  if (!now) close();
});
/** the last one that was explained is in sight */
const list = useTemplateRef<HTMLElement>('list');
watch(
  [() => known.value.length, isOpen, isShown, isLargeHand],
  () => list.value?.scrollTo({ top: list.value.scrollHeight }),
  { flush: 'post', immediate: true }
);
onMounted(() => list.value?.scrollTo({ top: list.value.scrollHeight }));
</script>

<template>
  <div
    v-if="isShown"
    ref="root"
    class="rules"
    :class="{
      'is-pinned': isPinned,
      'is-low': isPinned && !isSingle,
      'is-large-hand': isLargeHand
    }"
  >
    <button
      class="toggle plaque px-cut"
      :aria-expanded="isOpen"
      @click="isOpen = !isOpen"
    >
      <Icon icon="mdi:book-open-variant" />
      <span>Rules</span>
    </button>
    <Transition name="list">
      <div v-if="isOpen" class="list plaque px-cut">
        <!-- scrolls inside: the background of the plaque would go with it -->
        <dl ref="list" class="fancy-scrollbar">
          <template v-for="rule in known" :key="rule.title">
            <dt>{{ rule.title }}</dt>
            <!-- eslint-disable-next-line vue/no-v-html -->
            <dd v-html="rule.text" />
          </template>
        </dl>
      </div>
    </Transition>
  </div>
</template>

<style scoped lang="postcss">
/* under the menu, clear of the objective */
.rules {
  position: absolute;
  /* over what the characters say: it is only there when asked for */
  z-index: 40;
  top: max(var(--u) * 92, var(--window-bar-height) * 1.2 + var(--u) * 68);
  right: calc(var(--safe-right) + var(--u) * 24);
  font-size: calc(var(--u) * 18);
  .is-phone & {
    top: max(var(--u) * 46, var(--window-bar-height) * 1.2 + var(--u) * 41);
    right: calc(var(--safe-right) + var(--u) * 5);
    font-size: calc(var(--u) * 11);
  }
}
.toggle {
  display: flex;
  align-items: center;
  gap: 0.4em;
  height: calc(var(--u) * 56);
  padding-inline: 0.9em;
  font: 700 1.05em / 1 var(--display);
  color: var(--gold);
  &:hover {
    filter: brightness(1.2);
  }
  .is-phone & {
    height: calc(var(--u) * 28);
  }
}
.rules .list {
  --room: 760;
  position: absolute;
  top: calc(100% + var(--u) * 8);
  right: 0;
  width: calc(var(--u) * 460);
  padding: 1em 0.4em 1em 1.2em;
  .is-phone & {
    --room: 280;
    width: calc(var(--u) * 260);
    padding: 0.7em 0.3em 0.7em 0.9em;
  }
}
dl {
  max-height: calc(var(--u) * var(--room));
  margin: 0;
  padding-right: 0.6em;
  overflow-y: auto;
  font-size: inherit;
  line-height: 1.32;
  color: var(--bone);
}
/* in the free space between the turn button and the side of the screen */
.rules.is-pinned {
  /* in the dark with the rest when something is highlighted */
  z-index: 21;
  .list {
    --room: 850;
    width: calc(var(--u) * 326);
    padding: 0.9em 0.3em 0.9em 1em;
  }
  &.is-large-hand .list {
    --room: 640;
  }
}
/* two battlefields leave the corner next to the hand: the list opens over its button */
.rules.is-pinned.is-low {
  top: auto;
  bottom: calc(var(--u) * 24);
  .list {
    --room: 280;
    top: auto;
    bottom: calc(100% + var(--u) * 8);
    width: calc(var(--u) * 360);
  }
  &.is-large-hand .list {
    width: calc(var(--u) * 270);
  }
}
dt {
  font: 700 1.15em / 1.2 var(--display);
  color: #cfe6ff;
}
dd {
  margin: 0.2em 0 0.9em;
  font-size: inherit;
  text-wrap: pretty;
  &:last-child {
    margin-bottom: 0;
  }
}
dd :deep(b) {
  color: #ffd76e;
}

.list-enter-active,
.list-leave-active {
  transition:
    opacity 0.15s ease,
    translate 0.2s var(--ease-out-3);
}
.list-enter-from,
.list-leave-to {
  opacity: 0;
  translate: 0 -0.5em;
}
</style>
