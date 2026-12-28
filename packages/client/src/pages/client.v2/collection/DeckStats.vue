<script setup lang="ts">
import {
  DialogClose,
  DialogContent,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle
} from 'reka-ui';
import { sumBy } from 'lodash-es';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import { defaultConfig } from '@game/engine/src/config';
import {
  getAffordOdds,
  getDrawOdds,
  getHandStats,
  toStatCards,
  type DeckStatCard
} from '@/card/deck-stats';
import { useStage } from '@/client-v2/composables/useStage';
import DeckHandTest from './DeckHandTest.vue';
import DeckStatBars, { type StatBar } from './DeckStatBars.vue';
import { useCollection } from './useCollection';

/** What the deck does over many games, and hands of it to try out. */
const isOpened = defineModel<boolean>('open', { required: true });

const { playSound } = useStage();
const { builder, openedDeck } = useCollection();

const HAND_SIZE = defaultConfig.INITIAL_HAND_SIZE;
const REPLACED = defaultConfig.START_OF_GAME_MULLIGANED_CARDS;

const tab = ref<'stats' | 'hands'>('stats');
const picked = ref(new Set<string>());
watch(isOpened, isOpened => {
  if (!isOpened) return;
  tab.value = 'stats';
  picked.value = new Set();
  playSound('sfx_ui_panel_swoosh_enter');
});

// the deck can't change while this is over it
const cards = computed(() =>
  isOpened.value
    ? toStatCards(builder.value.mainDeckCards, builder.value.factionId)
    : []
);
const deckSize = computed(() => sumBy(cards.value, 'copies'));
const hand = computed(() => getHandStats(cards.value, HAND_SIZE));

const percent = (odds: number) => {
  const value = odds * 100;
  if (value > 0 && value < 1) return '<1%';
  if (value > 99 && value < 99.95) return '>99%';
  return `${Math.round(value)}%`;
};
const plural = (count: number) => `${count} ${count === 1 ? 'card' : 'cards'}`;

const figures = computed(() => {
  const stats = hand.value;
  if (!stats) return [];
  return [
    {
      label: 'Average mana per turn',
      value: stats.averageMana.toFixed(1),
      hint: `The Supply of a hand of ${HAND_SIZE}`
    },
    {
      label: 'Average cost of a hand',
      value: stats.averageCost.toFixed(1),
      hint: 'To play all of its cards'
    }
  ];
});

// --- the cards of a bar are picked together, to know the odds of drawing one of them
const pick = (group: DeckStatCard[]) => {
  const ids = group.map(({ blueprint }) => blueprint.id);
  const isRemoving = ids.every(id => picked.value.has(id));
  for (const id of ids) {
    if (isRemoving) picked.value.delete(id);
    else picked.value.add(id);
  }
};
const countPicked = (group: DeckStatCard[]) =>
  sumBy(
    group.filter(({ blueprint }) => picked.value.has(blueprint.id)),
    'copies'
  );

const TOP_COST = 6;
const inCost = (cost: number) =>
  cards.value.filter(card => Math.min(TOP_COST, card.cost) === cost);
const inSupply = (supply: number) =>
  cards.value.filter(card => card.supply === supply);
const inKind = (kind: string) =>
  cards.value.filter(({ blueprint }) => blueprint.kind === kind);
const KINDS = [
  { id: CARD_KINDS.MINION, label: 'Minions' },
  { id: CARD_KINDS.SPELL, label: 'Spells' },
  { id: CARD_KINDS.ARTIFACT, label: 'Artifacts' },
  { id: CARD_KINDS.SECRET, label: 'Secrets' }
];

const toBar = (
  id: StatBar['id'],
  label: StatBar['label'],
  name: string,
  group: DeckStatCard[]
): StatBar => {
  const count = sumBy(group, 'copies');
  return {
    id,
    label,
    value: count,
    text: count,
    title: `${name}: ${plural(count)}`,
    picked: countPicked(group)
  };
};
const withShare = (bar: StatBar): StatBar => ({
  ...bar,
  detail: bar.value ? percent(bar.value / deckSize.value) : undefined
});
const averageCardCost = computed(() =>
  (
    sumBy(cards.value, ({ cost, copies }) => cost * copies) / deckSize.value
  ).toFixed(1)
);
const costBars = computed(() =>
  Array.from({ length: TOP_COST + 1 }, (_, cost) => {
    const label = cost === TOP_COST ? `${cost}+` : cost;
    return toBar(cost, label, `Cost ${label}`, inCost(cost));
  })
);
const supplyBars = computed(() => {
  const most = Math.max(2, ...cards.value.map(({ supply }) => supply));
  return Array.from({ length: most + 1 }, (_, supply) =>
    withShare(toBar(supply, `+${supply}`, `Supply ${supply}`, inSupply(supply)))
  );
});
const kindBars = computed(() =>
  KINDS.map(({ id, label }) => withShare(toBar(id, label, label, inKind(id))))
);
/** from the last amount every hand has, to the last one that is worth hoping for */
const manaBars = computed(() => {
  const bars = (hand.value?.manaOdds ?? []).map((odds, mana) => ({
    id: mana,
    label: `${mana}+`,
    value: odds,
    text: percent(odds),
    title: `At least ${mana} mana: ${percent(odds)} of hands`
  }));
  return bars.filter(
    ({ value }, index) => value >= 0.01 && (bars[index + 1]?.value ?? 0) < 0.995
  );
});

const lostSupply = computed(() =>
  sumBy(cards.value, ({ blueprint, supply, copies }) =>
    'manaSupply' in blueprint ? (blueprint.manaSupply - supply) * copies : 0
  )
);

const rows = computed(() =>
  cards.value.map(card => ({
    ...card,
    source: card,
    odds: getAffordOdds(cards.value, card, HAND_SIZE)
  }))
);
const wanted = computed(() => countPicked(cards.value));

const content = useTemplateRef('content');
const focusPanel = (event: Event) => {
  event.preventDefault();
  content.value?.focus();
};
</script>

<template>
  <DialogRoot v-model:open="isOpened">
    <!-- out of the page, which is under the top bar -->
    <DialogPortal to=".client-v2 .stage">
      <DialogOverlay class="overlay" />
      <DialogContent
        as-child
        :aria-describedby="undefined"
        @open-auto-focus="focusPanel"
      >
        <div
          ref="content"
          class="deck-stats"
          tabindex="-1"
          :style="{ '--accent': openedDeck?.accent }"
        >
          <i class="px-frame px-cut" />
          <header>
            <DialogTitle as="h2" class="title">
              {{ openedDeck?.name || 'Unnamed deck' }}
            </DialogTitle>
            <div v-if="hand" class="tabs">
              <button :aria-pressed="tab === 'stats'" @click="tab = 'stats'">
                Stats
              </button>
              <button :aria-pressed="tab === 'hands'" @click="tab = 'hands'">
                Test hands
              </button>
            </div>
            <DialogClose class="close" aria-label="Close">
              <span class="i-mdi-close" />
            </DialogClose>
          </header>

          <p v-if="!hand" class="empty">
            Add at least {{ HAND_SIZE }} cards to this deck to see its stats.
            Locations don’t count.
          </p>
          <DeckHandTest v-else-if="tab === 'hands'" :cards="cards" />
          <div v-else class="stats scroll">
            <dl class="figures">
              <div v-for="figure in figures" :key="figure.label">
                <dt>{{ figure.label }}</dt>
                <dd>
                  <strong>{{ figure.value }}</strong>
                  <small>{{ figure.hint }}</small>
                </dd>
              </div>
            </dl>

            <div class="charts">
              <section>
                <h3>Mana curve</h3>
                <p>Cards by cost, {{ averageCardCost }} on average</p>
                <DeckStatBars
                  label="Cards by cost"
                  :bars="costBars"
                  is-pickable
                  @pick="pick(inCost(Number($event)))"
                />
              </section>
              <section>
                <h3>Mana odds</h3>
                <p>Chance that a hand gives at least this much mana</p>
                <DeckStatBars
                  label="Chance to have at least this much mana"
                  :max="1"
                  :bars="manaBars"
                />
              </section>
              <section>
                <h3>Card types</h3>
                <p>{{ plural(deckSize) }}</p>
                <DeckStatBars
                  label="Cards by type"
                  is-horizontal
                  :bars="kindBars"
                  is-pickable
                  @pick="pick(inKind(String($event)))"
                />
              </section>
              <section>
                <h3>Supply</h3>
                <p>
                  Cards by Supply
                  <template v-if="lostSupply">
                    ({{ lostSupply }} lost to Off-faction cards)
                  </template>
                </p>
                <DeckStatBars
                  label="Cards by Supply"
                  is-horizontal
                  :bars="supplyBars"
                  is-pickable
                  @pick="pick(inSupply(Number($event)))"
                />
              </section>
            </div>

            <section class="cards">
              <h3>Your cards</h3>
              <p class="draw-odds" role="status">
                <template v-if="wanted">
                  <span>
                    To see at least 1 of
                    {{ wanted === 1 ? 'this card' : `these ${wanted} cards` }}
                    <button class="link" @click="picked.clear()">Clear</button>
                  </span>
                  <span>
                    <strong>
                      {{ percent(getDrawOdds(deckSize, wanted, HAND_SIZE)) }}
                    </strong>
                    in your starting hand
                  </span>
                  <span>
                    <strong>
                      {{
                        percent(
                          getDrawOdds(deckSize, wanted, HAND_SIZE + REPLACED)
                        )
                      }}
                    </strong>
                    if you replace {{ REPLACED }} cards
                  </span>
                </template>
                <template v-else>
                  Pick cards here, or a bar of a chart, for the odds of having
                  one in your starting hand.
                </template>
              </p>
              <div class="table scroll" tabindex="-1">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Cost</th>
                      <th scope="col" class="card-name">Card</th>
                      <th scope="col">Supply</th>
                      <th
                        scope="col"
                        title="How often a hand with this card has the mana to play it"
                      >
                        Affordable
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="row in rows"
                      :key="row.blueprint.id"
                      :class="{ 'is-picked': picked.has(row.blueprint.id) }"
                      @click="pick([row.source])"
                    >
                      <td>{{ row.cost }}</td>
                      <th scope="row" class="card-name">
                        <button
                          :aria-pressed="picked.has(row.blueprint.id)"
                          @click.stop="pick([row.source])"
                        >
                          {{ row.blueprint.name }}
                        </button>
                        <small>×{{ row.copies }}</small>
                      </th>
                      <td>{{ row.supply }}</td>
                      <td>{{ row.odds === null ? '–' : percent(row.odds) }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped lang="postcss">
/* over everything, the top bar included */
.overlay {
  position: absolute;
  z-index: 31;
  inset: 0;
  background: rgb(from var(--ink) r g b / 0.75);
  animation: fade 0.2s;
}
@keyframes fade {
  from {
    opacity: 0;
  }
}
.deck-stats {
  position: absolute;
  z-index: 31;
  inset: 0;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  width: min(108rem, 100% - 3rem);
  height: min(60rem, 100% - 2rem);
  margin: auto;
  padding: 1.4rem 1.8rem 1.8rem;
  outline: none;
  animation: v2-in 0.4s var(--spring);
  --from: 0 2rem;
}
header {
  flex: none;
  display: flex;
  align-items: center;
  gap: 2rem;
}
.title {
  overflow: hidden;
  font-size: 2.6rem;
  line-height: 1.2;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.tabs {
  flex: none;
  display: flex;
  gap: 0.4rem;
  button {
    padding: 0.7rem 1.4rem;
    font-size: 1.2rem;
    font-weight: 700;
    background: var(--raised);
    &:hover {
      filter: brightness(1.2);
    }
    &[aria-pressed='true'] {
      color: var(--ink);
      background: var(--cyan);
    }
  }
}
.close {
  flex: none;
  display: grid;
  place-items: center;
  width: 3.6rem;
  height: 3.6rem;
  margin-left: auto;
  padding: 0;
  font-size: 2.2rem;
}
.empty {
  margin: auto;
  font-size: 1.4rem;
  color: var(--soft);
}

.stats {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template:
    'figures cards' auto
    'charts cards' minmax(0, 1fr) / minmax(0, 1fr) 36rem;
  gap: 1.4rem 2rem;
  margin-top: 1.4rem;
}
.figures {
  grid-area: figures;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: 1.4rem;
  margin: 0;
  dt {
    font-size: 1.15rem;
    font-weight: 700;
  }
  dd {
    margin: 0;
  }
  strong {
    display: block;
    font-size: 3rem;
    line-height: 1.2;
  }
  small {
    font-size: 1.05rem;
    color: var(--mute);
  }
}
.charts {
  grid-area: charts;
  display: grid;
  grid-template: minmax(0, 1.5fr) minmax(0, 1fr) / repeat(2, minmax(0, 1fr));
  gap: 1rem;
  section {
    display: grid;
    grid-template-rows: auto auto minmax(0, 1fr);
    padding: 1.1rem 1.3rem 0.9rem;
    background: var(--sunk);
  }
}
h3 {
  font-size: 1.7rem;
}
section > p {
  margin: 0.2rem 0 0.7rem;
  font-size: 1.1rem;
  color: var(--soft);
}

.cards {
  grid-area: cards;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.draw-odds {
  flex: none;
  display: grid;
  align-content: center;
  /* the list doesn’t move when the odds show up */
  height: 6.4rem;
  padding: 0 1rem;
  background: var(--sunk);
  strong {
    font-size: 1.3rem;
    color: var(--bone);
  }
}
.table {
  flex: 1;
  min-height: 0;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 1.15rem;
  font-variant-numeric: tabular-nums;
}
th,
td {
  padding: 0.45rem 0.6rem;
  text-align: center;
  font-weight: 400;
}
thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  font-size: 1.05rem;
  color: var(--mute);
  background: var(--surface);
}
.card-name {
  width: 100%;
  text-align: left;
  button {
    padding: 0;
    font-weight: 700;
  }
  small {
    margin-left: 0.4rem;
    color: var(--mute);
  }
}
tbody tr {
  cursor: inherit;
  &:hover {
    background: #ffffff12;
  }
  &.is-picked {
    background: rgb(from var(--cyan) r g b / 0.2);
    box-shadow: inset 0.25rem 0 0 var(--cyan);
  }
}
</style>
