import type { InjectionKey } from 'vue';
import gsap from 'gsap';
import { COSMETIC_KINDS } from '@game/api';
import {
  StorageSerializers,
  useLocalStorage,
  usePreferredReducedMotion,
  useWindowSize
} from '@vueuse/core';
import { clamp } from '@game/shared';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import { useUserSettings } from '@/shared/composables/useUserSettings';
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
  PLAYER,
  skinOfferId,
  type GiftContent,
  type ModeId,
  type Offer
} from './prototypeData';
import { createLobbies } from './prototypeLobbies';
import { createBattle, type Duel, type EndingId } from './prototypeBattle';
import { createSetup } from './prototypeSetup';
import { createSocial } from './prototypeSocial';

export type Section =
  | 'home'
  | 'collection'
  | 'shop'
  | 'learn'
  | 'gifts'
  | 'lobbies'
  | 'setup'
  | 'packs'
  | 'profile';
/** the panels that open under the icons of the top bar */
export type Drawer = 'friends' | 'settings';
export type MatchStatus = 'idle' | 'searching' | 'found' | 'over';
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
/** how long the made-up game between two AIs lasts */
const AI_TURNS = 8;
const AI_TURN_MS = 750;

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
  const drawer = ref<Drawer | null>(null);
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

  // --- settings
  const { settings } = useUserSettings();
  // kept on this device: the ones of a logged in player are not touched
  const savedVolume = useLocalStorage<number | null>('prototype-volume', null, {
    serializer: StorageSerializers.number
  });
  watchEffect(() => {
    if (savedVolume.value === null) return;
    settings.value.sound.sfxVolume = [savedVolume.value];
  });
  const volume = computed({
    get: () => settings.value.sound.sfxVolume[0],
    set: value => {
      savedVolume.value = value;
    }
  });
  const preferences = useLocalStorage('prototype-settings', {
    ...settings.value.gameplay,
    ...settings.value.privacy
  });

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
    trail.value = [];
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
  const toggleDrawer = (name: Drawer) => {
    drawer.value = drawer.value === name ? null : name;
    playSound(
      drawer.value
        ? 'sfx_ui_modalwindow_swoosh_enter'
        : 'sfx_ui_modalwindow_swoosh_exit'
    );
  };

  // --- profiles lead to other profiles: the way back is remembered
  type Stop = { section: Section; name: string };
  const trail = ref<Stop[]>([]);
  const profileName = ref(PLAYER.name);
  const openProfile = (name: string) => {
    drawer.value = null;
    const from = { section: section.value, name: profileName.value };
    const isSame = from.section === 'profile' && from.name === name;
    goTo('profile');
    if (isSame) return;
    trail.value.push(from);
    profileName.value = name;
  };
  const goBack = () => {
    const last = trail.value.pop();
    if (!last) return;
    if (last.section === 'profile') profileName.value = last.name;
    else goTo(last.section);
  };
  const toggleModes = (isOpen = !isChoosingMode.value) => {
    if (isChoosingMode.value === isOpen) return;
    isChoosingMode.value = isOpen;
    swoosh.value?.play();
  };

  const chooseDeck = (id: string) => {
    deckId.value = id;
  };
  const selectDeck = (index: number) => {
    const { length } = decks.value;
    chooseDeck(decks.value[(index + length) % length].id);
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
  /** the seconds spent in the queue, or the turns two AIs have played */
  const progress = ref(0);
  let searchInterval: ReturnType<typeof setInterval> | undefined;
  const duel = ref<Duel | null>(null);
  const battle = createBattle({
    decks,
    deck,
    wallet,
    isFriend: name => !!social.friendNamed(name)
  });
  const findMatch = () => {
    clearInterval(searchInterval);
    isChoosingMode.value = false;
    battle.meet(duel.value ?? undefined);
    matchStatus.value = 'found';
  };
  const lobbies = createLobbies({
    isDeckReady: () => !deck.value.missing,
    onStart: players => {
      duel.value = { ...players, kind: 'lobby' };
      findMatch();
    }
  });
  const setup = createSetup({ decks, deck, chooseDeck });
  // another way to play was chosen over the lobbies or the two decks
  watch(mode, ({ id, sides }) => {
    if (
      (section.value === 'lobbies' && id !== 'lobby') ||
      (section.value === 'setup' && !sides)
    ) {
      section.value = 'home';
    }
  });
  // a lobby can also be entered from the challenge of a friend, whatever Play starts
  const playColors = computed(
    () =>
      (lobbies.joined.value
        ? MODES.find(({ id }) => id === 'lobby')!
        : mode.value
      ).colors
  );
  const cancelSearch = () => {
    clearInterval(searchInterval);
    matchStatus.value = 'idle';
    // the game of a lobby is over, not the one that was only watched from elsewhere
    if (lobbies.joined.value?.status === 'ongoing') lobbies.leave();
    duel.value = null;
    battle.clear();
  };
  const endGame = (ending?: EndingId) => {
    battle.end(ending);
    matchStatus.value = 'over';
  };
  /** the same players once more, or the next opponent */
  const playAgain = () => {
    const isMatchmaking = battle.matchup.value?.kind === 'matchmaking';
    if (!isMatchmaking) {
      if (duel.value?.starter !== undefined) {
        duel.value.starter = setup.drawStarter('random');
      }
      findMatch();
      return;
    }
    cancelSearch();
    goTo('home');
    play();
  };
  const waitForMatch = (steps: number, stepMs: number) => {
    isChoosingMode.value = false;
    matchStatus.value = 'searching';
    progress.value = 0;
    searchInterval = setInterval(() => {
      progress.value++;
      if (progress.value >= steps) findMatch();
    }, stepMs);
  };
  const play = () => {
    if (mode.value.id === 'lobby' || lobbies.joined.value) {
      goTo('lobbies');
      return;
    }
    if (mode.value.sides) {
      goTo('setup');
      return;
    }
    if (deck.value.missing) {
      playSound('sfx_ui_error');
      toast(`${deck.value.name}: ${deck.value.missing.toLowerCase()}`);
      return;
    }
    waitForMatch(SEARCH_SECONDS, 1000);
  };
  /** starts the game with the two decks that were chosen */
  const startSetup = () => {
    const { id, sides } = mode.value;
    if (!sides || !setup.isReady.value) return false;
    const isWatched = id === 'watch';
    // the choice is only given against the AI
    const order =
      id === 'solo'
        ? setup.turnOrder.value
        : id === 'sandbox'
          ? 'first'
          : 'random';
    duel.value = {
      kind: id === 'solo' || id === 'sandbox' ? id : 'watch',
      left: id === 'solo' ? PLAYER.name : sides[0],
      right: sides[1],
      isWatched,
      decks: setup.picked.value,
      starter: setup.drawStarter(order)
    };
    // the AIs play their whole game first, then it is shown
    if (isWatched) waitForMatch(AI_TURNS, AI_TURN_MS);
    else findMatch();
    return true;
  };
  onScopeDispose(() => clearInterval(searchInterval));

  // --- the other players
  const isBusy = computed(
    () => matchStatus.value !== 'idle' || !!lobbies.joined.value
  );
  /** a game of others, or one that is over */
  const watchGame = (
    left: string,
    right: string,
    factions?: Duel['factions']
  ) => {
    if (isBusy.value) return;
    drawer.value = null;
    duel.value = { kind: 'replay', left, right, isWatched: true, factions };
    findMatch();
  };
  const social = createSocial({
    isBusy,
    isListOpen: computed(() => drawer.value === 'friends'),
    notify: toast,
    playSound,
    onDuel: (friend, isMine) => {
      drawer.value = null;
      lobbies.openPrivate(friend, isMine);
      goTo('lobbies');
    }
  });
  const openChat = (name: string) => {
    social.chatName.value = name;
    drawer.value = 'friends';
  };

  return {
    scale,
    isCompact,
    isMotionReduced,
    section,
    goTo,
    isChoosingMode,
    toggleModes,
    drawer,
    toggleDrawer,
    volume,
    preferences,
    profileName,
    openProfile,
    trail,
    goBack,
    social,
    openChat,
    isBusy,
    watchGame,
    collectionFilter,
    collection,
    inspected,
    inspect,
    offerId,
    openOffer,
    deck,
    deckIndex,
    selectDeck,
    chooseDeck,
    mode,
    modeId,
    playColors,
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
    setup,
    startSetup,
    duel,
    battle,
    endGame,
    playAgain,
    matchStatus,
    progress,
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
