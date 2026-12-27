<script setup lang="ts">
import {
  DialogClose,
  DialogContent,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
  DialogTrigger
} from 'reka-ui';
import { assets } from '@/assets';
import { useStage } from '@/client-v2/composables/useStage';
import { useBodyClass } from '@/shared/composables/useBodyClass';
import CardFilterDetails from './CardFilterDetails.vue';
import {
  FILTER_FACTIONS,
  type CardFilters,
  type FilterToggle
} from './useCardFilters';

/** The filters on a phone: a tab on the edge of the screen, so that the cards get all the height. */
const { filters, toggles, count } = defineProps<{
  filters: CardFilters;
  toggles: FilterToggle[];
  /** the cards that match */
  count: number;
}>();
const { picked, search, isPicked, detailCount } = filters;

const { playSound } = useStage();
const isOpened = ref(false);
useBodyClass('has-drawer', isOpened);
watch(isOpened, isOpened => {
  if (isOpened) playSound('sfx_ui_panel_swoosh_enter');
});

const pickedFactions = computed(() =>
  FILTER_FACTIONS.filter(({ id }) => isPicked('factionIds', id))
);
// the factions show themselves on the tab
const otherCount = computed(
  () =>
    detailCount.value +
    toggles.filter(({ id }) => picked.value[id]).length +
    (search.value.trim() ? 1 : 0)
);

// the search field would bring the keyboard up over the filters
const content = useTemplateRef('content');
const focusPanel = (event: Event) => {
  event.preventDefault();
  content.value?.focus();
};
</script>

<template>
  <DialogRoot v-model:open="isOpened">
    <DialogTrigger as-child>
      <button class="tab" data-in="left">
        <span class="icon i-mdi-tune-variant" />
        <span class="label">Filters</span>
        <em v-if="otherCount">{{ otherCount }}</em>
        <span v-if="pickedFactions.length" class="picked">
          <img
            v-for="faction in pickedFactions.slice(0, 3)"
            :key="faction.id"
            :src="assets[`ui/faction-crest-${faction.id.toLowerCase()}`].path"
            :alt="faction.name"
          />
        </span>
      </button>
    </DialogTrigger>

    <!-- out of the page, which is under the top bar -->
    <DialogPortal to=".client-v2 .stage">
      <DialogOverlay class="overlay" />
      <DialogContent
        as-child
        :aria-describedby="undefined"
        @open-auto-focus="focusPanel"
      >
        <div ref="content" class="drawer" tabindex="-1">
          <header>
            <DialogTitle as="h2">Filters</DialogTitle>
            <span class="count" role="status">
              {{ count }} {{ count === 1 ? 'card' : 'cards' }}
            </span>
            <DialogClose class="close" aria-label="Close">
              <span class="i-mdi-close" />
            </DialogClose>
          </header>
          <div class="content scroll">
            <input
              v-model="search"
              class="field"
              type="search"
              placeholder="Search a card"
              aria-label="Search a card"
            />
            <div class="crests">
              <button
                v-for="faction in FILTER_FACTIONS"
                :key="faction.id"
                :aria-label="faction.name"
                :aria-pressed="isPicked('factionIds', faction.id)"
                @click="filters.toggle('factionIds', faction.id)"
              >
                <img
                  :src="
                    assets[`ui/faction-crest-${faction.id.toLowerCase()}`].path
                  "
                  alt=""
                />
              </button>
            </div>
            <div class="toggles">
              <button
                v-for="{ id, label } in toggles"
                :key="id"
                :aria-pressed="picked[id]"
                @click="picked[id] = !picked[id]"
              >
                {{ label }}
              </button>
            </div>
            <CardFilterDetails :filters="filters" class="details" />
          </div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped lang="postcss">
.tab {
  position: absolute;
  z-index: 2;
  left: 0;
  top: 7.4rem;
  display: grid;
  justify-items: center;
  gap: 0.7rem;
  width: 4.75rem;
  padding: 1.3rem 0;
  font-size: 1.4rem;
  font-weight: 700;
  background: var(--surface);
  box-shadow: inset 0 0 0 0.12rem var(--line);
  .icon {
    font-size: 2.2rem;
  }
  .label {
    writing-mode: vertical-rl;
    rotate: 180deg;
  }
  em {
    min-width: 2.3rem;
    padding: 0.1rem 0.4rem;
    font-size: 1.3rem;
    font-style: normal;
    font-weight: 900;
    text-align: center;
    color: var(--ink);
    background: var(--cyan);
  }
}
.picked {
  display: grid;
  gap: 0.3rem;
  img {
    height: 2.8rem;
  }
}

/* over everything, the top bar included */
.overlay {
  position: absolute;
  z-index: 31;
  inset: 0;
  background: rgb(from var(--ink) r g b / 0.55);
  animation: fade 0.2s;
  &[data-state='closed'] {
    animation: fade 0.18s reverse forwards;
  }
}
.drawer {
  position: absolute;
  z-index: 31;
  inset: 0 auto 0 0;
  display: flex;
  flex-direction: column;
  width: 43rem;
  background: var(--surface);
  box-shadow:
    inset -0.16rem 0 0 var(--bronze),
    1rem 0 3rem rgb(from var(--ink) r g b / 0.7);
  outline: none;
  animation: slide 0.35s cubic-bezier(0.2, 0.9, 0.3, 1);
  &[data-state='closed'] {
    animation: slide 0.18s ease-in reverse forwards;
  }
}
@keyframes slide {
  from {
    transform: translateX(-100%);
  }
}
@keyframes fade {
  from {
    opacity: 0;
  }
}

header {
  flex: none;
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.6rem 0.6rem 0.2rem 2rem;
  h2 {
    font-size: 2.2rem;
  }
}
.count {
  font-size: 1.4rem;
  color: var(--soft);
  font-variant-numeric: tabular-nums;
}
.close {
  display: grid;
  place-items: center;
  width: 4.4rem;
  height: 4.4rem;
  margin-left: auto;
  padding: 0;
  font-size: 2.4rem;
}
.content {
  flex: 1;
  display: grid;
  align-content: start;
  gap: 1.2rem;
  min-height: 0;
  padding: 0.5rem 2rem 1.6rem;
}
.content .field {
  font-size: 1.5rem;
}
.crests {
  display: flex;
  justify-content: space-between;
  button {
    padding: 0.4rem;
    opacity: 0.6;
    transition: scale 0.45s var(--spring);
    &[aria-pressed='true'] {
      opacity: 1;
      scale: 1.12;
      filter: drop-shadow(0 0 0.6rem var(--cyan));
    }
  }
  img {
    height: 4.2rem;
  }
}
.toggles {
  display: flex;
  gap: 0.6rem;
  button {
    flex: 1;
    padding: 0.9rem 0.6rem;
    font-size: 1.4rem;
    font-weight: 700;
    text-align: center;
    background: var(--raised);
    &[aria-pressed='true'] {
      color: var(--ink);
      background: var(--cyan);
    }
  }
}
/* sized for fingers */
.details {
  zoom: 1.4;
  padding: 0;
}
</style>
