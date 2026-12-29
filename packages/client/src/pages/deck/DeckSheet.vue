<script lang="ts">
/** every copy on its own, the copies of a card stacked, or a line per card */
export type DeckView = 'all' | 'grouped' | 'list';
</script>

<script setup lang="ts">
import { autoUpdate, flip, offset, shift, useFloating } from '@floating-ui/vue';
import { useClipboard } from '@vueuse/core';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import { useStage } from '@/client-v2/composables/useStage';
import { FACTION_LOOKS } from '@/client-v2/faction-looks';
import type { PoolCard } from '@/pages/client.v2/collection/card-pool';
import CardTile from '@/pages/client.v2/collection/CardTile.vue';
import { useToast } from '@/ui/composables/useToast';
import DeckActions from './DeckActions.vue';
import DeckRow from './DeckRow.vue';
import DeckSummary from './DeckSummary.vue';
import { useDeckImage } from './useDeckImage';
import { useSharedDeck, type DeckCard } from './useSharedDeck';

/** The cards of a deck code: every copy of them, stacked by card or not, or a compact list. */
const { code } = defineProps<{ code: string }>();
const view = defineModel<DeckView>('view', { required: true });
const VIEWS: { id: DeckView; label: string; icon: string }[] = [
  { id: 'all', label: 'All cards', icon: 'i-mdi-view-grid' },
  { id: 'grouped', label: 'Grouped', icon: 'i-mdi-cards' },
  { id: 'list', label: 'Compact list', icon: 'i-mdi-format-list-bulleted' }
];

const isGrouped = computed(() => view.value === 'grouped');

const { scale, isCompact } = useStage();

const sharedDeck = useSharedDeck(() => code);
const { deck } = sharedDeck;
const accent = computed(() =>
  deck.value?.factionId ? FACTION_LOOKS[deck.value.factionId].accent : undefined
);

// the locations are on a line of their own, after the rest
const groups = computed(() =>
  [
    { id: 'main', label: 'Cards', cards: deck.value?.main ?? [] },
    { id: 'locations', label: 'Locations', cards: deck.value?.locations ?? [] }
  ].filter(({ cards }) => cards.length)
);

// --- sharing it
const { add: addToast } = useToast();
const { copy, copied } = useClipboard();
const copyText = async (text: string, title: string) => {
  await copy(text);
  if (copied.value) addToast({ title, variant: 'success' });
};
const copyLink = () => copyText(window.location.href, 'Link copied');

const root = useTemplateRef('root');
const sheet = useTemplateRef('sheet');
const { isPosing, save } = useDeckImage();
const saveImage = () => {
  if (!sheet.value || !deck.value) return;
  const { background } = getComputedStyle(root.value!);
  void save(sheet.value, deck.value.name, background);
};

// --- what the player doesn't own is faded, but not on the picture: it is for others
const missingCopies = (card: PoolCard) =>
  isPosing.value ? 0 : sharedDeck.missingCopies(card);
const eachCopy = (cards: DeckCard[]) =>
  cards.flatMap(({ blueprint, copies }) =>
    Array.from({ length: copies }, (_, index) => ({
      key: `${blueprint.id}-${index}`,
      blueprint,
      isMissing: index >= copies - missingCopies(blueprint)
    }))
  );
/** what the grid shows: a stack per card, or per copy */
const stacksOf = (cards: DeckCard[]) =>
  view.value === 'grouped'
    ? cards.map(card => ({
        key: card.blueprint.id,
        blueprint: card.blueprint,
        // the last one is in front: a copy the player owns, if there is one
        copies: eachCopy([card]).reverse()
      }))
    : eachCopy(cards).map(copy => ({
        key: copy.key,
        blueprint: copy.blueprint,
        copies: [copy]
      }));

// --- a card up close, next to the one that is hovered or tapped
const anchor = shallowRef<HTMLElement | null>(null);
const preview = shallowRef<PoolCard | null>(null);
const floating = useTemplateRef('floating');
const { floatingStyles } = useFloating(anchor, floating, {
  placement: 'right',
  strategy: 'fixed',
  middleware: [offset(12), flip(), shift({ padding: 8 })],
  whileElementsMounted: autoUpdate
});
const show = (card: PoolCard, event: Event) => {
  anchor.value = event.currentTarget as HTMLElement;
  preview.value = card;
};
const hide = () => {
  anchor.value = null;
  preview.value = null;
};
const previewListeners = (card: PoolCard) => ({
  pointerenter: (event: PointerEvent) => {
    if (event.pointerType === 'mouse') show(card, event);
  },
  pointerleave: (event: PointerEvent) => {
    if (event.pointerType === 'mouse') hide();
  },
  // touch and keyboard
  click: (event: MouseEvent) => {
    event.stopPropagation();
    if ((event as PointerEvent).pointerType === 'mouse') return;
    if (anchor.value === event.currentTarget) hide();
    else show(card, event);
  }
});
watch([view, () => code], hide);
</script>

<template>
  <div
    ref="root"
    class="deck-sheet"
    :style="{ '--accent': accent }"
    @click="hide"
  >
    <nav>
      <template v-if="deck">
        <div class="views" role="group" aria-label="Display">
          <button
            v-for="{ id, label, icon } in VIEWS"
            :key="id"
            :aria-pressed="view === id"
            @click="view = id"
          >
            <span :class="icon" />
            {{ label }}
          </button>
        </div>
        <button class="tool" @click="copyText(code, 'Deck code copied')">
          <span class="i-mdi-content-copy" />
          Copy code
        </button>
        <button class="tool" @click="copyLink">
          <span class="i-mdi-link-variant" />
          Copy link
        </button>
        <button
          v-if="groups.length"
          class="tool"
          :disabled="isPosing"
          @click="saveImage"
        >
          <span class="i-mdi-image-outline" />
          {{ isPosing ? 'Saving…' : 'Save image' }}
        </button>
        <DeckActions
          v-if="groups.length"
          class="actions"
          :shared-deck="sharedDeck"
        />
      </template>
      <RouterLink class="home" :to="{ name: 'Home' }">
        Duelyst Dominion
      </RouterLink>
    </nav>

    <main class="scroll" @scroll="hide">
      <p v-if="!deck" class="note" role="alert">
        {{
          code
            ? 'This deck code is not valid.'
            : 'There is no deck code in this link.'
        }}
      </p>

      <!-- what is on the picture -->
      <div
        v-else
        ref="sheet"
        class="sheet"
        :class="{ 'is-list': view === 'list' }"
      >
        <DeckSummary v-bind="deck" :is-narrow="view === 'list'" />
        <p v-if="!groups.length" class="note">This deck is empty.</p>

        <template v-else-if="view === 'list'">
          <section v-for="group in groups" :key="group.id" class="list">
            <h2>{{ group.label }}</h2>
            <ul>
              <li
                v-for="{ blueprint, copies } in group.cards"
                :key="blueprint.id"
              >
                <DeckRow
                  :card="blueprint"
                  :copies="copies"
                  :missing="missingCopies(blueprint)"
                  :deck-faction-id="deck.factionId"
                  v-on="previewListeners(blueprint)"
                />
              </li>
            </ul>
          </section>
        </template>

        <template v-else>
          <ul
            v-for="group in groups"
            :key="group.id"
            class="cards"
            :aria-label="group.label"
            :style="{ '--pixel-scale': 1.5 }"
          >
            <li
              v-for="{ key, blueprint, copies } in stacksOf(group.cards)"
              :key="key"
              class="stack"
            >
              <CardTile
                v-for="{ key: copyKey, isMissing } in copies"
                :key="copyKey"
                :card="blueprint"
                :is-missing="isMissing"
                :title="isMissing ? 'You don’t own this copy' : undefined"
                :deck-faction-id="deck.factionId"
                v-on="previewListeners(blueprint)"
              />
            </li>
          </ul>
        </template>
      </div>
    </main>

    <div
      v-if="preview"
      ref="floating"
      class="preview"
      :style="{
        ...floatingStyles,
        '--pixel-scale': (isCompact ? 3.4 : 2.6) * scale
      }"
    >
      <BlueprintCard
        :key="preview.id"
        :blueprint="preview"
        :deck-faction-id="deck?.factionId"
        :is-tilt-enabled="false"
      />
    </div>
  </div>
</template>

<style scoped lang="postcss">
.deck-sheet {
  --accent: var(--gold);
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  background: radial-gradient(
    120% 70% at 50% 0,
    color-mix(in srgb, var(--accent) 22%, var(--ink)),
    var(--ink)
  );
}

nav {
  flex: none;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.9rem 2.5rem;
  background: rgb(from var(--ink) r g b / 0.45);
}
.views {
  flex: none;
  display: flex;
  margin-right: 0.6rem;
  background: var(--sunk);
  box-shadow: inset 0 0 0 0.12rem var(--line);
  button {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.65rem 1.1rem;
    font-size: 1.1rem;
    font-weight: 700;
    color: var(--soft);
    &:hover {
      color: white;
    }
    &[aria-pressed='true'] {
      color: var(--ink);
      background: var(--gold);
    }
  }
}
.tool {
  flex: none;
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.65rem 0.6rem;
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--soft);
  &:not(:disabled):hover {
    color: white;
  }
  &:disabled {
    color: var(--mute);
  }
}
.actions {
  margin-left: auto;
}
.home {
  flex: none;
  margin-left: auto;
  font: 700 1.6rem/1 var(--display);
  color: var(--gold);
  &:hover {
    color: white;
  }
  .actions + & {
    margin-left: 1.4rem;
  }
}

main {
  flex: 1;
  min-height: 0;
}
.sheet {
  padding: 1.4rem 2.5rem;
}
.note {
  padding: 6rem 0;
  font-size: 1.5rem;
  text-align: center;
  color: var(--soft);
}

ul {
  list-style: none;
}
.cards {
  --card-width: calc(var(--card-v3-width) * var(--pixel-scale));
  --gap: 0.8rem;
  display: grid;
  grid-template-columns: repeat(auto-fill, var(--card-width));
  justify-content: center;
  align-items: start;
  gap: var(--gap);
  /* not more than 10 cards per line, on wide screens */
  max-width: calc(var(--card-width) * 10 + var(--gap) * 9);
  margin-inline: auto;
  & + & {
    margin-top: var(--gap);
  }
}
/* each copy covers the one before, except its top */
.stack > * {
  isolation: isolate;
  & + * {
    margin-top: calc(var(--card-v3-height) * var(--pixel-scale) * -0.875);
  }
}

.sheet.is-list {
  max-width: 56rem;
  margin-inline: auto;
}
.list {
  & + & {
    margin-top: 1.4rem;
  }
  h2 {
    padding-bottom: 0.6rem;
    font-size: 1.7rem;
    color: var(--gold);
  }
  li + li {
    margin-top: 0.3rem;
  }
}

.preview {
  z-index: 5;
  pointer-events: none;
  filter: drop-shadow(0 1.5rem 2rem var(--ink));
}
</style>
