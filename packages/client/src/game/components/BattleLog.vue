<script setup lang="ts">
import { Icon } from '@iconify/vue';
import FancyButton from '@/ui/components/FancyButton.vue';
import BattleLogEntryView from './BattleLogEntry.vue';
import BattleLogRecentAction from './BattleLogRecentAction.vue';
import {
  useBattleLog,
  type BattleLogEntry,
  type LoggedInputType
} from '../composables/useBattleLog';
import {
  useGameUi,
  useMyPlayer,
  useOpponentPlayer
} from '../composables/useGameClient';
import { useKeyboardControl } from '@/shared/composables/useKeyboardControl';
import { useSettingsStore } from '@/shared/composables/useSettings';
import { useElementSize } from '@vueuse/core';

const MAX_RECENT_ACTIONS = 5;
// a tile with its padding, and the gap under it
const RECENT_ACTION_HEIGHT = 88;
const RECENT_ACTIONS_GAP = 8;
const RECENT_ACTION_TYPES = new Set<LoggedInputType>([
  'declareAttack',
  'move',
  'score',
  'declarePlayCard'
]);
const BOTTOM_THRESHOLD = 32;

const { hasClocks = false } = defineProps<{ hasClocks?: boolean }>();

const { entries, onEntriesAdded, onRebuild } = useBattleLog();
const ui = useGameUi();
const myPlayer = useMyPlayer();
const opponent = useOpponentPlayer();
const settings = useSettingsStore();

const isOpened = ref(false);
const listEl = ref<HTMLElement>();

// Filters
type PlayerFilter = 'all' | 'me' | 'opponent';
const playerFilter = ref<PlayerFilter>('all');
const showDraws = ref(true);
// const playerFilterOptions: Array<{ value: PlayerFilter; label: string }> = [
//   { value: 'all', label: 'All' },
//   { value: 'me', label: 'You' },
//   { value: 'opponent', label: 'Opponent' }
// ];

// Grouping by turn
type LogItem = {
  entry: BattleLogEntry;
  /**
   * a consequence of the input above it
   */
  nested: boolean;
  /**
   * the player whose color the entry takes: the actor of the block it belongs to
   */
  ownerId?: string;
};
type TurnGroup = { turn: number; items: LogItem[] };

const isVisible = (item: LogItem) => {
  if (item.entry.kind === 'marker') return true;
  if (!showDraws.value && item.entry.category === 'draw') return false;
  if (playerFilter.value === 'all' || !item.ownerId) return true;
  const isMine = item.ownerId === myPlayer.value?.id;
  return playerFilter.value === 'me' ? isMine : !isMine;
};

const groups = computed(() => {
  const result: TurnGroup[] = [];
  let group: TurnGroup | undefined;
  let previous: LogItem | undefined;
  let actorId: string | undefined;

  for (const entry of entries.value) {
    if (group?.turn !== entry.turn) {
      group = { turn: entry.turn, items: [] };
      result.push(group);
      previous = undefined;
      actorId = undefined;
    }

    const nested =
      entry.kind === 'consequence' &&
      !!previous &&
      (previous.entry.kind === 'input' || previous.nested);
    if (entry.kind === 'input') actorId = entry.playerId;
    else if (!nested) actorId = undefined;

    const item: LogItem = {
      entry,
      nested,
      ownerId: nested ? actorId : entry.playerId
    };
    previous = item;
    if (isVisible(item)) group.items.push(item);
  }

  return result;
});

const collapsedTurns = ref(new Set<number>());
const toggleTurn = (turn: number) => {
  if (collapsedTurns.value.has(turn)) collapsedTurns.value.delete(turn);
  else collapsedTurns.value.add(turn);
};

const ownerClass = (ownerId?: string) => {
  if (!ownerId) return undefined;
  return ownerId === myPlayer.value?.id ? 'is-ally' : 'is-enemy';
};

// Scrolling: stick to the bottom only when the user is already there
const isAtBottom = ref(true);
const newCount = ref(0);

const onScroll = () => {
  const el = listEl.value;
  if (!el) return;
  isAtBottom.value =
    el.scrollHeight - el.scrollTop - el.clientHeight < BOTTOM_THRESHOLD;
  if (isAtBottom.value) newCount.value = 0;
};

const scrollToBottom = (behavior: ScrollBehavior = 'instant') => {
  nextTick(() => {
    listEl.value?.scrollTo({ top: listEl.value.scrollHeight, behavior });
    isAtBottom.value = true;
    newCount.value = 0;
  });
};

// also runs when the last entry is merged with a new event, and grows
watch(
  () => entries.value.at(-1),
  () => {
    if (isOpened.value && isAtBottom.value) scrollToBottom();
  }
);
watch([playerFilter, showDraws], () => scrollToBottom());

// The last actions on the board, always shown above the button, most recent first.
// Short screens only have room for some of them between the decks
const recentActionsZone = useTemplateRef('recentActionsZone');
const { height: recentActionsHeight } = useElementSize(recentActionsZone);
const recentActionsSize = computed(() =>
  Math.min(
    MAX_RECENT_ACTIONS,
    Math.floor(
      (recentActionsHeight.value + RECENT_ACTIONS_GAP) /
        (RECENT_ACTION_HEIGHT + RECENT_ACTIONS_GAP)
    )
  )
);
const recentActions = computed(() => {
  const result: BattleLogEntry[] = [];
  if (recentActionsSize.value === 0) return result;
  for (let i = entries.value.length - 1; i >= 0; i--) {
    const entry = entries.value[i];
    if (
      entry.subjectCard &&
      entry.inputType &&
      RECENT_ACTION_TYPES.has(entry.inputType)
    ) {
      result.push(entry);
      if (result.length === recentActionsSize.value) break;
    }
  }
  return result;
});

// Unread count while the log is closed
const unreadCount = ref(0);

const stopListeningToAdded = onEntriesAdded(added => {
  const news = added.filter(entry => entry.kind !== 'marker');
  if (!news.length) return;

  if (!isOpened.value) {
    unreadCount.value += news.length;
  } else if (!isAtBottom.value) {
    newCount.value += news.length;
  }
});
const stopListeningToRebuild = onRebuild(() => {
  unreadCount.value = 0;
  collapsedTurns.value.clear();
  if (isOpened.value) scrollToBottom();
});
onUnmounted(() => {
  stopListeningToAdded();
  stopListeningToRebuild();
});

watch(isOpened, opened => {
  if (!opened) return;
  unreadCount.value = 0;
  scrollToBottom();
});

const toggle = () => {
  isOpened.value = !isOpened.value;
};

useKeyboardControl(
  'keydown',
  () => settings.settings.bindings.toggleBattleLog.control,
  () => {
    if (ui.value.displayedElements.battleLog) toggle();
  }
);
</script>

<template>
  <div
    v-if="ui.displayedElements.battleLog"
    class="battle-log-dock log-theme"
    :class="{ 'has-clocks': hasClocks }"
  >
    <div ref="recentActionsZone" class="recent-actions-zone">
      <TransitionGroup
        tag="ul"
        name="recent"
        class="recent-actions"
        aria-label="Last actions"
        aria-live="polite"
      >
        <li v-for="entry in recentActions" :key="entry.id">
          <BattleLogRecentAction :entry="entry" @click="isOpened = true" />
        </li>
      </TransitionGroup>
    </div>

    <div class="toggle">
      <FancyButton
        text="Log"
        :aria-label="isOpened ? 'Hide the battle log' : 'Show the battle log'"
        :aria-expanded="isOpened"
        aria-keyshortcuts="L"
        @click="toggle"
      />
      <!-- <Transition name="pop">
        <span
          v-if="unreadCount > 0 && !isOpened"
          class="unread-badge"
          :aria-label="`${unreadCount} new log entries`"
        >
          {{ unreadCount > 99 ? '99+' : unreadCount }}
        </span>
      </Transition> -->
    </div>
  </div>

  <Transition name="panel">
    <aside
      v-if="isOpened && ui.displayedElements.battleLog"
      class="battle-log-panel log-theme surface"
      aria-label="Battle Log"
    >
      <header>
        <h2>Battle Log</h2>
        <div class="legend">
          <span class="is-ally">You</span>
          <span class="is-enemy">{{ opponent?.name ?? 'Opponent' }}</span>
        </div>
        <button
          class="close-button"
          aria-label="Close the battle log"
          @click="isOpened = false"
        >
          <Icon icon="mdi:close" />
        </button>
      </header>

      <div class="list-wrapper">
        <div
          ref="listEl"
          class="list fancy-scrollbar"
          role="log"
          tabindex="0"
          @scroll.passive="onScroll"
        >
          <section v-for="group in groups" :key="group.turn" class="turn">
            <button
              class="turn-header"
              :aria-expanded="!collapsedTurns.has(group.turn)"
              @click="toggleTurn(group.turn)"
            >
              <Icon
                icon="mdi:chevron-down"
                class="chevron"
                :class="{ 'is-collapsed': collapsedTurns.has(group.turn) }"
              />
              <span>
                {{ group.turn === 0 ? 'Game Start' : `Turn ${group.turn}` }}
              </span>
            </button>

            <TransitionGroup
              v-if="!collapsedTurns.has(group.turn)"
              tag="ul"
              name="entry"
              class="turn-entries"
            >
              <li
                v-for="item in group.items"
                :key="item.entry.id"
                :class="[
                  `entry-${item.entry.kind}`,
                  ownerClass(item.ownerId),
                  { 'is-nested': item.nested }
                ]"
              >
                <BattleLogEntryView :entry="item.entry" />
              </li>
            </TransitionGroup>
          </section>
        </div>

        <Transition name="pop">
          <button
            v-if="newCount > 0"
            class="new-pill"
            @click="scrollToBottom('smooth')"
          >
            <Icon icon="mdi:arrow-down" />
            {{ newCount }} new
          </button>
        </Transition>
      </div>
    </aside>
  </Transition>
</template>

<style scoped lang="postcss">
.log-theme {
  --log-text: #d1b07d;
  --log-text-strong: #f0d6a8;
  --log-muted: hsl(from #d1b07d h s l / 0.6);
  --log-accent: #efef9f;
  --log-border: hsl(from #73473a h s l / 0.7);
  --log-surface: hsl(20 30% 8% / 0.85);
  --log-ally: var(--blue-4);
  --log-enemy: var(--red-5);
  --log-damage: var(--orange-5);
  --log-heal: var(--green-5);
  --log-gold: var(--yellow-4);

  color: var(--log-text);
  font-size: var(--font-size-1);
  line-height: 1.4;
}

.is-ally {
  --log-stripe: var(--log-ally);
}
.is-enemy {
  --log-stripe: var(--log-enemy);
}

/* Dock: last actions + button, on the right edge. It goes from under the opponent's deck
   to above the camera switch, beside my deck */
.battle-log-dock {
  position: fixed;
  right: var(--size-2);
  top: 224px;
  bottom: 160px;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: var(--size-2);
  /* only its content takes the mouse, the board is under it on narrow screens */
  pointer-events: none;

  /* the board gets close enough to the edge for its clocks to be in the way: go under them */
  &.has-clocks {
    @media (max-width: 1530px) {
      top: calc(52dvh - 76px);
    }
  }

  > .toggle,
  .recent-actions {
    pointer-events: auto;
  }
}

.recent-actions-zone {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}

.recent-actions {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--size-2);
}

.recent-enter-active,
.recent-leave-active,
.recent-move {
  transition: all 0.3s var(--ease-out-2);
}
/* the oldest one leaves from the bottom: let the others slide over it */
.recent-leave-active {
  position: absolute;
  bottom: 0;
}
.recent-enter-from {
  opacity: 0;
  translate: 0 -24px;
}
.recent-leave-to {
  opacity: 0;
  scale: 0.8;
}

.toggle {
  position: relative;
}

.unread-badge {
  position: absolute;
  top: -8px;
  right: -8px;
  min-width: 1.5rem;
  height: 1.5rem;
  padding-inline: var(--size-1);
  display: grid;
  place-items: center;
  border-radius: var(--radius-round);
  background: var(--red-7);
  color: white;
  font-size: var(--font-size-0);
  font-weight: var(--font-weight-7);
  box-shadow: 0 0 0 2px black;
  pointer-events: none;
}

/* Panel: non modal, the board stays visible and playable */
.battle-log-panel {
  position: fixed;
  /* above the board, below modals */
  z-index: 1;
  top: var(--size-3);
  /* beside the last actions, above the camera switch and the settings button */
  bottom: 160px;
  right: calc(var(--size-2) + 80px + var(--size-3));
  width: 28rem;
  padding: var(--size-5) var(--size-5) var(--size-4);
  display: flex;
  flex-direction: column;
  gap: var(--size-2);
}

header {
  display: flex;
  align-items: center;
  gap: var(--size-3);

  h2 {
    font-size: var(--font-size-3);
    color: var(--log-text-strong);
    margin-inline-end: auto;
  }
}

.legend {
  display: flex;
  gap: var(--size-2);
  font-size: var(--font-size-0);
  span {
    display: flex;
    align-items: center;
    gap: var(--size-1);
    &::before {
      content: '';
      width: 0.6rem;
      aspect-ratio: 1;
      border-radius: var(--radius-round);
      background: var(--log-stripe);
    }
  }
}

.close-button {
  display: grid;
  place-items: center;
  font-size: var(--font-size-4);
  color: var(--log-text);
  &:hover {
    color: var(--log-text-strong);
  }
}

.filters {
  display: flex;
  gap: var(--size-2);
  font-size: var(--font-size-0);

  button {
    padding: 2px var(--size-2);
    color: var(--log-muted);
    border: solid 1px var(--log-border);
    transition: all 0.15s;
    &:hover {
      color: var(--log-text);
    }
    &[aria-checked='true'],
    &[aria-pressed='true'] {
      color: var(--log-text-strong);
      background: hsl(from #73473a h s l / 0.6);
    }
  }
}

.segmented {
  display: flex;
  button {
    border-radius: 0;
    &:first-child {
      border-radius: var(--radius-2) 0 0 var(--radius-2);
    }
    &:last-child {
      border-radius: 0 var(--radius-2) var(--radius-2) 0;
    }
    & + button {
      border-inline-start: none;
    }
  }
}

.chip {
  display: flex;
  align-items: center;
  gap: var(--size-1);
  border-radius: var(--radius-2);
  margin-inline-start: auto;
}

.list-wrapper {
  position: relative;
  flex: 1;
  min-height: 0;
}

.list {
  height: 100%;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-inline-end: var(--size-1);
  &:focus-visible {
    outline: solid 1px var(--log-border);
  }
}

.turn-header {
  position: sticky;
  top: 0;
  z-index: 1;
  width: 100%;
  display: flex;
  align-items: center;
  gap: var(--size-1);
  padding: var(--size-1) var(--size-2);
  font-size: var(--font-size-2);
  font-weight: var(--font-weight-7);
  color: var(--log-text-strong);
  background: linear-gradient(to right, #4a1f28, #2a1a16 70%, #2a1a16);
  border-bottom: solid 1px var(--log-border);

  .chevron {
    transition: rotate 0.2s;
    &.is-collapsed {
      rotate: -90deg;
    }
  }
}

.hidden-count {
  margin-inline-start: auto;
  font-size: var(--font-size-0);
  font-weight: var(--font-weight-4);
  color: var(--log-muted);
}

.turn-entries {
  padding-block: var(--size-1) var(--size-3);
}

li {
  position: relative;
  overflow: hidden;
  padding: var(--size-1) var(--size-2);
  border-inline-start: solid 3px transparent;
}

.entry-marker {
  margin-block: var(--size-2) var(--size-1);
  text-align: center;
  font-size: var(--font-size-0);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--log-muted);
  :deep(.gutter) {
    display: none;
  }
  :deep(.battle-log-entry) {
    justify-content: center;
    gap: var(--size-2);
    &::before,
    &::after {
      content: '';
      flex: 1;
      align-self: center;
      height: 1px;
      background: linear-gradient(to right, transparent, var(--log-border));
    }
    &::after {
      background: linear-gradient(to left, transparent, var(--log-border));
    }
  }
}

.entry-input {
  margin-block-start: var(--size-2);
  border-inline-start-color: var(--log-stripe, var(--log-border));
  background: linear-gradient(
    to right,
    hsl(from var(--log-stripe, #73473a) h s l / 0.15),
    transparent
  );
  color: var(--log-text-strong);
  font-size: var(--font-size-2);
  --log-icon-color: var(--log-stripe);
}

.entry-consequence {
  font-size: var(--font-size-1);
  &.is-nested {
    border-inline-start-color: hsl(from var(--log-stripe, #73473a) h s l / 0.4);
    padding-inline-start: var(--size-5);
  }
}

.new-pill {
  position: absolute;
  bottom: var(--size-2);
  left: 50%;
  translate: -50% 0;
  display: flex;
  align-items: center;
  gap: var(--size-1);
  padding: var(--size-1) var(--size-3);
  border-radius: var(--radius-round);
  background: var(--log-text-strong);
  color: #2a1a16;
  font-size: var(--font-size-0);
  font-weight: var(--font-weight-7);
  box-shadow: 0 2px 8px black;
}

/* Transitions */
.entry-enter-active {
  transition: all 0.35s var(--ease-out-2);
}
.entry-enter-from {
  opacity: 0;
  translate: -12px 0;
}

.panel-enter-active,
.panel-leave-active {
  transition: all 0.25s var(--ease-out-2);
}
.panel-enter-from,
.panel-leave-to {
  opacity: 0;
  translate: 24px 0;
}

.pop-enter-active,
.pop-leave-active {
  transition: all 0.2s var(--ease-out-2);
}
.pop-enter-from,
.pop-leave-to {
  opacity: 0;
  scale: 0.6;
}

@media (prefers-reduced-motion: reduce) {
  .entry-enter-active,
  .recent-enter-active,
  .recent-leave-active,
  .recent-move,
  .panel-enter-active,
  .panel-leave-active,
  .pop-enter-active,
  .pop-leave-active {
    transition: none;
  }
}
</style>
