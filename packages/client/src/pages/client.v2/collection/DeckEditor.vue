<script setup lang="ts">
import { useClipboard, useLocalStorage } from '@vueuse/core';
import { Icon } from '@iconify/vue';
import { PopoverContent, PopoverRoot, PopoverTrigger } from 'reka-ui';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import { getFoilEffect } from '@game/engine/src/card/foil-effects';
import { groupBy, sumBy } from 'lodash-es';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import { useMyFoilEffects } from '@/card/composables/useMyFoilEffects';
import { FOIL_EFFECT_DISPLAY } from '@/card/foil-effect-display';
import CardStrip from '@/client-v2/components/CardStrip.vue';
import DeckBox from '@/client-v2/components/DeckBox.vue';
import { centerOf, useStage } from '@/client-v2/composables/useStage';
import { useToast } from '@/ui/composables/useToast';
import { LOCATION_COUNT, MAIN_DECK_SIZE, useCollection } from './useCollection';

/** The deck being edited: its cards, its mana curve and its looks. */
const emit = defineEmits<{
  showLocations: [];
  inspect: [card: CardBlueprint, isFoil: boolean];
}>();
const { scale, playSound, fx, shake } = useStage();
const {
  builder,
  openedDeck,
  deckCount,
  openLook,
  stopEditing,
  hasChanges,
  undoChanges,
  deleteDeck,
  isDeleting
} = useCollection();
const { hasBoughtFoilEffects } = useMyFoilEffects();

const allCards = computed(() => builder.value.mainDeckCards);
type DeckCard = (typeof allCards.value)[number];

// --- the foil and the regular copies of a card can share a line
const areFoilsCollapsed = useLocalStorage('collection-collapse-foils', false);
const cards = computed<DeckCard[]>(() => {
  if (!areFoilsCollapsed.value) return allCards.value;
  return Object.values(groupBy(allCards.value, 'blueprintId')).map(versions => {
    // the regular copies are taken out first
    const card = versions.find(({ meta }) => !meta.isFoil) ?? versions[0];
    return {
      ...card,
      copies: sumBy(versions, 'copies'),
      meta: { ...card.meta, isFoil: false }
    };
  });
});

// --- mana curve
const curve = computed(() => {
  const counts = Array.from({ length: 7 }, () => 0);
  for (const { blueprint, copies } of allCards.value) {
    if (blueprint.kind === CARD_KINDS.LOCATION) continue;
    counts[Math.min(6, blueprint.manaCost)] += copies;
  }
  const highest = Math.max(1, ...counts);
  return counts.map((count, cost) => ({
    count,
    cost: cost === 6 ? '6+' : cost,
    height: count / highest
  }));
});

const remove = (cardId: string) => {
  builder.value.removeCard(cardId);
  playSound('whoosh2');
  preview.value = null;
};

// --- the card of the hovered row, next to the list
const preview = shallowRef<DeckCard | null>(null);
const showPreview = (card: DeckCard, event: PointerEvent) => {
  if (event.pointerType === 'mouse') preview.value = card;
};

// --- the effect of a foil card: its own, or the one of the deck
const effectOf = (card: DeckCard) =>
  getFoilEffect(builder.value.getCardFoilEffectId(card.meta.cardId));

// --- leaving without the changes
let isGoingBack = false;
const goBack = () => {
  isGoingBack = true;
  undoChanges();
  void stopEditing();
  playSound('cancel-interaction');
};

// --- the deck becomes ready
const doneButton = useTemplateRef('doneButton');
watch(
  () => openedDeck.value?.problem,
  (problem, before) => {
    if (problem !== null || !before || isGoingBack) return;
    playSound('valid-deck');
    shake(0.6);
    fx.value.burst({
      ...centerOf(doneButton.value!),
      colors: ['#ffffff', '#45e6f5', openedDeck.value!.accent],
      count: 90,
      power: 1.7
    });
  }
);

// --- what is rarely done
const isMenuOpened = ref(false);
const isConfirmingDelete = ref(false);
watch(isMenuOpened, () => {
  isConfirmingDelete.value = false;
});
const { add: addToast } = useToast();
const { copy, copied } = useClipboard();
const copyCode = async () => {
  await copy(builder.value.deckCode);
  if (copied.value) addToast({ title: 'Deck code copied', variant: 'success' });
};
const undo = () => {
  undoChanges();
  isMenuOpened.value = false;
  playSound('sfx_loot_crate_reward_disappear');
};
</script>

<template>
  <div
    v-if="openedDeck"
    class="deck-editor"
    :style="{ '--accent': openedDeck.accent }"
  >
    <i class="px-frame px-cut" />
    <header>
      <input
        v-model="builder.deck.name"
        class="name"
        maxlength="28"
        aria-label="Deck name"
        placeholder="Unnamed deck"
        spellcheck="false"
      />
      <PopoverRoot v-model:open="isMenuOpened">
        <PopoverTrigger as-child>
          <button class="more" title="More" aria-label="More">
            <span class="i-mdi-dots-vertical" />
          </button>
        </PopoverTrigger>
        <PopoverContent as-child side="bottom" align="end" :side-offset="6">
          <div class="menu">
            <i class="px-frame px-cut" />
            <label class="code">
              Deck code
              <span>
                <input
                  class="field"
                  readonly
                  :value="builder.deckCode"
                  @focus="($event.target as HTMLInputElement).select()"
                />
                <button class="btn is-main px-cut" @click="copyCode">
                  Copy
                </button>
              </span>
            </label>
            <label class="option">
              <input v-model="areFoilsCollapsed" type="checkbox" />
              Collapse foils
            </label>
            <button class="option" :disabled="!hasChanges" @click="undo">
              Undo all changes
            </button>
            <button
              v-if="!isConfirmingDelete"
              class="option is-danger"
              @click="isConfirmingDelete = true"
            >
              Delete this deck
            </button>
            <p v-else class="confirm">
              <button
                class="btn is-danger px-cut"
                :disabled="isDeleting"
                @click="deleteDeck"
              >
                Delete for good
              </button>
              <button class="btn px-cut" @click="isConfirmingDelete = false">
                Keep it
              </button>
            </p>
          </div>
        </PopoverContent>
      </PopoverRoot>
    </header>
    <p class="counts">
      <span
        :class="{
          'is-full': deckCount.main === MAIN_DECK_SIZE,
          'is-over': deckCount.main > MAIN_DECK_SIZE
        }"
      >
        <strong>{{ deckCount.main }}</strong>
        /{{ MAIN_DECK_SIZE }} cards
      </span>
      <button
        :class="{ 'is-full': deckCount.locations === LOCATION_COUNT }"
        title="Show the locations"
        @click="emit('showLocations')"
      >
        <strong>{{ deckCount.locations }}</strong>
        /{{ LOCATION_COUNT }} locations
      </button>
    </p>

    <ol class="curve" aria-label="Cards by mana cost">
      <li v-for="bar in curve" :key="bar.cost">
        <span class="count">{{ bar.count || '' }}</span>
        <i :style="{ transform: `scaleY(${bar.height})` }" />
        <span class="cost">{{ bar.cost }}</span>
      </li>
    </ol>

    <button class="look" @click="openLook(openedDeck.id)">
      <span class="look-box"><DeckBox :deck="openedDeck" :size="1.1" /></span>
      <span class="look-text">
        <strong>Customize look</strong>
        <small>Cover, card skin, foil effects</small>
      </span>
      <span class="brush i-mdi-brush" />
    </button>

    <TransitionGroup id="deck-cards" tag="ul" name="row" class="rows scroll">
      <li
        v-for="card in cards"
        :key="card.meta.cardId"
        :data-card="card.meta.cardId"
        :data-blueprint="card.blueprintId"
      >
        <button
          class="row"
          :aria-label="`Remove ${card.blueprint.name}`"
          @click="remove(card.meta.cardId)"
          @contextmenu.prevent="
            emit('inspect', card.blueprint, card.meta.isFoil)
          "
          @pointerenter="showPreview(card, $event)"
          @pointerleave="preview = null"
        >
          <span class="cost">
            {{ 'manaCost' in card.blueprint ? card.blueprint.manaCost : '' }}
          </span>
          <span class="row-name" :class="{ 'is-foil-copy': card.meta.isFoil }">
            {{ card.blueprint.name }}
          </span>
          <CardStrip :card="card.blueprint" class="art" />
          <!-- the key plays the bump again on every change -->
          <span :key="card.copies" class="copies">×{{ card.copies }}</span>
        </button>
        <button
          v-if="card.meta.isFoil && hasBoughtFoilEffects"
          class="effect"
          :class="{ 'is-inherited': !card.meta.foilEffectId }"
          :style="{ color: FOIL_EFFECT_DISPLAY[effectOf(card).id].color }"
          :aria-label="`Foil effect of ${card.blueprint.name}: ${effectOf(card).name}`"
          :title="`Foil effect: ${effectOf(card).name}`"
          @click="openLook(openedDeck.id, card.meta.cardId)"
        >
          <Icon :icon="FOIL_EFFECT_DISPLAY[effectOf(card).id].icon" />
        </button>
      </li>
      <li v-if="!cards.length" key="empty" class="empty">
        Click a card to add it. Click it here to take it out.
      </li>
    </TransitionGroup>

    <footer>
      <button
        class="back px-cut"
        title="Cancel your changes and go back to your decks"
        @click="goBack"
      >
        Back
      </button>
      <button
        ref="doneButton"
        class="done px-cut"
        @click="
          stopEditing();
          playSound('sfx_ui_tab_in');
        "
      >
        Done
      </button>
    </footer>

    <Transition name="preview">
      <div
        v-if="preview"
        :key="preview.meta.cardId"
        class="preview"
        :style="{ '--pixel-scale': 2.6 * scale }"
      >
        <BlueprintCard
          :blueprint="preview.blueprint"
          :card-skin-id="openedDeck.skinId ?? undefined"
          :foil-effect-id="effectOf(preview).id"
          :deck-faction-id="builder.factionId"
          :is-tilt-enabled="false"
          v-bind="{ 'is-foil': preview.meta.isFoil }"
        />
      </div>
    </Transition>
  </div>
</template>

<style scoped lang="postcss">
.deck-editor {
  --frame-line: linear-gradient(
    var(--accent),
    rgb(from var(--line) r g b / 0.5) 40%
  );
  --frame-fill: linear-gradient(
    color-mix(
      in srgb,
      var(--accent) 20%,
      rgb(from var(--surface) r g b / 0.98)
    ),
    rgb(from var(--surface) r g b / 0.97) 14rem
  );
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  height: calc(100dvh - 8.75rem);
  padding: 1.2rem 1.2rem 1.1rem;
}

header {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}
.more {
  flex: none;
  display: grid;
  place-items: center;
  width: 2.8rem;
  height: 2.8rem;
  padding: 0;
  font-size: 1.9rem;
  color: var(--soft);
  &:is(:hover, [aria-expanded='true']) {
    color: white;
    background: #ffffff1f;
  }
}
.menu {
  /* what is under it doesn’t show through */
  --frame-fill: var(--surface);
  isolation: isolate;
  position: relative;
  z-index: 6;
  display: grid;
  width: 24rem;
  padding: 1.2rem 0 0.8rem;
  font-size: 1.15rem;
  outline: none;
  animation: v2-in 0.4s var(--spring);
  --from: 0 -1rem;
}
.code {
  padding: 0 1.3rem 0.8rem;
  color: var(--soft);
  > span {
    display: flex;
    gap: 0.5rem;
    margin-top: 0.4rem;
  }
}
.option {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  padding: 0.65rem 1.3rem;
  font-weight: 700;
  cursor: inherit;
  input {
    width: 1.2rem;
    height: 1.2rem;
    accent-color: var(--cyan);
  }
  &.is-danger {
    color: #ff9a8c;
  }
  &:disabled {
    color: var(--mute);
    font-weight: 400;
  }
  &:not(:disabled):hover {
    background: var(--raised);
  }
  &:focus-visible {
    outline-offset: -0.3rem;
  }
}
.confirm {
  display: flex;
  gap: 0.6rem;
  padding: 0.5rem 1.3rem;
}

.name {
  flex: 1;
  min-width: 0;
  padding: 0.2rem 0.5rem;
  font: 700 2.1rem/1.2 var(--display);
  color: inherit;
  text-overflow: ellipsis;
  background: none;
  border: 0;
  border-bottom: 0.12rem solid #ffffff2e;
  &:hover {
    background: #ffffff12;
  }
  &:focus {
    background: rgb(from var(--ink) r g b / 0.65);
  }
}
.counts {
  display: flex;
  justify-content: space-between;
  padding: 0.6rem 0.5rem 0;
  font-size: 1.1rem;
  color: var(--soft);
  font-variant-numeric: tabular-nums;
  strong {
    font-size: 1.35rem;
    color: var(--bone);
  }
  button:hover {
    color: white;
    text-decoration: underline;
    text-underline-offset: 0.25em;
  }
  .is-full,
  .is-full strong {
    color: var(--cyan);
  }
  .is-over,
  .is-over strong {
    color: #ff6b5c;
  }
}

.curve {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 0.3rem;
  height: 6rem;
  flex: none;
  margin: 0.4rem 0 0.8rem;
  padding: 0 0.3rem;
  list-style: none;
  text-align: center;
  font-size: 0.95rem;
  font-variant-numeric: tabular-nums;
  li {
    display: grid;
    grid-template-rows: auto 1fr auto;
    justify-items: center;
  }
  .count {
    height: 1.3rem;
    font-weight: 900;
  }
  i {
    width: 100%;
    transform-origin: 50% 100%;
    background: linear-gradient(
      var(--accent),
      color-mix(in srgb, var(--accent) 45%, var(--surface))
    );
    transition: transform 0.6s var(--spring);
  }
  .cost {
    color: var(--mute);
  }
}

.look {
  position: relative;
  flex: none;
  display: flex;
  align-items: center;
  gap: 0.9rem;
  height: 4.8rem;
  margin-bottom: 0.4rem;
  padding-right: 1.1rem;
  background: var(--sunk);
  box-shadow: inset 0 0 0 0.12rem var(--line);
  strong {
    display: block;
    font: 700 1.5rem/1.1 var(--display);
  }
  small {
    font-size: 1rem;
    color: var(--soft);
  }
  .brush {
    flex: none;
    margin-left: auto;
    font-size: 1.7rem;
    color: var(--gold);
  }
  &:hover {
    background: var(--raised);
    box-shadow: inset 0 0 0 0.12rem var(--gold);
  }
}
/* only the top of the box, where the cover is */
.look-box {
  overflow: hidden;
  width: 7.8rem;
  height: 100%;
}
.rows {
  position: relative;
  flex: 1;
  min-height: 0;
  margin: 0 -0.4rem;
  padding: 0.7rem 0.4rem;
  overflow-x: hidden;
  list-style: none;
  > li {
    position: relative;
  }
  > li + li {
    margin-top: 0.25rem;
  }
}
.effect {
  position: absolute;
  z-index: 2;
  right: 3.1rem;
  top: 0.4rem;
  display: grid;
  place-items: center;
  width: 1.95rem;
  height: 1.95rem;
  padding: 0;
  font-size: 1.3rem;
  background: var(--ink);
  box-shadow: 0 0 0 0.1rem currentColor;
  transition: scale 0.4s var(--spring);
  /* it has the effect of the deck, not one of its own */
  &.is-inherited:not(:hover) {
    opacity: 0.65;
  }
  &:hover {
    scale: 1.2;
  }
}
.row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  width: 100%;
  height: 2.75rem;
  padding: 0 0.7rem 0 0.35rem;
  font-size: 1.1rem;
  font-weight: 700;
  background: linear-gradient(90deg, var(--raised), var(--surface));
  &:hover {
    background: linear-gradient(90deg, #5a2c4a, var(--surface));
  }
}
.row .cost {
  position: relative;
  z-index: 1;
  flex: none;
  display: grid;
  place-items: center;
  width: 2.1rem;
  height: 2.1rem;
  font-weight: 900;
  text-shadow:
    0 0 0.2rem #000,
    0 0 0.3rem #000;
  &:not(:empty) {
    background: url('@/assets/ui/card/v3/mana-cost.png') center / contain
      no-repeat;
  }
}
.row-name {
  position: relative;
  z-index: 1;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  text-shadow: 0 0.08rem 0.3rem var(--ink);
  &.is-foil-copy {
    background: linear-gradient(100deg, #9ff5ff, #ffd0f0, #ffe9a8, #9ff5ff) 0 /
      200%;
    background-clip: text;
    color: transparent;
    text-shadow: none;
    animation: foil-name 5s linear infinite;
  }
}
@keyframes foil-name {
  to {
    background-position-x: 200%;
  }
}
.art {
  position: absolute;
  right: 2.6rem;
  width: 8rem;
  height: 100%;
  mask: linear-gradient(90deg, #0000, #000 35% 75%, #0000);
}
.copies {
  position: relative;
  margin-left: auto;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  animation: bump 0.5s var(--spring);
}
@keyframes bump {
  from {
    scale: 1.8;
    color: var(--cyan);
  }
}
.empty {
  padding: 2rem 1rem;
  font-size: 1.15rem;
  color: var(--mute);
}
.row-enter-active,
.row-leave-active,
.row-move {
  transition:
    transform 0.4s var(--spring),
    opacity 0.2s;
}
.row-enter-from,
.row-leave-to {
  opacity: 0;
  transform: translateX(4rem);
}
.row-leave-active {
  position: absolute;
  inset-inline: 0.4rem;
}

footer {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex: none;
  padding-top: 0.8rem;
  border-top: 0.1rem solid #ffffff24;
}
.back,
.done {
  flex: 1;
  height: 3.8rem;
  padding-inline: 1.6rem;
  font: 800 2rem/1 var(--display);
  text-align: center;
  transition: scale 0.45s var(--spring);
  &:hover {
    scale: 1.05;
  }
  &:active {
    scale: 0.96;
  }
}
.back {
  background: var(--raised);
}
.done {
  text-shadow: 0 0.15rem 0 #06385499;
  background: linear-gradient(
    #a5fbff,
    #38d3ea 12%,
    #1498c4 52%,
    #0d6f9c 54%,
    #1287b2
  );
}

.preview {
  position: absolute;
  z-index: 5;
  right: calc(100% + 2rem);
  top: 50%;
  translate: 0 -50%;
  pointer-events: none;
  filter: drop-shadow(0 1.5rem 2rem var(--ink));
}
.preview-enter-active {
  transition:
    scale 0.35s var(--spring),
    opacity 0.12s;
}
.preview-leave-active {
  display: none;
}
.preview-enter-from {
  scale: 0.8;
  opacity: 0;
}

.is-compact .deck-editor {
  height: calc(100dvh - 7.5rem);
  padding-block: 0.6rem;
  .curve {
    display: none;
  }
  .row {
    height: 3rem;
  }
}
</style>
