<script setup lang="ts">
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import {
  CARD_SKINS,
  DEFAULT_CARD_SKIN
} from '@game/engine/src/card/card-skins';
import {
  DEFAULT_FOIL_EFFECT,
  FOIL_EFFECTS
} from '@game/engine/src/card/foil-effects';
import { CARD_SKIN_DISPLAY } from '@/card/card-skin-display';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import CardStrip from './CardStrip.vue';
import { LOCATION_COUNT, MAIN_DECK_SIZE } from './prototypeCollection';
import { foilOfferId, skinOfferId } from './prototypeData';
import { centerOf, usePrototype } from './usePrototype';

/** The deck being edited: its cards, its mana curve and its looks. Every change is kept at once. */
const { scale, collection, openOffer, playSound, fx, shake, inspect } =
  usePrototype();
const { builder, editedDeck, deckCount, decks, skins, foils } = collection;

const tab = ref<'cards' | 'looks'>('cards');
const cards = computed(() => builder.value.mainDeckCards);

// --- mana curve
const curve = computed(() => {
  const counts = Array.from({ length: 7 }, () => 0);
  for (const { blueprint, copies } of cards.value) {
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
type DeckCard = (typeof cards.value)[number];
const preview = shallowRef<DeckCard | null>(null);
const showPreview = (card: DeckCard, event: PointerEvent) => {
  if (event.pointerType === 'mouse') preview.value = card;
};

// --- looks
const skinId = computed(
  () => builder.value.deck.cardSkinId ?? DEFAULT_CARD_SKIN.id
);
const foilId = computed(
  () => builder.value.deck.foilEffectId ?? DEFAULT_FOIL_EFFECT.id
);
const pickSkin = (id: (typeof CARD_SKINS)[keyof typeof CARD_SKINS]['id']) => {
  if (!skins.has(id)) return openOffer(skinOfferId(id));
  builder.value.setCardSkin(id);
  playSound('valid-drop');
};
const pickFoil = (
  id: (typeof FOIL_EFFECTS)[keyof typeof FOIL_EFFECTS]['id']
) => {
  if (!foils.has(id)) return openOffer(foilOfferId(id));
  builder.value.setFoilEffect(id);
  playSound('valid-drop');
};
const covers = computed(() => {
  const minions = new Map<string, CardBlueprint>();
  for (const { blueprint } of cards.value) {
    if (blueprint.kind === CARD_KINDS.MINION) {
      minions.set(blueprint.id, blueprint);
    }
  }
  return [...minions.values()];
});
const pickCover = (id: string) => {
  builder.value.setCover(id);
  playSound('valid-drop');
};

// --- the deck becomes ready
const doneButton = useTemplateRef('doneButton');
watch(
  () => editedDeck.value?.missing,
  (missing, before) => {
    if (missing !== null || !before) return;
    playSound('valid-deck');
    shake(0.6);
    fx.value.burst({
      ...centerOf(doneButton.value!),
      colors: ['#ffffff', '#45e6f5', editedDeck.value!.accent],
      count: 90,
      power: 1.7
    });
  }
);

const isDeleting = ref(false);
</script>

<template>
  <div
    v-if="editedDeck"
    class="deck-editor"
    :style="{ '--accent': editedDeck.accent }"
  >
    <i class="px-frame px-cut" />
    <input
      v-model="builder.deck.name"
      class="name"
      maxlength="28"
      aria-label="Deck name"
      spellcheck="false"
    />
    <p class="counts">
      <span :class="{ 'is-full': deckCount.main === MAIN_DECK_SIZE }">
        <strong>{{ deckCount.main }}</strong>
        /{{ MAIN_DECK_SIZE }} cards
      </span>
      <span :class="{ 'is-full': deckCount.locations === LOCATION_COUNT }">
        <strong>{{ deckCount.locations }}</strong>
        /{{ LOCATION_COUNT }} locations
      </span>
    </p>

    <ol class="curve" aria-label="Cards by mana cost">
      <li v-for="bar in curve" :key="bar.cost">
        <span class="count">{{ bar.count || '' }}</span>
        <i :style="{ transform: `scaleY(${bar.height})` }" />
        <span class="cost">{{ bar.cost }}</span>
      </li>
    </ol>

    <div class="tabs">
      <button :aria-pressed="tab === 'cards'" @click="tab = 'cards'">
        Cards
      </button>
      <button :aria-pressed="tab === 'looks'" @click="tab = 'looks'">
        Looks
      </button>
    </div>

    <TransitionGroup
      v-if="tab === 'cards'"
      id="proto-deck-list"
      tag="ul"
      name="row"
      class="rows scroll"
    >
      <li
        v-for="card in cards"
        :key="card.meta.cardId"
        :data-card="card.meta.cardId"
      >
        <button
          class="row"
          :aria-label="`Remove ${card.blueprint.name}`"
          @click="remove(card.meta.cardId)"
          @contextmenu.prevent="inspect(card.blueprint, card.meta.isFoil)"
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
      </li>
      <li v-if="!cards.length" key="empty" class="empty">
        Click a card to add it. Click it here to take it out.
      </li>
    </TransitionGroup>

    <div v-else class="looks scroll">
      <h3>Card skin</h3>
      <div class="skins" :style="{ '--pixel-scale': 0.92 * scale }">
        <button
          v-for="skin in CARD_SKINS"
          :key="skin.id"
          :aria-pressed="skinId === skin.id"
          :class="{ 'is-locked': !skins.has(skin.id) }"
          @click="pickSkin(skin.id)"
        >
          <BlueprintCard
            :blueprint="CARD_SKIN_DISPLAY[skin.id].showcase"
            :card-skin-id="skin.id"
            :is-tilt-enabled="false"
          />
          {{ skins.has(skin.id) ? skin.name : 'In the shop' }}
        </button>
      </div>
      <h3>Foil effect</h3>
      <div class="foils">
        <button
          v-for="foil in FOIL_EFFECTS"
          :key="foil.id"
          :aria-pressed="foilId === foil.id"
          :class="{ 'is-locked': !foils.has(foil.id) }"
          @click="pickFoil(foil.id)"
        >
          {{ foil.id === 'crystal' ? 'Crystal' : foil.name }}
          <small v-if="!foils.has(foil.id)">In the shop</small>
        </button>
      </div>
      <template v-if="covers.length">
        <h3>Champion</h3>
        <div class="covers">
          <button
            v-for="cover in covers"
            :key="cover.id"
            :aria-label="cover.name"
            :title="cover.name"
            :aria-pressed="editedDeck.coverId === cover.id"
            @click="pickCover(cover.id)"
          >
            <CardStrip :card="cover" :size="1.5" />
          </button>
        </div>
      </template>
    </div>

    <footer>
      <p :class="{ 'is-ready': !editedDeck.missing }">
        {{ editedDeck.missing ?? 'Ready to play' }}
      </p>
      <template v-if="isDeleting">
        <button
          class="delete"
          @click="
            collection.deleteDeck(editedDeck.id);
            playSound('sfx_loot_crate_reward_disappear');
          "
        >
          Delete for good
        </button>
        <button class="delete" @click="isDeleting = false">Keep it</button>
      </template>
      <button
        v-else-if="decks.length > 1"
        class="delete"
        @click="isDeleting = true"
      >
        Delete
      </button>
      <button
        ref="doneButton"
        class="done px-cut"
        @click="
          collection.stopEditing();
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
          :card-skin-id="skinId"
          :foil-effect-id="foilId"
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
  --frame-line: linear-gradient(var(--accent), #6f78a880 40%);
  --frame-fill: linear-gradient(
    color-mix(in srgb, var(--accent) 20%, #12172efa),
    #10142af7 14rem
  );
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  height: calc(100dvh - 8.75rem);
  padding: 1.2rem 1.2rem 1.1rem;
}

.name {
  width: 100%;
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
    background: #050714a6;
  }
}
.counts {
  display: flex;
  justify-content: space-between;
  padding: 0.6rem 0.5rem 0;
  font-size: 1.1rem;
  color: #cfd3ea;
  font-variant-numeric: tabular-nums;
  strong {
    font-size: 1.35rem;
    color: var(--bone);
  }
  .is-full,
  .is-full strong {
    color: var(--cyan);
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
      color-mix(in srgb, var(--accent) 45%, #12172e)
    );
    transition: transform 0.6s var(--spring);
  }
  .cost {
    color: var(--mute);
  }
}

.tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  flex: none;
  button {
    padding: 0.55rem;
    font-size: 1.15rem;
    font-weight: 700;
    text-align: center;
    color: var(--mute);
    border-bottom: 0.16rem solid #ffffff24;
    &:hover {
      color: white;
    }
    &[aria-pressed='true'] {
      color: white;
      border-color: var(--accent);
    }
  }
}

.rows,
.looks {
  flex: 1;
  min-height: 0;
  margin: 0 -0.4rem;
  padding: 0.7rem 0.4rem;
}
.rows {
  position: relative;
  overflow-x: hidden;
  list-style: none;
  > li + li {
    margin-top: 0.25rem;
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
  background: linear-gradient(90deg, #2c3363, #1a2044);
  &:hover {
    background: linear-gradient(90deg, #5a2c4a, #1a2044);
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
  text-shadow: 0 0.08rem 0.3rem #0a0d1c;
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

.looks {
  h3 {
    margin: 0.7rem 0 0.8rem;
    font-size: 1.5rem;
    &:not(:first-child) {
      margin-top: 1.6rem;
    }
  }
  button[aria-pressed='true'] {
    color: var(--cyan);
  }
  .is-locked {
    color: var(--mute);
  }
}
.skins {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  justify-items: center;
  button {
    display: grid;
    justify-items: center;
    gap: 0.4rem;
    font-size: 0.95rem;
    font-weight: 700;
    line-height: 1.15;
    text-align: center;
    align-content: start;
    transition: translate 0.4s var(--spring);
    &:hover {
      translate: 0 -0.3rem;
    }
    > :deep(:first-child) {
      transition: filter 0.2s;
    }
    &[aria-pressed='true'] > :deep(:first-child) {
      filter: drop-shadow(0 0 0.5rem var(--cyan));
    }
    &.is-locked > :deep(:first-child) {
      filter: brightness(0.55);
    }
  }
}
.foils {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  button {
    padding: 0.5rem 0.9rem;
    font-weight: 700;
    background: #ffffff17;
    &:hover {
      background: #ffffff2e;
    }
    &[aria-pressed='true'] {
      color: var(--ink);
      background: var(--cyan);
    }
  }
  small {
    display: block;
    font-weight: 400;
  }
}
.covers {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 0.4rem;
  button {
    background: #ffffff12;
    outline: 0.16rem solid #0000;
    > * {
      height: 4.4rem;
    }
    &:hover {
      background: #ffffff2e;
    }
    &[aria-pressed='true'] {
      background: color-mix(in srgb, var(--accent) 40%, #12172e);
      outline-color: var(--accent);
    }
  }
}

footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem 1rem;
  flex: none;
  padding-top: 0.8rem;
  border-top: 0.1rem solid #ffffff24;
  p {
    width: 100%;
    font-size: 1.1rem;
    color: #ffc58a;
    &.is-ready {
      color: var(--cyan);
      font-weight: 700;
    }
  }
}
.delete {
  font-size: 1.05rem;
  color: #ff9a8c;
  text-decoration: underline;
  text-underline-offset: 0.3em;
  &:hover {
    color: white;
  }
}
.done {
  height: 3.8rem;
  min-width: 11rem;
  margin-left: auto;
  padding-inline: 1.6rem;
  font: 800 2rem/1 var(--display);
  text-align: center;
  text-shadow: 0 0.15rem 0 #06385499;
  background: linear-gradient(
    #a5fbff,
    #38d3ea 12%,
    #1498c4 52%,
    #0d6f9c 54%,
    #1287b2
  );
  transition: scale 0.45s var(--spring);
  &:hover {
    scale: 1.05;
  }
  &:active {
    scale: 0.96;
  }
}

.preview {
  position: absolute;
  z-index: 5;
  right: calc(100% + 2rem);
  top: 50%;
  translate: 0 -50%;
  pointer-events: none;
  filter: drop-shadow(0 1.5rem 2rem #050714);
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
