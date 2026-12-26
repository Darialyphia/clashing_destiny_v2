<script setup lang="ts">
import gsap from 'gsap';
import { uniqBy } from 'lodash-es';
import { onKeyStroke } from '@vueuse/core';
import { Icon } from '@iconify/vue';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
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
import { getDeckCover } from '@/card/deck-cover';
import { FOIL_EFFECT_DISPLAY } from '@/card/foil-effect-display';
import CardStrip from './CardStrip.vue';
import DeckBox from './DeckBox.vue';
import { foilOfferId, OFFERS, skinOfferId } from './prototypeData';
import { centerOf, usePrototype } from './usePrototype';

/** The look of a deck: its cover, its card skin, and the effect of its foil cards, together or one by one. */
const { deckId, cardId } = defineProps<{
  deckId: string;
  /** opened for this foil card */
  cardId: string | null;
}>();
const emit = defineEmits<{ close: [] }>();

const {
  scale,
  isCompact,
  collection,
  buy,
  fx,
  shake,
  playSound,
  toast,
  isMotionReduced
} = usePrototype();
const { builder, skins, foils } = collection;
const deck = computed(
  () => collection.decks.value.find(({ id }) => id === deckId)!
);
const cards = computed(() => builder.value.mainDeckCards);

onKeyStroke('Escape', event => {
  event.stopImmediatePropagation();
  emit('close');
});

type Tab = 'cover' | 'skin' | 'foil';
const tab = ref<Tab>(cardId ? 'foil' : 'cover');

// --- cover
const minions = computed(() =>
  // a foil and a regular copy of a card show the same sprite
  uniqBy(cards.value, card => card.blueprintId).filter(
    ({ blueprint }) => blueprint.kind === CARD_KINDS.MINION
  )
);
const automaticCover = computed(() => getDeckCover(minions.value, null));
const pickedCoverId = computed(() => {
  const id = builder.value.deck.coverBlueprintId;
  return minions.value.some(card => card.blueprintId === id) ? id : null;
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

// --- what isn't owned can be tried on, and bought from here
const tried = ref<
  { kind: 'skin'; id: CardSkinId } | { kind: 'foil'; id: FoilEffectId } | null
>(null);
watch([tab, target], () => {
  tried.value = null;
});
const triedOffer = computed(() => {
  if (!tried.value) return null;
  const { kind, id } = tried.value;
  const offerId = kind === 'skin' ? skinOfferId(id) : foilOfferId(id);
  return OFFERS.find(offer => offer.id === offerId) ?? null;
});

const shownSkinId = computed(() =>
  tried.value?.kind === 'skin' ? tried.value.id : deck.value.skinId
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
    value: pickedCoverId.value
      ? CARDS_DICTIONARY[pickedCoverId.value].name
      : 'Automatic'
  },
  {
    id: 'skin' as const,
    label: 'Card skin',
    value: getCardSkin(deck.value.skinId).name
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
const pickCover = (id: string | null) => {
  builder.value.setCover(id);
  playSound('sfx_unit_deploy');
  pop(boxEl.value, ['#ffffff', deck.value.accent]);
};
const pickSkin = (id: CardSkinId) => {
  playSound('move-card');
  if (skins.has(id)) {
    tried.value = null;
    // the default skin is stored as none
    builder.value.setCardSkin(id === DEFAULT_CARD_SKIN.id ? null : id);
  } else tried.value = { kind: 'skin', id };
  pop(boxEl.value);
  pop(cardEl.value);
};
const pickFoil = (id: FoilEffectId | null) => {
  playSound('sfx_loot_crate_card_reward_reveal_1');
  if (id && !foils.has(id)) {
    tried.value = { kind: 'foil', id };
  } else {
    tried.value = null;
    if (targetCard.value) {
      builder.value.setCardFoilEffect(targetCard.value.meta.cardId, id);
    } else builder.value.setFoilEffect(id);
  }
  pop(cardEl.value, ['#ffffff', '#9ff5ff', '#ffd0f0', '#ffe9a8']);
};

const CURRENCY_COLORS = {
  gold: ['#ffe28a', '#f0b63c', '#fff6cf'],
  gems: ['#ff9fd2', '#d93a8a', '#ffe3f1']
};
const buyTried = (currency: 'gold' | 'gems') => {
  const item = tried.value;
  const offer = triedOffer.value;
  if (!item || !offer) return;
  if (!buy(offer, currency)) {
    playSound('sfx_ui_error');
    toast(`Not enough ${currency}`);
    return;
  }
  fx.value.flow({
    from: centerOf(document.querySelector(`#proto-${currency}`)!),
    to: centerOf(cardEl.value!),
    colors: CURRENCY_COLORS[currency],
    count: 50
  });
  shake(0.8);
  playSound('sfx_ui_booster_packexplode');
  if (item.kind === 'skin') pickSkin(item.id);
  else pickFoil(item.id);
  toast(`${offer.name} is yours`);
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
      <div ref="boxEl" class="box">
        <DeckBox
          :deck="{ ...deck, skinId: shownSkinId, missing: null }"
          :size="isCompact ? 2 : 3.2"
        />
      </div>
      <div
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
        <p v-if="tab === 'cover' && !minions.length" class="hint">
          Add a minion to this deck to put it on the cover.
        </p>
        <ul v-else-if="tab === 'cover'" class="covers">
          <li v-if="automaticCover">
            <button :aria-pressed="!pickedCoverId" @click="pickCover(null)">
              <CardStrip
                :card="automaticCover.blueprint"
                :size="2"
                class="art"
              />
              Most expensive minion
            </button>
          </li>
          <li v-for="card in minions" :key="card.blueprintId">
            <button
              :aria-pressed="pickedCoverId === card.blueprintId"
              @click="pickCover(card.blueprintId)"
            >
              <CardStrip :card="card.blueprint" :size="2" class="art" />
              {{ card.blueprint.name }}
            </button>
          </li>
        </ul>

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
                <span v-if="!skins.has(skin.id)" class="i-mdi-lock" />
                {{ skin.name }}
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
                    v-if="option.id && !foils.has(option.id)"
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
        <template v-if="triedOffer">
          <p>You’re trying on {{ triedOffer.name }}</p>
          <button
            v-if="triedOffer.gold"
            class="price is-gold px-cut"
            @click="buyTried('gold')"
          >
            Buy for
            <img :src="assets['icons/currency-gold'].path" alt="gold" />
            {{ triedOffer.gold }}
          </button>
          <button
            v-if="triedOffer.gems"
            class="price px-cut"
            @click="buyTried('gems')"
          >
            Buy for
            <img :src="assets['icons/currency-gem'].path" alt="gems" />
            {{ triedOffer.gems }}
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
  animation: proto-in 0.7s var(--spring);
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

.panel {
  position: relative;
  isolation: isolate;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 1.6rem 1.8rem 1.5rem;
  animation: proto-in 0.7s var(--spring) 0.05s backwards;
  --from: 5rem 0;
}
h2 {
  font-size: 2.8rem;
}
.tabs {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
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
