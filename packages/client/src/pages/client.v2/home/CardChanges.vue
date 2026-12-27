<script setup lang="ts">
import {
  useRecentCardChanges,
  type CardChangeEntry
} from '@/balance/composables/useRecentCardChanges';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import CardStrip from '@/client-v2/components/CardStrip.vue';
import { useStage } from '@/client-v2/composables/useStage';
import { useDayjs } from '@/shared/composables/useDayjs';

/** What the last updates did to the cards. */
const { scale } = useStage();
const dayjs = useDayjs();
const { days } = useRecentCardChanges();

// one update at a time: a big one changes dozens of cards
const openedId = ref<string>();
const opened = computed(() => openedId.value ?? days.value?.[0]?.id);
const toggle = (id: string) => {
  openedId.value = opened.value === id ? '' : id;
  preview.value = null;
};

// the whole card, for as long as the mouse is on its line: fingers and keyboards press the line instead
const preview = shallowRef<CardChangeEntry | null>(null);
const isMouse = (event: Event) =>
  (event as PointerEvent).pointerType === 'mouse';
const onHover = (entry: CardChangeEntry | null, event: PointerEvent) => {
  if (isMouse(event)) preview.value = entry;
};
const onPress = (entry: CardChangeEntry, event: MouseEvent) => {
  if (isMouse(event)) return;
  preview.value = preview.value?.id === entry.id ? null : entry;
};
</script>

<template>
  <section
    v-if="days?.length"
    class="card-changes"
    data-in="right"
    style="--i: 1"
    aria-labelledby="card-changes-title"
  >
    <i class="px-frame px-cut" />
    <h2 id="card-changes-title">Latest card changes</h2>

    <div class="days scroll">
      <section v-for="day in days" :key="day.id">
        <h3>
          <button :aria-expanded="opened === day.id" @click="toggle(day.id)">
            {{ dayjs(day.day).format('MMMM D') }}
            <small>
              {{ day.entries.length }}
              {{ day.entries.length === 1 ? 'card' : 'cards' }}
            </small>
            <span class="chevron i-mdi-chevron-down" />
          </button>
        </h3>
        <ul v-if="opened === day.id">
          <li v-for="entry in day.entries" :key="entry.id">
            <button
              @click="onPress(entry, $event)"
              @pointerenter="onHover(entry, $event)"
              @pointerleave="onHover(null, $event)"
              @blur="preview = null"
            >
              <CardStrip :card="entry.after" :size="1.7" class="art" />
              <span class="text">
                <strong>{{ entry.after.name }}</strong>
                <span v-if="!entry.change" class="new">New card</span>
                <template v-else>
                  <span
                    v-for="stat in entry.change.summary.stats"
                    :key="stat.label"
                    class="stat"
                  >
                    {{ stat.label }} {{ stat.before }} →
                    <b>{{ stat.after }}</b>
                  </span>
                  <span
                    v-for="(parts, index) in entry.change.summary.texts"
                    :key="index"
                    class="diff"
                  >
                    <template v-for="(part, n) in parts" :key="n">
                      <del v-if="part.type === 'removed'">{{ part.text }}</del>
                      <ins v-else-if="part.type === 'added'">
                        {{ part.text }}
                      </ins>
                      <template v-else>{{ part.text }}</template>
                    </template>
                  </span>
                </template>
              </span>
            </button>
          </li>
        </ul>
      </section>
    </div>

    <Transition name="preview">
      <div
        v-if="preview"
        :key="preview.id"
        class="preview"
        :style="{ '--pixel-scale': 2.4 * scale }"
      >
        <template v-if="preview.change">
          <BlueprintCard
            :blueprint="preview.change.before"
            :is-tilt-enabled="false"
            class="before"
          />
          <span class="arrow i-mdi-arrow-right-bold" />
        </template>
        <BlueprintCard
          :blueprint="preview.after"
          :is-tilt-enabled="false"
          class="after"
        />
      </div>
    </Transition>
  </section>
</template>

<style scoped lang="postcss">
.card-changes {
  --frame-line: linear-gradient(#f0d29a99, #a9794b99);
  position: absolute;
  right: 3rem;
  top: 7.5rem;
  width: 27rem;
  /* down to the deck above Play */
  max-height: calc(100dvh - 7.5rem - 21.5rem);
  isolation: isolate;
  display: flex;
  flex-direction: column;
}
h2 {
  padding: 1.2rem 1.5rem 0.9rem;
  font-size: 1.9rem;
}
.days {
  min-height: 0;
  margin: 0 0.4rem 0.5rem;
}
h3 {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--raised);
  margin-top: 0.15rem;
  button {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
    padding: 0.5rem 1.1rem;
    font:
      700 1.1rem/1.2 'Lato',
      sans-serif;
    color: var(--gold);
    &:hover {
      background: var(--raised);
    }
  }
  small {
    margin-left: auto;
    font-size: 1rem;
    font-weight: 400;
    color: var(--soft);
  }
}
.chevron {
  font-size: 1.4rem;
  transition: rotate 0.4s var(--spring);
  [aria-expanded='true'] > & {
    rotate: 180deg;
  }
}
ul {
  padding: 0.3rem 0;
  list-style: none;
}
li > button {
  display: flex;
  gap: 0.9rem;
  width: 100%;
  padding: 0.5rem 1.1rem;
  &:hover {
    background: #ffffff17;
    .art {
      scale: 1.08;
    }
  }
}
.art {
  flex: none;
  width: 4.6rem;
  height: 4.6rem;
  background: radial-gradient(var(--raised), var(--surface));
  transition: scale 0.4s var(--spring);
}
.text {
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  align-content: center;
  column-gap: 0.9rem;
  font-size: 1.05rem;
  line-height: 1.3;
  color: var(--soft);
  strong {
    width: 100%;
    font-size: 1.15rem;
    color: var(--bone);
  }
}
.new {
  color: #7debb0;
  font-weight: 700;
}
.stat b,
ins {
  color: var(--cyan);
  font-weight: 700;
  text-decoration: none;
}
.diff {
  width: 100%;
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}
del {
  opacity: 0.6;
}

.preview {
  position: absolute;
  right: calc(100% + 1.5rem);
  top: 0;
  display: flex;
  align-items: center;
  gap: 0.8rem;
  pointer-events: none;
  filter: drop-shadow(0 1.5rem 2rem rgb(from var(--ink) r g b / 0.8));
}
.before {
  filter: brightness(0.75) saturate(0.7);
}
.arrow {
  font-size: 3.4rem;
  color: var(--cyan);
}
.preview-enter-active {
  transition: opacity 0.12s;
  .after {
    animation: reveal 0.45s var(--spring);
  }
}
@keyframes reveal {
  from {
    transform: translateX(-4rem) scale(0.8);
  }
}
.preview-leave-active {
  display: none;
}
.preview-enter-from {
  opacity: 0;
}
</style>
