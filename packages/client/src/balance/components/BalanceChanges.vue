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
import { cardVersion } from '../card-version';
import CardChangeItem from './CardChangeItem.vue';

const { data: recentChanges } = useConvexQuery(
  api.balance.recentCardChanges,
  {}
);

// days are UTC ones: in the timezone of the player, midnight UTC can be the day before
const dayFormatter = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC'
});

const days = computed(() =>
  (recentChanges.value ?? [])
    .map(({ day, changes }) => ({
      id: String(day),
      label: dayFormatter.format(day),
      changes: changes
        .map(({ cardId, before, after }) => {
          const beforeCard = cardVersion(cardId, before);
          const afterCard = cardVersion(cardId, after);
          if (!beforeCard || !afterCard) return null;
          return { cardId, before: beforeCard, after: afterCard };
        })
        .filter(isDefined)
    }))
    .filter(day => day.changes.length > 0)
);
</script>

<template>
  <section
    v-if="days.length"
    class="balance-changes"
    aria-labelledby="balance-changes-title"
  >
    <h2 id="balance-changes-title">Balance changes</h2>

    <AccordionRoot
      type="single"
      collapsible
      :default-value="days[0].id"
      class="days fancy-scrollbar"
    >
      <AccordionItem v-for="day in days" :key="day.id" :value="day.id">
        <AccordionHeader class="day-header">
          <AccordionTrigger class="day-trigger">
            {{ day.label }}
            <span class="count">
              {{ day.changes.length }}
              {{ day.changes.length === 1 ? 'card' : 'cards' }}
            </span>
            <Icon icon="radix-icons:chevron-down" class="chevron" />
          </AccordionTrigger>
        </AccordionHeader>
        <AccordionContent class="day-content">
          <ul>
            <CardChangeItem
              v-for="change in day.changes"
              :key="change.cardId"
              :before="change.before"
              :after="change.after"
            />
          </ul>
        </AccordionContent>
      </AccordionItem>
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

.day-content > ul {
  display: flex;
  flex-direction: column;
  gap: var(--size-4);
  padding-block: var(--size-4);
}
</style>
