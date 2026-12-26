import type { InjectionKey } from 'vue';
import gsap from 'gsap';
import { COSMETIC_KINDS } from '@game/api';
import {
  useLocalStorage,
  usePreferredReducedMotion,
  useWindowSize
} from '@vueuse/core';
import { clamp } from '@game/shared';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import {
  usePlaySound,
  useSoundEffect
} from '@/shared/composables/useSoundEffect';
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import {
  createCollection,
  OWNED_FOILS,
  OWNED_SKINS
} from './prototypeCollection';
import {
  foilOfferId,
  GIFTS,
  MODES,
  OFFERS,
  skinOfferId,
  type GiftContent,
  type ModeId,
  type Offer
} from './prototypeData';
import { createLobbies } from './prototypeLobbies';

export type Section =
  | 'home'
  | 'collection'
  | 'shop'
  | 'learn'
  | 'gifts'
  | 'lobbies';
export type MatchStatus = 'idle' | 'searching' | 'found';
export type Point = { x: number; y: number };

export type BurstOptions = Point & {
  colors: string[];
  count?: number;
  power?: number;
  /** 0 to spread all around, 1 to only go up */
  lift?: number;
};
export type FlowOptions = {
  from: Point;
  to: Point;
  colors: string[];
  count?: number;
};
/** filled in by the canvas once it is mounted */
export type Fx = {
  burst: (options: BurstOptions) => void;
  flow: (options: FlowOptions) => void;
  gust: (power: number) => void;
};

/** the size the screens are designed for: everything scales with the window from there */
const DESIGN = { width: 1920, height: 1080 };
const SEARCH_SECONDS = 5;

export const centerOf = (el: Element): Point => {
  const rect = el.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
};

const createPrototype = () => {
  const { width, height } = useWindowSize();
  const scale = computed(() =>
    clamp(
      Math.min(width.value / DESIGN.width, height.value / DESIGN.height),
      0.5,
      2
    )
  );
  // phones: the text can't shrink as much as the window, so less fits on a screen
  const isCompact = computed(() => height.value / scale.value < 950);

  // the whole client is laid out in rem: one font size scales it like a game screen
  const root = document.documentElement;
  watchEffect(() => {
    root.style.fontSize = `${16 * scale.value}px`;
  });
  onScopeDispose(() => {
    root.style.fontSize = '';
  });

  const reducedMotion = usePreferredReducedMotion();
  const isMotionReduced = computed(() => reducedMotion.value === 'reduce');

  // --- navigation
  const section = ref<Section>('home');
  const isChoosingMode = ref(false);
  const isFriendsOpen = ref(false);
  const collectionFilter = ref<'all' | 'new'>('all');
  /** the card seen up close in the collection */
  const inspected = shallowRef<{
    card: CardBlueprint;
    isFoil: boolean;
  } | null>(null);
  const offerId = ref(OFFERS[0].id);

  // --- what the player owns
  const wallet = reactive({ gold: 1060, gems: 1250, shards: 840 });
  const packs = ref(21);
  const collection = createCollection(wallet);

  // --- what Play starts
  const { decks } = collection;
  const deckId = ref(decks.value[0].id);
  // a deleted deck leaves its place to the first one
  const deckIndex = computed(() =>
    Math.max(
      0,
      decks.value.findIndex(({ id }) => id === deckId.value)
    )
  );
  const deck = computed(() => decks.value[deckIndex.value]);
  // Play starts what it started last time
  const modeId = useLocalStorage<ModeId>('prototype-mode', 'matchmaking');
  const mode = computed(
    () => MODES.find(({ id }) => id === modeId.value) ?? MODES[0]
  );

  // --- sounds
  const playSound = usePlaySound();
  const hover = useSoundEffect('card-hover', {
    volume: 0.35,
    throttle: 50,
    rateVariance: 0.06
  });
  const press = useSoundEffect('select', { volume: 0.7 });
  const swoosh = useSoundEffect('sfx_ui_panel_swoosh_enter', { volume: 0.6 });

  // --- effects
  const fx = shallowRef<Fx>({ burst() {}, flow() {}, gust() {} });
  const stage = shallowRef<HTMLElement | null>(null);
  const shake = (power = 1) => {
    if (!stage.value || isMotionReduced.value) return;
    gsap.killTweensOf(stage.value, 'x,y');
    gsap.fromTo(
      stage.value,
      { x: () => gsap.utils.random(-6, 6) * power, y: 9 * power },
      {
        x: 0,
        y: 0,
        duration: 0.55,
        ease: 'elastic.out(1.4, 0.18)',
        clearProps: 'transform'
      }
    );
  };

  const goTo = (next: Section) => {
    isChoosingMode.value = false;
    if (section.value === next) return;
    section.value = next;
    collection.stopEditing();
    collection.closeLook();
    swoosh.value?.play();
  };
  const openOffer = (id: string) => {
    offerId.value = id;
    goTo('shop');
  };
  const inspect = (card: CardBlueprint, isFoil = false) => {
    inspected.value = { card, isFoil };
    playSound('sfx_ui_modalwindow_swoosh_enter');
    goTo('collection');
  };
  const toggleModes = (isOpen = !isChoosingMode.value) => {
    if (isChoosingMode.value === isOpen) return;
    isChoosingMode.value = isOpen;
    swoosh.value?.play();
  };

  const selectDeck = (index: number) => {
    const { length } = decks.value;
    deckId.value = decks.value[(index + length) % length].id;
  };

  // --- toasts
  const toasts = ref<{ id: number; text: string }[]>([]);
  let nextToastId = 0;
  const toast = (text: string) => {
    const id = nextToastId++;
    toasts.value.push({ id, text });
    setTimeout(() => {
      toasts.value = toasts.value.filter(t => t.id !== id);
    }, 2600);
  };

  // --- shop
  const bought = reactive(
    new Set([...OWNED_SKINS.map(skinOfferId), ...OWNED_FOILS.map(foilOfferId)])
  );
  const buy = (offer: Offer, currency: 'gold' | 'gems') => {
    const price = offer[currency];
    if (price === undefined || wallet[currency] < price) return false;
    wallet[currency] -= price;
    if (offer.isUnique) bought.add(offer.id);
    for (const reward of offer.contents) {
      if (reward.type === 'boosterPack') packs.value += reward.quantity;
      else if (reward.type === 'currency') wallet.shards += reward.amount;
      else if (reward.kind === COSMETIC_KINDS.CARD_SKIN) {
        collection.skins.add(reward.itemId);
      } else collection.foils.add(reward.itemId);
    }
    return true;
  };

  // --- gifts
  const gifts = reactive(structuredClone(GIFTS));
  const giftsToOpen = computed(() => gifts.filter(gift => !gift.isOpened));
  const receive = (content: GiftContent) => {
    if (content.kind === 'deck') collection.receiveDeck(content.deckId);
    else if (content.kind === 'card') {
      const { blueprintId, isFoil, amount } = content;
      collection.receiveCards(blueprintId, isFoil, amount);
    } else wallet[content.kind] += content.amount;
  };

  // --- matchmaking
  const matchStatus = ref<MatchStatus>('idle');
  const searchSeconds = ref(0);
  let searchInterval: ReturnType<typeof setInterval> | undefined;
  /** who fights, when it is not up to the mode: a lobby knows its players */
  const duel = ref<{ left: string; right: string; isWatched: boolean } | null>(
    null
  );
  const lobbies = createLobbies({
    isDeckReady: () => !deck.value.missing,
    onStart: players => {
      duel.value = players;
      isChoosingMode.value = false;
      matchStatus.value = 'found';
    }
  });
  // another way to play was chosen over the lobbies
  watch(modeId, id => {
    if (id !== 'lobby' && section.value === 'lobbies') section.value = 'home';
  });
  const cancelSearch = () => {
    clearInterval(searchInterval);
    matchStatus.value = 'idle';
    if (duel.value) lobbies.leave();
    duel.value = null;
  };
  const findMatch = () => {
    clearInterval(searchInterval);
    isChoosingMode.value = false;
    matchStatus.value = 'found';
  };
  const play = () => {
    if (mode.value.id === 'lobby' || lobbies.joined.value) {
      goTo('lobbies');
      return;
    }
    if (deck.value.missing) {
      playSound('sfx_ui_error');
      toast(`${deck.value.name}: ${deck.value.missing.toLowerCase()}`);
      return;
    }
    if (mode.value.id !== 'matchmaking') return findMatch();
    isChoosingMode.value = false;
    matchStatus.value = 'searching';
    searchSeconds.value = 0;
    searchInterval = setInterval(() => {
      searchSeconds.value++;
      if (searchSeconds.value >= SEARCH_SECONDS) findMatch();
    }, 1000);
  };
  onScopeDispose(() => clearInterval(searchInterval));

  return {
    scale,
    isCompact,
    isMotionReduced,
    section,
    goTo,
    isChoosingMode,
    toggleModes,
    isFriendsOpen,
    collectionFilter,
    collection,
    inspected,
    inspect,
    offerId,
    openOffer,
    deck,
    deckIndex,
    selectDeck,
    mode,
    modeId,
    playSound,
    hover: () => hover.value?.play(),
    press: () => press.value?.play(),
    fx,
    stage,
    shake,
    toasts,
    toast,
    wallet,
    packs,
    bought,
    buy,
    gifts,
    giftsToOpen,
    receive,
    lobbies,
    duel,
    matchStatus,
    searchSeconds,
    play,
    cancelSearch
  };
};

export type Prototype = ReturnType<typeof createPrototype>;
const PROTOTYPE_KEY = Symbol('client_prototype') as InjectionKey<Prototype>;

export const providePrototype = () => {
  const prototype = createPrototype();
  provide(PROTOTYPE_KEY, prototype);
  return prototype;
};
export const usePrototype = () => useSafeInject(PROTOTYPE_KEY);
