<script setup lang="ts">
import gsap from 'gsap';
import { onKeyStroke } from '@vueuse/core';
import { Icon } from '@iconify/vue';
import { COSMETIC_KINDS } from '@game/api';
import { shopCatalog } from '@game/api/src/convex/shop/catalog';
import {
  BOARD_SKINS,
  getBoardSkin,
  type BoardSkinId
} from '@game/engine/src/board/board-skins';
import {
  CARD_SKINS,
  DEFAULT_CARD_SKIN,
  getCardSkin,
  type CardSkinId
} from '@game/engine/src/card/card-skins';
import {
  FOIL_EFFECTS,
  getFoilEffect,
  type FoilEffectId
} from '@game/engine/src/card/foil-effects';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import { assets } from '@/assets';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import { useMyBoardSkins } from '@/card/composables/useMyBoardSkins';
import { useMyCardSkins } from '@/card/composables/useMyCardSkins';
import { useMyFoilEffects } from '@/card/composables/useMyFoilEffects';
import { useMyMinions } from '@/card/composables/useMyMinions';
import { getDefaultDeckCover } from '@/card/deck-cover';
import { FOIL_EFFECT_DISPLAY } from '@/card/foil-effect-display';
import CardStrip from '@/client-v2/components/CardStrip.vue';
import DeckBox from '@/client-v2/components/DeckBox.vue';
import { centerOf, useStage } from '@/client-v2/composables/useStage';
import {
  useOfferPurchase,
  type OfferPrice
} from '@/client-v2/composables/useOfferPurchase';
import { findWallet } from '@/client-v2/currencies';
import BoardPreview from '@/game/battle/BoardPreview.vue';
import { SHOP_GEMS_CATEGORY } from '@/player/composables/usePremiumCurrency';
import { useToast } from '@/ui/composables/useToast';
import { useCollection, type LookTab } from './useCollection';

/** The look of a deck: its cover, its card skin, the board of its player, and the effect of its foil cards, together or one by one. */
const { cardId, openedTab } = defineProps<{
  /** opened for this foil card */
  cardId: string | null;
  openedTab: LookTab;
}>();
const emit = defineEmits<{ close: [] }>();

const { scale, isCompact, fx, shake, playSound, isMotionReduced } = useStage();
const { builder, openedDeck } = useCollection();
const { ownsCardSkin } = useMyCardSkins();
const { ownsBoardSkin } = useMyBoardSkins();
const { ownsFoilEffect } = useMyFoilEffects();
// the deck is gone while this closes
const deck = shallowRef(openedDeck.value!);
watch(openedDeck, opened => {
  if (opened) deck.value = opened;
});
const cards = computed(() => builder.value.mainDeckCards);

onKeyStroke('Escape', event => {
  event.stopImmediatePropagation();
  emit('close');
});

const tab = ref(openedTab);

// --- cover
const { minions } = useMyMinions(() => builder.value.factionId);
const coverSearch = ref('');
const defaultCover = computed(() =>
  getDefaultDeckCover(builder.value.factionId)
);
const covers = computed(() => {
  const query = coverSearch.value.trim().toLowerCase();
  return [
    defaultCover.value,
    ...minions.value.filter(({ id }) => id !== defaultCover.value.id)
  ].filter(({ name }) => name.toLowerCase().includes(query));
});

// --- foil effects: of the whole deck, or of one card
const foilCards = computed(() => cards.value.filter(card => card.meta.isFoil));
const target = ref(cardId);
const targetCard = computed(
  () => foilCards.value.find(card => card.meta.cardId === target.value) ?? null
);
const deckFoilId = computed(
  () => getFoilEffect(builder.value.deck.foilEffectId).id
);
const effectOf = (card: (typeof foilCards.value)[number]) =>
  getFoilEffect(builder.value.getCardFoilEffectId(card.meta.cardId)).id;
const selectedFoilId = computed(() =>
  targetCard.value
    ? (targetCard.value.meta.foilEffectId ?? null)
    : deckFoilId.value
);
const foilOptions = computed(() => [
  ...(targetCard.value
    ? [{ id: null, effectId: deckFoilId.value, name: 'Same as the deck' }]
    : []),
  ...Object.values(FOIL_EFFECTS).map(({ id, name }) => ({
    id,
    effectId: id,
    name
  }))
]);

// --- board
const boardOptions = [
  { id: null, name: 'Default' },
  ...Object.values(BOARD_SKINS)
];

// --- what isn't owned can be tried on, and bought from here
const tried = ref<
  | { kind: 'skin'; id: CardSkinId }
  | { kind: 'board'; id: BoardSkinId }
  | { kind: 'foil'; id: FoilEffectId }
  | null
>(null);
watch([tab, target], () => {
  tried.value = null;
});
const TRIED_KINDS = {
  skin: COSMETIC_KINDS.CARD_SKIN,
  board: COSMETIC_KINDS.BOARD_SKIN,
  foil: COSMETIC_KINDS.FOIL_EFFECT
};
const triedOffer = computed(() => {
  if (!tried.value) return null;
  const { kind, id } = tried.value;
  const now = new Date();
  return (
    shopCatalog.find(
      ({ contents, availability }) =>
        contents.length === 1 &&
        contents[0].type === 'cosmetic' &&
        contents[0].kind === TRIED_KINDS[kind] &&
        contents[0].itemId === id &&
        availability.every(rule => rule.isAvailable(now))
    ) ?? null
  );
});
const triedName = computed(() => {
  if (!tried.value) return '';
  const { kind, id } = tried.value;
  if (kind === 'skin') return CARD_SKINS[id].name;
  return kind === 'board' ? BOARD_SKINS[id].name : FOIL_EFFECTS[id].name;
});

const shownSkinId = computed(() =>
  tried.value?.kind === 'skin'
    ? tried.value.id
    : (deck.value.skinId ?? DEFAULT_CARD_SKIN.id)
);
const boardSkin = computed(() => getBoardSkin(builder.value.deck.boardSkinId));
const shownBoardId = computed(() =>
  tried.value?.kind === 'board' ? tried.value.id : (boardSkin.value?.id ?? null)
);
const shownFoilId = computed(() => {
  if (tried.value?.kind === 'foil') return tried.value.id;
  return targetCard.value ? effectOf(targetCard.value) : deckFoilId.value;
});
const sample = computed(() => {
  if (tab.value === 'foil') {
    const card = targetCard.value ?? foilCards.value[0];
    if (card) return { blueprint: card.blueprint, isFoil: true };
  }
  const { coverId } = deck.value;
  const isFoil = foilCards.value.some(card => card.blueprintId === coverId);
  return {
    blueprint: CARDS_DICTIONARY[coverId],
    isFoil: isFoil || tab.value === 'foil'
  };
});

const tabs = computed(() => [
  {
    id: 'cover' as const,
    label: 'Cover',
    value: CARDS_DICTIONARY[deck.value.coverId].name
  },
  {
    id: 'skin' as const,
    label: 'Card skin',
    value: getCardSkin(deck.value.skinId).name
  },
  {
    id: 'board' as const,
    label: 'Board',
    value: boardSkin.value?.name ?? 'Default'
  },
  {
    id: 'foil' as const,
    label: 'Foil effect',
    value: getFoilEffect(deckFoilId.value).name
  }
]);

// --- the deck and its card react to what changes them
const boxEl = useTemplateRef('boxEl');
const cardEl = useTemplateRef('cardEl');
const boardEl = useTemplateRef('boardEl');
const pop = (el: HTMLElement | null, colors = ['#ffffff', '#f0d29a']) => {
  if (!el || isMotionReduced.value) return;
  fx.value.burst({ ...centerOf(el), colors, count: 34, power: 1.4 });
  gsap.fromTo(
    el,
    { scale: 1.1, filter: 'brightness(1.8)' },
    {
      scale: 1,
      filter: 'brightness(1)',
      duration: 0.7,
      ease: 'elastic.out(1, 0.45)',
      // not all of them: the size of the card is an inline style too
      clearProps: 'transform,scale,filter'
    }
  );
};
const pickCover = (id: string) => {
  // the default cover is stored as none
  builder.value.setCover(id === defaultCover.value.id ? null : id);
  playSound('sfx_unit_deploy');
  pop(boxEl.value, ['#ffffff', deck.value.accent]);
};
const pickSkin = (id: CardSkinId) => {
  playSound('move-card');
  if (ownsCardSkin(id)) {
    tried.value = null;
    // the default skin is stored as none
    builder.value.setCardSkin(id === DEFAULT_CARD_SKIN.id ? null : id);
  } else tried.value = { kind: 'skin', id };
  pop(boxEl.value);
  pop(cardEl.value);
};
const pickBoard = (id: BoardSkinId | null) => {
  playSound('move-card');
  if (!id || ownsBoardSkin(id)) {
    tried.value = null;
    builder.value.setBoardSkin(id);
  } else tried.value = { kind: 'board', id };
  pop(boardEl.value);
};
const pickFoil = (id: FoilEffectId | null) => {
  playSound('sfx_loot_crate_card_reward_reveal_1');
  if (id && !ownsFoilEffect(id)) {
    tried.value = { kind: 'foil', id };
  } else {
    tried.value = null;
    if (targetCard.value) {
      builder.value.setCardFoilEffect(targetCard.value.meta.cardId, id);
    } else builder.value.setFoilEffect(id);
  }
  pop(cardEl.value, ['#ffffff', '#9ff5ff', '#ffd0f0', '#ffe9a8']);
};

const { add: addToast } = useToast();
const {
  prices,
  missingGems,
  confirming,
  isBuying,
  buy: purchase
} = useOfferPurchase(() => triedOffer.value);
const buyTried = async (price: OfferPrice) => {
  const item = tried.value;
  const offer = triedOffer.value;
  if (!item || !offer) return;
  if (!(await purchase(price))) return;
  const shown = boardEl.value ?? cardEl.value;
  if (!shown) return;
  fx.value.flow({
    from: centerOf(findWallet(price.currency)!),
    to: centerOf(shown),
    colors: price.colors,
    count: 50
  });
  shake(0.8);
  playSound('sfx_ui_booster_packexplode');
  // put on at once, unless something else is being tried by now
  if (tried.value === item) {
    if (item.kind === 'skin') pickSkin(item.id);
    else if (item.kind === 'board') pickBoard(item.id);
    else pickFoil(item.id);
  }
  addToast({ title: `${offer.name} is yours`, variant: 'success' });
};
</script>

<template>
  <div
    class="deck-look"
    role="dialog"
    aria-modal="true"
    :aria-label="`Look of ${deck.name}`"
    :style="{ '--accent': deck.accent }"
  >
    <div class="stage">
      <i class="halo" />
      <div v-if="tab === 'board'" ref="boardEl" class="board">
        <BoardPreview :skin-id="shownBoardId" />
      </div>
      <div ref="boxEl" class="box">
        <DeckBox
          :deck="{ ...deck, skinId: shownSkinId, problem: null }"
          :size="isCompact ? 2 : 3.2"
        />
      </div>
      <div
        v-if="tab !== 'board'"
        ref="cardEl"
        class="card"
        :style="{ '--pixel-scale': (isCompact ? 1.7 : 2.6) * scale }"
      >
        <BlueprintCard
          :blueprint="sample.blueprint"
          :card-skin-id="shownSkinId"
          :foil-effect-id="shownFoilId"
          v-bind="{ 'is-foil': sample.isFoil }"
        />
      </div>
    </div>

    <section class="panel">
      <i class="px-frame px-cut" />
      <h2>{{ deck.name }}</h2>
      <div class="tabs">
        <button
          v-for="item in tabs"
          :key="item.id"
          :aria-pressed="tab === item.id"
          @click="tab = item.id"
        >
          <strong>{{ item.label }}</strong>
          <small>{{ item.value }}</small>
        </button>
      </div>

      <div :key="tab" class="options scroll">
        <template v-if="tab === 'cover'">
          <input
            v-model="coverSearch"
            class="field cover-search"
            type="search"
            placeholder="Search your minions"
            aria-label="Search your minions"
          />
          <p v-if="!covers.length" class="hint">
            None of your minions has this name.
          </p>
          <ul class="covers">
            <li v-for="card in covers" :key="card.id">
              <button
                :aria-pressed="deck.coverId === card.id"
                @click="pickCover(card.id)"
              >
                <CardStrip :card="card" :size="2" class="art" />
                {{ card.name }}
                <small v-if="card.id === defaultCover.id">Default</small>
              </button>
            </li>
          </ul>
        </template>

        <ul
          v-else-if="tab === 'skin'"
          class="cards"
          :style="{ '--pixel-scale': 1.6 * scale }"
        >
          <li v-for="skin in CARD_SKINS" :key="skin.id">
            <button
              :aria-pressed="shownSkinId === skin.id"
              @click="pickSkin(skin.id)"
            >
              <BlueprintCard
                :blueprint="sample.blueprint"
                :card-skin-id="skin.id"
                :is-tilt-enabled="false"
              />
              <span>
                <span v-if="!ownsCardSkin(skin.id)" class="i-mdi-lock" />
                {{ skin.name }}
              </span>
            </button>
          </li>
        </ul>

        <ul v-else-if="tab === 'board'" class="boards">
          <li v-for="board in boardOptions" :key="board.id ?? 'default'">
            <button
              :aria-pressed="shownBoardId === board.id"
              @click="pickBoard(board.id)"
            >
              <BoardPreview :skin-id="board.id" />
              <span>
                <span
                  v-if="board.id && !ownsBoardSkin(board.id)"
                  class="i-mdi-lock"
                />
                {{ board.name }}
              </span>
            </button>
          </li>
        </ul>

        <template v-else>
          <p v-if="!foilCards.length" class="hint">
            This deck has no foil cards yet. The effect shows on the ones you
            add.
          </p>
          <template v-else>
            <h3>Change the effect of</h3>
            <div class="targets">
              <button :aria-pressed="!targetCard" @click="target = null">
                <Icon
                  :icon="FOIL_EFFECT_DISPLAY[deckFoilId].icon"
                  :style="{ color: FOIL_EFFECT_DISPLAY[deckFoilId].color }"
                />
                The whole deck
              </button>
              <button
                v-for="card in foilCards"
                :key="card.meta.cardId"
                :aria-pressed="targetCard?.meta.cardId === card.meta.cardId"
                @click="target = card.meta.cardId"
              >
                <Icon
                  :icon="FOIL_EFFECT_DISPLAY[effectOf(card)].icon"
                  :style="{ color: FOIL_EFFECT_DISPLAY[effectOf(card)].color }"
                  :class="{ 'is-inherited': !card.meta.foilEffectId }"
                />
                {{ card.blueprint.name }}
              </button>
            </div>
          </template>
          <ul class="cards" :style="{ '--pixel-scale': 0.95 * scale }">
            <li v-for="option in foilOptions" :key="option.id ?? 'deck'">
              <button
                :aria-pressed="
                  tried ? tried.id === option.id : selectedFoilId === option.id
                "
                @click="pickFoil(option.id)"
              >
                <BlueprintCard
                  :blueprint="sample.blueprint"
                  :card-skin-id="shownSkinId"
                  :foil-effect-id="option.effectId"
                  :is-tilt-enabled="false"
                  v-bind="{ 'is-foil': true }"
                />
                <span>
                  <span
                    v-if="option.id && !ownsFoilEffect(option.id)"
                    class="i-mdi-lock"
                  />
                  {{ option.name }}
                </span>
              </button>
            </li>
          </ul>
        </template>
      </div>

      <footer>
        <template v-if="tried">
          <p>
            You’re trying on {{ triedName }}
            <small v-if="!triedOffer">It isn’t sold at the moment.</small>
            <RouterLink
              v-else-if="missingGems"
              class="link"
              :to="{
                name: 'ClientV2Shop',
                query: { category: SHOP_GEMS_CATEGORY }
              }"
            >
              Get gems
            </RouterLink>
          </p>
          <button
            v-for="price in prices"
            :key="price.currency"
            class="price px-cut"
            :class="{
              'is-gold': price.name === 'gold',
              'is-short': price.shortfall
            }"
            :disabled="isBuying"
            @click="buyTried(price)"
          >
            {{ confirming === price.currency ? 'Confirm' : 'Buy for' }}
            <img :src="assets[price.icon].path" :alt="price.name" />
            {{ price.amount.toLocaleString('en') }}
          </button>
        </template>
        <button class="done px-cut" @click="emit('close')">Done</button>
      </footer>
    </section>
  </div>
</template>

<style scoped lang="postcss">
.deck-look {
  position: absolute;
  inset: 0;
  z-index: 41;
  display: grid;
  grid-template-columns: 1fr 50rem;
  gap: 2rem;
  padding: 7.5rem 3rem 2.75rem;
  background: radial-gradient(
    at 32% 50%,
    rgb(from var(--raised) r g b / 0.96),
    rgb(from var(--ink) r g b / 0.98) 70%
  );
}
.stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3.5rem;
  animation: v2-in 0.7s var(--spring);
  --from: -5rem 0;
}
.halo {
  position: absolute;
  width: 62rem;
  height: 44rem;
  background: radial-gradient(
    closest-side,
    color-mix(in srgb, var(--accent) 30%, #0000),
    #0000
  );
}
.box,
.card {
  position: relative;
  filter: drop-shadow(0 1.6rem 1.6rem rgb(from var(--ink) r g b / 0.8));
}
/* under the deck, like in a game */
.board {
  position: absolute;
  width: min(100%, 60rem);
  outline: 0.25rem solid var(--bronze);
  box-shadow: 0 1.6rem 2rem rgb(from var(--ink) r g b / 0.8);
}

.panel {
  position: relative;
  isolation: isolate;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 1.6rem 1.8rem 1.5rem;
  animation: v2-in 0.7s var(--spring) 0.05s backwards;
  --from: 5rem 0;
}
h2 {
  font-size: 2.8rem;
}
.tabs {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.6rem;
  margin: 1.2rem 0 0.4rem;
  button {
    min-width: 0;
    padding: 0.7rem 1rem 0.8rem;
    background: var(--sunk);
    box-shadow: inset 0 -0.2rem 0 var(--line);
    transition: translate 0.4s var(--spring);
    &:hover {
      background: var(--raised);
      translate: 0 -0.15rem;
    }
    &[aria-pressed='true'] {
      background: var(--raised);
      box-shadow: inset 0 -0.2rem 0 var(--cyan);
    }
  }
  strong {
    display: block;
    font: 700 1.5rem/1.1 var(--display);
  }
  small {
    display: block;
    overflow: hidden;
    font-size: 1.05rem;
    color: var(--gold);
    white-space: nowrap;
    text-overflow: ellipsis;
  }
}
.options {
  flex: 1;
  min-height: 0;
  margin-inline: -0.6rem;
  padding: 1rem 0.6rem;
  ul {
    padding: 0;
    list-style: none;
  }
}
.hint {
  padding: 0.6rem 0 1.4rem;
  font-size: 1.2rem;
  color: var(--soft);
}
h3 {
  margin-bottom: 0.7rem;
  font:
    400 1.1rem/1.2 'Lato',
    sans-serif;
  color: var(--soft);
}

.cover-search {
  height: 3.2rem;
  margin-bottom: 1rem;
  font-size: 1.1rem;
}
.covers {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(10.5rem, 1fr));
  gap: 0.7rem;
  button {
    display: grid;
    align-content: start;
    gap: 0.4rem;
    width: 100%;
    height: 100%;
    padding: 0.6rem 0.5rem 0.7rem;
    font-size: 1.05rem;
    font-weight: 700;
    line-height: 1.2;
    text-align: center;
    background: var(--sunk);
    box-shadow: inset 0 0 0 0.16rem #0000;
    &:hover {
      background: var(--raised);
      .art {
        scale: 1.12;
      }
    }
    &[aria-pressed='true'] {
      background: var(--raised);
      box-shadow: inset 0 0 0 0.16rem var(--cyan);
    }
  }
  small {
    font-weight: 400;
    color: var(--gold);
  }
  .art {
    height: 7.4rem;
    transition: scale 0.45s var(--spring);
  }
}

.cards {
  display: flex;
  flex-wrap: wrap;
  gap: 1.3rem 0.8rem;
  button {
    display: grid;
    justify-items: center;
    gap: 0.6rem;
    font-size: 1.1rem;
    font-weight: 700;
    text-align: center;
    transition: translate 0.45s var(--spring);
    > :first-child {
      transition: filter 0.2s;
    }
    > span {
      display: flex;
      align-items: center;
      gap: 0.35rem;
    }
    &:hover {
      translate: 0 -0.4rem;
    }
    &[aria-pressed='true'] {
      color: var(--cyan);
      > :first-child {
        filter: drop-shadow(0 0 0.16rem var(--cyan))
          drop-shadow(0 0 0.7rem var(--cyan));
      }
    }
  }
}

.boards {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1.3rem 1rem;
  button {
    display: grid;
    gap: 0.6rem;
    width: 100%;
    font-size: 1.1rem;
    font-weight: 700;
    text-align: center;
    transition: translate 0.45s var(--spring);
    > :first-child {
      outline: 0.16rem solid rgb(from var(--line) r g b / 0.5);
    }
    > span {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.35rem;
    }
    &:hover {
      translate: 0 -0.3rem;
    }
    &[aria-pressed='true'] {
      color: var(--cyan);
      > :first-child {
        outline-color: var(--cyan);
        box-shadow: 0 0 0.9rem var(--cyan);
      }
    }
  }
}

.targets {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 1.8rem;
  button {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.55rem 0.9rem;
    font-size: 1.1rem;
    font-weight: 700;
    background: var(--sunk);
    box-shadow: inset 0 0 0 0.12rem #0000;
    &:hover {
      background: var(--raised);
    }
    &[aria-pressed='true'] {
      background: var(--raised);
      box-shadow: inset 0 0 0 0.12rem var(--cyan);
    }
  }
  svg {
    font-size: 1.35rem;
    /* the effect of the deck, not one of its own */
    &.is-inherited {
      opacity: 0.4;
    }
  }
}

footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.8rem;
  padding-top: 1.2rem;
  border-top: 0.1rem solid #ffffff24;
  p {
    margin-right: auto;
    font-size: 1.15rem;
    color: var(--gold);
    :is(small, a) {
      display: block;
      font-size: 1.05rem;
    }
    small {
      color: var(--soft);
    }
  }
}
.price,
.done {
  height: 3.8rem;
  transition: scale 0.45s var(--spring);
  &:hover {
    scale: 1.05;
  }
  &:active {
    scale: 0.96;
  }
}
.price {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding-inline: 1.3rem;
  font-size: 1.25rem;
  font-weight: 900;
  background: linear-gradient(#ff9fd0, #d63f8d 50%, #b42873 52%, #c93882);
  img {
    height: 1.9rem;
  }
  &.is-gold {
    color: #2b1a05;
    background: linear-gradient(#ffeeb5, #eebb52 50%, #d6993a 52%, #e4ab49);
  }
  &.is-short {
    filter: saturate(0.3) brightness(0.75);
  }
}
.done {
  min-width: 11rem;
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
}

.is-compact .deck-look {
  grid-template-columns: 1fr 48rem;
  gap: 1rem;
  padding: 6.2rem 3rem 1.2rem;
  .stage {
    gap: 1.5rem;
  }
  .panel {
    padding: 1rem 1.4rem;
  }
  h2 {
    font-size: 2rem;
  }
  .tabs {
    margin-top: 0.7rem;
  }
  footer {
    padding-top: 0.8rem;
  }
}
</style>
