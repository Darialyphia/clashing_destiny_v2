<script setup lang="ts">
import { getCardSkinAssetKey } from '@/card/card-skin-assets';
import { assets } from '@/assets';
import { getCardSkin } from '@game/engine/src/card/card-skins';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import type { MinionBlueprint } from '@game/engine/src/card/card-blueprint';
import DeckShelf from './DeckShelf.vue';
import PixelSprite from './PixelSprite.vue';
import type { Deck } from './prototypeCollection';
import type { Side, TurnOrder } from './prototypeSetup';
import { centerOf, usePrototype } from './usePrototype';

/** Before a game against, with or between AIs: a deck for each side, face to face. */
const {
  mode,
  setup,
  duel,
  matchStatus,
  progress,
  isCompact,
  isMotionReduced,
  fx,
  shake,
  hover,
  playSound
} = usePrototype();
const { picked, side, pick, turnOrder } = setup;

const SIDES: Side[] = [0, 1];
const SIDE_COLORS = ['#45e6f5', '#ff6472'];
const labels = computed(() => mode.value.sides ?? ['', '']);
const title = computed(() => {
  const label = labels.value[side.value];
  if (label === 'You') return 'Your deck';
  return label === 'AI' ? 'The AI’s deck' : `${label}’s deck`;
});
// against the AI the player's own deck is already known, from the corner where Play is
watch(
  mode,
  ({ id }) => {
    setup.visit(id === 'solo' ? 1 : 0);
  },
  { immediate: true }
);

const TURN_ORDERS: { id: TurnOrder; label: string }[] = [
  { id: 'first', label: 'You' },
  { id: 'second', label: 'The AI' },
  { id: 'random', label: 'Random' }
];

// --- the deck under the pointer is tried on before it is chosen
const aimed = shallowRef<Deck | null>(null);
const shown = computed(() =>
  picked.value.map((deck, index) =>
    index === side.value && aimed.value ? aimed.value : deck
  )
);
const aim = (deck: Deck | null) => {
  if (!isRolling.value) aimed.value = deck?.missing ? null : deck;
};

const fighters = useTemplateRef<InstanceType<typeof PixelSprite>[]>('fighters');
const grounds = useTemplateRef<HTMLElement[]>('grounds');
const soundsOf = (deck: Deck) =>
  (CARDS_DICTIONARY[deck.coverId] as MinionBlueprint).sounds;

const choose = async (deck: Deck) => {
  const index = side.value;
  aimed.value = null;
  pick(deck);
  playSound('valid-drop');
  const sounds = soundsOf(deck);
  if (sounds?.attack) playSound(sounds.attack);
  await nextTick();
  void fighters.value?.[index].play('attack', () => {
    fx.value.burst({
      ...centerOf(grounds.value![index]),
      colors: ['#ffffff', deck.accent, SIDE_COLORS[index]],
      count: 60,
      power: 1.4,
      lift: 0.6
    });
    shake(0.9);
  });
};

const deckSize = computed(() => (isCompact.value ? 1.35 : 1.25));

// --- a random deck, among the ones the shelf shows
const isRolling = ref(false);
const ROLL_MS = [60, 60, 70, 80, 100, 130, 170, 220];
let rollTimeout: ReturnType<typeof setTimeout>;
onBeforeUnmount(() => clearTimeout(rollTimeout));
const roll = (decks: Deck[]) => {
  const candidates = decks.filter(deck => !deck.missing);
  if (!candidates.length || isRolling.value) return;
  let last = shown.value[side.value];
  const draw = () => {
    const others = candidates.filter(({ id }) => id !== last.id);
    const pool = others.length ? others : candidates;
    last = pool[Math.floor(Math.random() * pool.length)];
    return last;
  };
  if (isMotionReduced.value) return choose(draw());

  isRolling.value = true;
  const next = (step: number) => {
    if (step === ROLL_MS.length) {
      isRolling.value = false;
      void choose(last);
      return;
    }
    aimed.value = draw();
    hover();
    rollTimeout = setTimeout(() => next(step + 1), ROLL_MS[step]);
  };
  next(0);
};
const plainDeck = assets[getCardSkinAssetKey(getCardSkin(null).id, 'deck')].css;

// --- while two AIs play their game, it is mimed
const isPlaying = computed(() => matchStatus.value === 'searching');
watch(progress, turn => {
  if (!isPlaying.value || !duel.value) return;
  const index = turn % 2;
  void fighters.value?.[index].play('attack', () => {
    fx.value.burst({
      ...centerOf(grounds.value![1 - index]),
      colors: ['#ffffff', picked.value[index].accent],
      count: 26,
      lift: 0.8
    });
    shake(0.4);
  });
});
</script>

<template>
  <main
    class="setup-section"
    :class="{ 'is-playing': isPlaying }"
    :style="{ '--side-0': SIDE_COLORS[0], '--side-1': SIDE_COLORS[1] }"
  >
    <h1 data-in="left">{{ mode.name }}</h1>

    <button
      v-for="index in SIDES"
      :key="index"
      class="side"
      :class="index === 0 ? 'left' : 'right'"
      :style="{ '--side': SIDE_COLORS[index] }"
      :data-in="index === 0 ? 'left' : 'right'"
      :aria-pressed="side === index"
      :disabled="isPlaying || isRolling"
      @click="side = index"
    >
      <span class="ground">
        <i class="ring" />
        <span
          :key="shown[index].champion"
          class="figure"
          :class="{ 'is-unfinished': shown[index].missing }"
        >
          <PixelSprite
            :id="shown[index].champion"
            ref="fighters"
            :size="isCompact ? 5 : 7.5"
            :is-flipped="index === 1"
          />
        </span>
        <span ref="grounds" class="center" />
      </span>
      <span class="nameplate">
        <span class="tag px-cut">{{ labels[index] }}</span>
        <strong>{{ shown[index].name }}</strong>
        <span class="faction" :style="{ color: shown[index].accent }">
          <img
            :src="assets[`ui/faction-crest-${shown[index].faction}`].path"
            alt=""
          />
          <span v-if="shown[index].missing">Unfinished: choose another</span>
          <span v-else class="faction-name">{{ shown[index].faction }}</span>
        </span>
      </span>
    </button>

    <Transition name="panel">
      <section
        v-if="!isPlaying"
        class="panel"
        :class="side === 0 ? 'for-left' : 'for-right'"
        :style="{ '--side': SIDE_COLORS[side] }"
        :aria-label="title"
        data-in
      >
        <i class="px-frame px-cut" />
        <DeckShelf
          :title="title"
          :is-picked="({ id }) => picked[side].id === id"
          :size="deckSize"
          needs-ready
          :inert="isRolling"
          class="shelf"
          @aim="aim"
          @pick="choose"
        >
          <template #first="{ decks }">
            <button
              class="random"
              :style="{ backgroundImage: plainDeck }"
              @click="roll(decks)"
            >
              <span class="i-mdi-dice-5" />
              <strong>Random</strong>
            </button>
          </template>
          <template #mark="{ deck }">
            <template v-for="index in SIDES" :key="index">
              <span
                v-if="picked[index].id === deck.id"
                class="mark tag px-cut"
                :class="index === 0 ? 'on-left' : 'on-right'"
                :style="{ '--side': SIDE_COLORS[index] }"
              >
                {{ labels[index] }}
              </span>
            </template>
          </template>
        </DeckShelf>

        <fieldset v-if="mode.id === 'solo'" class="turn-order">
          <legend>Who goes first?</legend>
          <label v-for="{ id, label } in TURN_ORDERS" :key="id" class="px-cut">
            <input
              v-model="turnOrder"
              type="radio"
              name="starter"
              :value="id"
            />
            {{ label }}
          </label>
        </fieldset>
      </section>
    </Transition>
  </main>
</template>

<style scoped lang="postcss">
.setup-section {
  --panel-width: 56rem;
  /* where the champions stand, above Play */
  --ground: 24.5rem;
}
h1 {
  position: absolute;
  left: 3rem;
  top: 7.5rem;
  font-size: 3.4rem;
}

.side {
  position: absolute;
  top: 7.5rem;
  bottom: 14rem;
  width: calc(50% - var(--panel-width) / 2);
  padding: 0;
  transition:
    translate 0.7s var(--spring),
    filter 0.25s;
  &.left {
    left: 0;
  }
  &.right {
    right: 0;
  }
  .setup-section:not(.is-playing)
    > &[aria-pressed='false']:not(:hover, :focus-visible) {
    filter: brightness(0.7) saturate(0.85);
  }
  &:focus-visible {
    outline: none;
    .nameplate strong {
      text-decoration: underline;
      text-decoration-color: var(--cyan);
      text-underline-offset: 0.2em;
    }
  }
  /* the panel is gone: they meet in the middle */
  .is-playing & {
    &.left {
      translate: 24rem;
    }
    &.right {
      translate: -24rem;
    }
  }
}
.ground {
  position: absolute;
  left: 50%;
  bottom: calc(var(--ground) - 14rem);
}
.center {
  position: absolute;
  bottom: 2rem;
}
.ring {
  position: absolute;
  width: 20rem;
  height: 5.4rem;
  translate: -50% -50%;
  border-radius: 50%;
  background: radial-gradient(
    closest-side,
    rgb(from var(--side) r g b / 0.5),
    transparent
  );
  [aria-pressed='true'] > .ground > & {
    border: 0.2rem solid rgb(from var(--side) r g b / 0.8);
    box-shadow: 0 0 2.4rem rgb(from var(--side) r g b / 0.6);
    animation: ring 1.3s ease-in-out infinite alternate;
  }
  .is-playing .side & {
    border: 0;
    box-shadow: none;
    animation: none;
  }
}
@keyframes ring {
  from {
    opacity: 0.65;
    scale: 0.93;
  }
}
.figure {
  position: absolute;
  transform-origin: 50% 100%;
  animation: hop 0.32s ease-out;
  &.is-unfinished {
    filter: grayscale(0.8) brightness(0.6);
  }
}
@keyframes hop {
  from {
    transform: translateY(-2.4rem) scale(0.86, 1.16);
    filter: brightness(3);
  }
  60% {
    transform: scale(1.1, 0.9);
    filter: none;
  }
}

.nameplate {
  position: absolute;
  top: calc(100% - var(--ground) + 14rem + 2.6rem);
  inset-inline: 1rem;
  display: grid;
  justify-items: center;
  text-align: center;
  text-shadow: 0 0.12rem 0.5rem var(--ink);
  strong {
    max-width: 100%;
    overflow: hidden;
    margin-top: 0.35rem;
    font: 700 2.7rem/1.1 var(--display);
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .is-playing & {
    top: calc(100% - var(--ground) + 14rem + 3.4rem);
  }
}
.tag {
  --step: 0.16rem;
  padding: 0.15rem 0.8rem 0.2rem;
  font-size: 1.1rem;
  font-weight: 900;
  color: var(--ink);
  text-shadow: none;
  background: var(--side);
}
.faction {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 1.2rem;
  img {
    height: 1.6rem;
  }
  .faction-name {
    text-transform: capitalize;
  }
}

.panel {
  position: absolute;
  top: 7.5rem;
  left: 50%;
  width: var(--panel-width);
  margin-left: calc(var(--panel-width) / -2);
  max-height: calc(100dvh - 7.5rem - 2.75rem);
  isolation: isolate;
  display: flex;
  flex-direction: column;
  filter: drop-shadow(0 1.5rem 2rem rgb(from var(--ink) r g b / 0.7));
  /* lit by the side it picks for */
  &.for-left {
    --frame-line: linear-gradient(90deg, var(--side), var(--bronze) 45%);
  }
  &.for-right {
    --frame-line: linear-gradient(-90deg, var(--side), var(--bronze) 45%);
  }
}
.shelf :deep(.deck) {
  &[aria-pressed='true'] {
    filter: drop-shadow(0 0 0.16rem var(--side))
      drop-shadow(0 0 0.7rem var(--side));
  }
  &:disabled {
    cursor: not-allowed;
  }
}
.mark {
  position: absolute;
  top: -0.3rem;
  &.on-left {
    left: -0.3rem;
  }
  &.on-right {
    right: -0.3rem;
  }
  /* the same deck on both sides */
  & + & {
    top: 1.6rem;
  }
}
.random {
  --unit: calc(v-bind(deckSize) / 16 * 1rem);
  position: relative;
  display: grid;
  justify-items: center;
  width: calc(113 * var(--unit));
  height: calc(141 * var(--unit));
  padding: calc(26 * var(--unit)) 0 0;
  color: var(--gold);
  background-size: 100% 100%;
  image-rendering: pixelated;
  transition: translate 0.45s var(--spring);
  > span {
    font-size: 3.6rem;
    transition: rotate 0.6s var(--spring);
  }
  /* on the strip where the other decks have their name */
  strong {
    position: absolute;
    top: calc(95 * var(--unit));
    font: 700 calc(10.5 * var(--unit)) / calc(14 * var(--unit)) var(--display);
  }
  &:hover {
    translate: 0 -0.4rem;
    color: white;
    > span {
      rotate: 180deg;
    }
  }
}

.turn-order {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  padding: 0.7rem 1.6rem 1.1rem;
  border: 0;
  legend {
    float: left;
    margin-right: 0.8rem;
    padding: 0;
    font-size: 1.15rem;
    font-weight: 700;
    color: var(--gold);
  }
  label {
    display: grid;
    place-items: center;
    height: 2.7rem;
    min-width: 6.5rem;
    padding-inline: 1.1rem;
    font-size: 1.1rem;
    font-weight: 700;
    color: var(--soft);
    background: var(--raised);
    cursor: pointer;
    &:hover {
      color: white;
      filter: brightness(1.15);
    }
    &:has(:checked) {
      color: var(--ink);
      background: linear-gradient(#a5fbff, #38d3ea 50%, #1fb4d4 52%, #38d3ea);
    }
    &:has(:focus-visible) {
      box-shadow: inset 0 0 0 0.2rem white;
    }
  }
  input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }
}

.panel-leave-active {
  transition:
    opacity 0.15s,
    scale 0.25s ease-in;
}
.panel-leave-to {
  opacity: 0;
  scale: 0.9;
}

.is-compact .setup-section {
  --panel-width: 45rem;
  --ground: 21rem;
  h1 {
    top: 6.4rem;
    font-size: 2.6rem;
  }
  .side {
    top: 6.4rem;
    &.left {
      padding-left: 0;
    }
  }
  .ring {
    width: 15rem;
    height: 4rem;
  }
  .nameplate {
    top: calc(100% - var(--ground) + 14rem + 1.6rem);
    strong {
      font-size: 2rem;
    }
  }
  .panel {
    top: 6.4rem;
    max-height: calc(100dvh - 6.4rem - 1rem);
  }
  .turn-order {
    padding-block: 0.4rem 0.7rem;
  }
}
</style>
