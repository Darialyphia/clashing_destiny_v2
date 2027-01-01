<script setup lang="ts">
import { Icon } from '@iconify/vue';
import CardName from './CardName.vue';
import CardThumb from './CardThumb.vue';
import ClockBadge from './ClockBadge.vue';
import { useBattleLog, type LogEntry } from './useBattleLog';
import { useBattleStage } from './useBattleStage';
import { usePanels } from './usePanels';

/** Everything that happened, turn after turn. What came out of an action is under it. */
const { isPhone } = useBattleStage();
const { entries } = useBattleLog();
const { isLogOpen, close } = usePanels();

const turns = computed(() => {
  const groups: { turn: number; entries: LogEntry[] }[] = [];
  for (const entry of entries.value) {
    const last = groups.at(-1);
    if (last?.turn === entry.turn) last.entries.push(entry);
    else groups.push({ turn: entry.turn, entries: [entry] });
  }
  return groups;
});

// it follows what happens, unless the player is reading something above
const list = useTemplateRef('list');
let isAtEnd = true;
const onScroll = () => {
  const { scrollHeight, scrollTop, clientHeight } = list.value!;
  isAtEnd = scrollHeight - scrollTop - clientHeight < 30;
};
const goToEnd = async () => {
  await nextTick();
  list.value?.scrollTo({ top: list.value.scrollHeight });
  isAtEnd = true;
};
watch(isLogOpen, isOpen => isOpen && goToEnd());
watch(entries, () => isAtEnd && goToEnd());
</script>

<template>
  <Transition name="log">
    <div v-if="isLogOpen" class="log-layer" @click.self="close">
      <aside class="log px-cut plaque" aria-label="Battle log">
        <header>
          <h2>Battle log</h2>
          <ClockBadge class="seconds" />
          <button
            class="close"
            aria-label="Close the battle log"
            @click="close"
          >
            <Icon icon="mdi:close" />
          </button>
        </header>
        <div ref="list" class="list" tabindex="0" @scroll.passive="onScroll">
          <section v-for="group in turns" :key="group.turn">
            <h3>{{ group.turn ? `Turn ${group.turn}` : 'Before the game' }}</h3>
            <ul>
              <li
                v-for="entry in group.entries"
                :key="entry.id"
                :class="[
                  entry.side,
                  entry.isConsequence ? 'is-consequence' : 'is-action'
                ]"
              >
                <CardThumb
                  v-if="entry.subject !== undefined"
                  :face="entry.subject"
                  :size="isPhone ? 26 : 44"
                />
                <Icon class="icon" :icon="entry.icon" />
                <p>
                  <template v-for="(token, index) in entry.tokens" :key="index">
                    {{ index ? ' ' : '' }}
                    <template v-if="typeof token === 'string'">
                      {{ token }}
                    </template>
                    <CardName
                      v-else-if="'card' in token"
                      :face="token.card"
                      :side="token.side"
                    />
                    <b v-else :class="token.tone">{{ token.text }}</b>
                  </template>
                </p>
              </li>
            </ul>
          </section>
        </div>
      </aside>
    </div>
  </Transition>
</template>

<style scoped lang="postcss">
.log-layer {
  position: absolute;
  z-index: 28;
  inset: 0;
}
.battle .log {
  position: absolute;
  inset-block: max(var(--u) * 14, var(--window-bar-height) * 1.2)
    calc(var(--u) * 14);
  right: calc(var(--safe-right) + var(--u) * 14);
  width: calc(var(--u) * 480);
  display: flex;
  flex-direction: column;
  padding: calc(var(--step) * 2.4);
  font:
    500 calc(var(--u) * 19) / 1.35 'Lato',
    sans-serif;
  color: #e9dfd0;
  .is-phone & {
    inset-block: max(var(--u) * 5, var(--window-bar-height) * 1.2)
      calc(var(--u) * 5);
    right: calc(var(--safe-right) + var(--u) * 5);
    width: calc(var(--u) * 340);
    font-size: calc(var(--u) * 12.5);
  }
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
h2 {
  margin: 0;
  font: 700 1.5em / 1.2 var(--display);
  color: var(--gold);
}
.seconds {
  margin-left: auto;
  font-size: 1.2em;
}
.close {
  display: grid;
  place-items: center;
  width: calc(var(--u) * 48);
  aspect-ratio: 1;
  font-size: calc(var(--u) * 30);
  color: var(--gold);
  .is-phone & {
    width: calc(var(--u) * 38);
    font-size: calc(var(--u) * 22);
  }
}
.list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--bronze) #0000;
}
h3 {
  position: sticky;
  z-index: 1;
  top: 0;
  margin: 0;
  padding: 0.35em 0.2em;
  background: #221d27;
  font: 700 1.05em / 1.2 var(--display);
  color: #c9b99b;
}
ul {
  display: grid;
  gap: 0.35em;
  padding-bottom: 0.7em;
}
li {
  --side: #8a7f93;
  display: flex;
  align-items: center;
  gap: 0.6em;
  &.mine {
    --side: var(--mine);
  }
  &.theirs {
    --side: var(--theirs);
  }
}
.is-action {
  padding: 0.3em 0.5em 0.3em 0.3em;
  background: linear-gradient(
    90deg,
    rgb(from var(--side) r g b / 0.24),
    rgb(from var(--side) r g b / 0.04)
  );
  box-shadow: inset calc(var(--u) * 2) 0 var(--side);
}
.is-consequence {
  padding-left: 1.6em;
  color: #bdb2a6;
}
.icon {
  flex: none;
  font-size: 1.2em;
  color: var(--side);
}
p {
  margin: 0;
}
.damage {
  color: #ff8d7f;
}
.heal {
  color: #8fe28a;
}
.points {
  color: #ffd76e;
}
.log-enter-active,
.log-leave-active {
  transition: opacity 0.16s ease;
  .log {
    transition: transform 0.2s var(--ease-out-3);
  }
}
.log-enter-from,
.log-leave-to {
  opacity: 0;
  .log {
    transform: translateX(12%);
  }
}
</style>
