<script setup lang="ts">
import { api } from '@game/api';
import { isDefined } from '@game/shared';
import { Icon } from '@iconify/vue';
import {
  AccordionContent,
  AccordionHeader,
  AccordionItem,
  AccordionRoot,
  AccordionTrigger
} from 'reka-ui';
import { useConvexQuery } from '@/convex/composables';
import { summarizeCardChange } from '../card-change-summary';
import { cardVersion } from '../card-version';
import CardChangeItem from './CardChangeItem.vue';
import LazyCard from './LazyCard.vue';
import { useDayjs } from '@/shared/composables/useDayjs';

const { data: recentChanges } = useConvexQuery(
  api.balance.recentCardChanges,
  {}
);

const dayjs = useDayjs();

const days = computed(() =>
  (recentChanges.value ?? [])
    .map(({ day, changes, newCards }) => ({
      id: String(day),
      label: dayjs(day).format('L'),
      changes: changes
        .map(({ cardId, before, after }) => {
          const beforeCard = cardVersion(cardId, before);
          const afterCard = cardVersion(cardId, after);
          if (!beforeCard || !afterCard) return null;
          return {
            cardId,
            before: beforeCard,
            after: afterCard,
            summary: summarizeCardChange(before, after)
          };
        })
        .filter(isDefined),
      newCards: newCards
        .map(({ cardId, snapshot }) => cardVersion(cardId, snapshot))
        .filter(isDefined)
    }))
    .map(day => ({ ...day, count: day.changes.length + day.newCards.length }))
    .filter(day => day.count > 0)
);

// opening a day closes the one above it: without this, the list would stay scrolled to the middle of the opened day
const list = useTemplateRef('list');
const scrollToOpenedDay = () => {
  // the content of the closed day is removed a few ticks later, but before the next frame
  requestAnimationFrame(() => {
    const openedDay = list.value?.querySelector(':scope > [data-state="open"]');
    if (!list.value || !openedDay) return;
    list.value.scrollTop +=
      openedDay.getBoundingClientRect().top -
      list.value.getBoundingClientRect().top;
  });
};
</script>

<template>
  <section
    v-if="days.length"
    class="balance-changes"
    aria-labelledby="balance-changes-title"
  >
    <h2 id="balance-changes-title">Card changes</h2>

    <AccordionRoot
      as-child
      type="single"
      collapsible
      :default-value="days[0].id"
      @update:model-value="scrollToOpenedDay"
    >
      <div ref="list" class="days fancy-scrollbar">
        <AccordionItem v-for="day in days" :key="day.id" :value="day.id">
          <AccordionHeader class="day-header">
            <AccordionTrigger class="day-trigger">
              {{ day.label }}
              <span class="count">
                {{ day.count }}
                {{ day.count === 1 ? 'card' : 'cards' }}
              </span>
              <Icon icon="radix-icons:chevron-down" class="chevron" />
            </AccordionTrigger>
          </AccordionHeader>
          <AccordionContent class="day-content">
            <template v-if="day.newCards.length">
              <h3 class="section-title">New cards</h3>
              <ul class="new-cards">
                <li v-for="card in day.newCards" :key="card.id">
                  <LazyCard :blueprint="card" :label="card.name" />
                </li>
              </ul>
            </template>

            <!-- the title only tells them apart from the new cards -->
            <h3
              v-if="day.newCards.length && day.changes.length"
              class="section-title"
            >
              Balance changes
            </h3>
            <ul v-if="day.changes.length" class="changes">
              <CardChangeItem
                v-for="change in day.changes"
                :key="change.cardId"
                :before="change.before"
                :after="change.after"
                :summary="change.summary"
              />
            </ul>
          </AccordionContent>
        </AccordionItem>
      </div>
    </AccordionRoot>
  </section>
</template>

<style scoped lang="postcss">
.balance-changes {
  --pixel-scale: 1.5;
  display: flex;
  flex-direction: column;
  width: 30rem;
  background: #000000aa;
  border-radius: var(--radius-3);
  overflow: hidden;
}

h2 {
  padding: var(--size-3) var(--size-4);
  font-size: var(--font-size-3);
  font-weight: var(--font-weight-7);
}

.days {
  overflow-y: auto;
  /* the panel keeps the same width when a day opens and its content overflows */
  scrollbar-gutter: stable;
}

.day-header {
  position: sticky;
  top: 0;
  z-index: 1;
}

.day-trigger {
  width: 100%;
  display: flex;
  align-items: center;
  gap: var(--size-3);
  padding: var(--size-3) var(--size-4);
  background: var(--surface-1);
  border-top: solid var(--border-size-1) var(--border-dimmed);
  font-weight: var(--font-weight-6);
  text-align: left;
  &:hover {
    color: var(--primary);
  }
  &:focus-visible {
    outline-offset: -3px;
  }
}

.count {
  margin-left: auto;
  font-size: var(--font-size-0);
  font-weight: var(--font-weight-4);
  color: var(--text-3);
}

.chevron {
  transition: rotate 0.2s;
  [data-state='open'] > & {
    rotate: 180deg;
  }
}

.section-title {
  padding: var(--size-4) var(--size-5) 0;
  font-size: var(--font-size-2);
  font-weight: var(--font-weight-6);
}

.changes {
  display: flex;
  flex-direction: column;
  gap: var(--size-7);
  padding-block: var(--size-4) var(--size-6);
}

.new-cards {
  display: grid;
  grid-template-columns: repeat(2, max-content);
  justify-content: space-evenly;
  row-gap: var(--size-5);
  padding-block: var(--size-4) var(--size-6);
}
</style>
