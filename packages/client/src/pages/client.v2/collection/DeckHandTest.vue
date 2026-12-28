<script setup lang="ts">
import { sumBy } from 'lodash-es';
import { defaultConfig } from '@game/engine/src/config';
import { shuffleArray } from '@game/shared';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import type { DeckStatCard } from '@/card/deck-stats';
import { useStage } from '@/client-v2/composables/useStage';
import { useCollection } from './useCollection';

/** Hands of the deck, turn after turn: what to replace, what to play and what to keep. The effects of the cards are left out. */
const { cards } = defineProps<{ cards: DeckStatCard[] }>();

const { scale, isCompact, playSound } = useStage();
const { builder, openedDeck } = useCollection();

type HandCard = Omit<DeckStatCard, 'copies'> & { key: number };
type Turn = { turn: number; mana: number; played: HandCard[] };

const deck = shallowRef<HandCard[]>([]);
const hand = shallowRef<HandCard[]>([]);
const picked = ref(new Set<number>());
/** cards are replaced before the mana of the turn is known */
const isReplacing = ref(true);
const turns = ref<Turn[]>([]);

const current = computed(() => turns.value[turns.value.length - 1]);
const spentIn = ({ played }: Turn) => sumBy(played, 'cost');
const manaLeft = computed(() => current.value.mana - spentIn(current.value));
const supply = computed(() => sumBy(hand.value, 'supply'));
const isFirstTurn = computed(() => turns.value.length === 1);
const isLastTurn = computed(
  () => turns.value.length >= defaultConfig.MAX_TURNS
);
const mostReplaced = computed(() =>
  isFirstTurn.value
    ? defaultConfig.START_OF_GAME_MULLIGANED_CARDS
    : defaultConfig.CARDS_MULLIGANED_PER_TURN
);

const draw = (amount: number) => {
  hand.value = [...hand.value, ...deck.value.slice(0, amount)];
  deck.value = deck.value.slice(amount);
};
const startTurn = () => {
  turns.value.push({ turn: turns.value.length + 1, mana: 0, played: [] });
  picked.value.clear();
  isReplacing.value = true;
};
const start = () => {
  const copies = cards.flatMap(({ copies, ...card }) =>
    Array.from({ length: copies }, () => card)
  );
  deck.value = shuffleArray(
    copies.map((card, key) => ({ ...card, key })),
    Math.random
  );
  hand.value = [];
  turns.value = [];
  startTurn();
  draw(defaultConfig.INITIAL_HAND_SIZE);
};
start();
const restart = () => {
  start();
  playSound('move-card');
};

const replace = () => {
  const replaced = hand.value.filter(({ key }) => picked.value.has(key));
  hand.value = hand.value.filter(({ key }) => !picked.value.has(key));
  deck.value = [...deck.value, ...replaced];
  // the first hand is drawn before the cards are replaced, the next ones after
  draw(
    isFirstTurn.value
      ? replaced.length
      : Math.max(0, defaultConfig.CARDS_DRAWN_PER_TURN - hand.value.length)
  );
  picked.value.clear();
  isReplacing.value = false;
  current.value.mana = supply.value;
  playSound('move-card');
};
const nextTurn = () => {
  startTurn();
  // nothing to put back
  if (!hand.value.length) replace();
  else playSound('move-card');
};

const canUse = (card: HandCard) =>
  isReplacing.value
    ? picked.value.has(card.key) || picked.value.size < mostReplaced.value
    : card.cost <= manaLeft.value;
const use = (card: HandCard) => {
  if (!canUse(card)) return;
  if (!isReplacing.value) {
    hand.value = hand.value.filter(({ key }) => key !== card.key);
    current.value.played.push(card);
  } else if (!picked.value.delete(card.key)) picked.value.add(card.key);
  playSound('whoosh2');
};
const labelOf = (card: HandCard) => {
  const { name } = card.blueprint;
  if (isReplacing.value) return `Replace ${name}`;
  return canUse(card)
    ? `Play ${name} for ${card.cost} mana`
    : `Not enough mana to play ${name}`;
};

const replaceLabel = computed(() => {
  const count = picked.value.size;
  if (!count) return isFirstTurn.value ? 'Keep this hand' : 'Keep and draw';
  return `Replace ${count} ${count === 1 ? 'card' : 'cards'}`;
});
</script>

<template>
  <div class="hand-test scroll">
    <header>
      <p role="status">
        <strong>Turn {{ current.turn }}</strong>
        <template v-if="isReplacing">
          Pick up to {{ mostReplaced }} cards to replace.
          <template v-if="isFirstTurn">
            This hand gives {{ supply }} mana.
          </template>
        </template>
        <template v-else>
          {{ manaLeft }} of {{ current.mana }} mana left. Click a card to play
          it.
        </template>
      </p>
      <button class="btn px-cut" @click="restart">New hand</button>
      <button v-if="isReplacing" class="btn is-main px-cut" @click="replace">
        {{ replaceLabel }}
      </button>
      <button
        v-else
        class="btn is-main px-cut"
        :disabled="isLastTurn"
        @click="nextTurn"
      >
        {{ isLastTurn ? 'Last turn' : 'Next turn' }}
      </button>
    </header>

    <TransitionGroup
      tag="ul"
      name="card"
      class="hand"
      :style="{ '--pixel-scale': (isCompact ? 1.6 : 2) * scale }"
    >
      <li v-for="card in hand" :key="card.key">
        <button
          :class="{ 'is-unaffordable': !isReplacing && !canUse(card) }"
          :aria-label="labelOf(card)"
          :aria-pressed="isReplacing ? picked.has(card.key) : undefined"
          :aria-disabled="!canUse(card)"
          @click="use(card)"
        >
          <BlueprintCard
            :blueprint="card.blueprint"
            :card-skin-id="openedDeck?.skinId ?? undefined"
            :deck-faction-id="builder.factionId"
            :is-tilt-enabled="false"
          />
          <span v-if="picked.has(card.key)" class="mark">Replace</span>
        </button>
      </li>
      <li v-if="!hand.length" key="empty" class="empty">
        You played your whole hand.
      </li>
    </TransitionGroup>

    <ol v-if="!isReplacing || !isFirstTurn" class="turns">
      <li
        v-for="turn in turns.filter(turn => !isReplacing || turn !== current)"
        :key="turn.turn"
      >
        <strong>Turn {{ turn.turn }}</strong>
        <span>{{ spentIn(turn) }}/{{ turn.mana }} mana used</span>
        <span>
          {{
            turn.played.map(({ blueprint }) => blueprint.name).join(', ') ||
            'Nothing played'
          }}
        </span>
      </li>
    </ol>
  </div>
</template>

<style scoped lang="postcss">
.hand-test {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
  margin-top: 1.4rem;
}
header {
  flex: none;
  display: flex;
  align-items: center;
  gap: 0.8rem;
  font-size: 1.25rem;
  p {
    flex: 1;
    color: var(--soft);
  }
  strong {
    margin-right: 0.8rem;
    font: 700 1.9rem/1 var(--display);
    color: var(--bone);
  }
}
.hand {
  flex: none;
  position: relative;
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 1.2rem;
  /* the height of a card, so that nothing moves once the hand is empty */
  min-height: calc((var(--card-v3-height) + 16px) * var(--pixel-scale));
  padding: 0;
  list-style: none;
  button {
    position: relative;
    display: block;
    padding: 0;
    transition:
      translate 0.4s var(--spring),
      filter 0.2s;
    &:not([aria-disabled='true']):hover {
      translate: 0 -0.6rem;
    }
    &[aria-pressed='true'] > :first-child {
      filter: brightness(0.45);
    }
    &.is-unaffordable {
      filter: grayscale(0.7) brightness(0.6);
    }
  }
}
.mark {
  position: absolute;
  left: 50%;
  top: 50%;
  translate: -50% -50%;
  padding: 0.4rem 1rem;
  font-size: 1.3rem;
  font-weight: 900;
  color: var(--ink);
  background: var(--cyan);
}
.card-enter-active,
.card-move {
  transition:
    transform 0.4s var(--spring),
    opacity 0.2s;
}
.card-enter-from {
  opacity: 0;
  transform: translateY(3rem);
}
.empty {
  font-size: 1.3rem;
  color: var(--soft);
}
.turns {
  flex: none;
  display: grid;
  grid-template-columns: auto auto 1fr;
  gap: 0.4rem 1.6rem;
  padding: 0;
  list-style: none;
  font-size: 1.15rem;
  color: var(--soft);
  > li {
    display: grid;
    grid-column: 1 / -1;
    grid-template-columns: subgrid;
  }
  strong {
    color: var(--bone);
  }
}
</style>
