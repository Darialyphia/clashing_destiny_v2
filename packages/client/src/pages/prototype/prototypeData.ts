import { CURRENCY_TYPES, SHOP_CATEGORIES } from '@game/api';
import {
  shopCatalog,
  type ShopReward
} from '@game/api/src/convex/shop/catalog';

// Everything the prototype shows without a backend: modes and friends are made up, the offers, cards, sprites,
// sounds and mission names are the real ones. The player's cards and decks are in prototypeCollection.ts.

export type ModeId = 'matchmaking' | 'lobby' | 'solo' | 'sandbox' | 'watch';

export type Mode = {
  id: ModeId;
  name: string;
  cta: string;
  /** what the big Play button is made of: its lit part, then the one in the shade */
  colors: [string, string];
  description: string;
  background: string;
  focus: string;
  left: string;
  right: string;
  /** who fights, in the modes where the player chooses both decks */
  sides?: [string, string];
};

export const MODES: Mode[] = [
  {
    id: 'matchmaking',
    name: 'Matchmaking',
    cta: 'Play',
    colors: ['#38d3ea', '#1498c4'],
    description: 'Queue up against players of similar skill level.',
    background: 'backgrounds/ranked',
    focus: '62%',
    left: 'argeon-highmane',
    right: 'lilithe-blightchaser'
  },
  {
    id: 'solo',
    name: 'Singleplayer',
    cta: 'Play',
    colors: ['#ffad3b', '#dc6a18'],
    description: 'Face an AI opponent, with the decks of your choice.',
    background: 'backgrounds/home_hero',
    focus: '48%',
    left: 'zirix-starstrider',
    right: 'archon-spellbinder',
    sides: ['You', 'AI']
  },
  {
    id: 'lobby',
    name: 'Lobbies',
    cta: 'Browse',
    colors: ['#5fdb7f', '#1b985a'],
    description: 'Create or join a custom game, or spectate your friends.',
    background: 'backgrounds/lobbies',
    focus: '50%',
    left: 'kaleos-xaan',
    right: 'vaath-the-immortal'
  },
  {
    id: 'sandbox',
    name: 'Sandbox',
    cta: 'Start',
    colors: ['#b78eff', '#7648da'],
    description: 'Control both players to practice your strategies.',
    background: 'backgrounds/sandbox',
    focus: '30%',
    left: 'kaleos-xaan',
    right: 'kaleos-xaan',
    sides: ['Player 1', 'Player 2']
  },
  {
    id: 'watch',
    name: 'Watch AI',
    cta: 'Watch',
    colors: ['#ff7f9c', '#d0325f'],
    description: 'Sit back while two AIs fight with the decks you pick.',
    background: 'backgrounds/battle-background-hirez',
    focus: '60%',
    left: 'vaath-the-immortal',
    right: 'zirix-starstrider',
    sides: ['AI 1', 'AI 2']
  }
];

export const NEW_CARDS = [
  'skywing',
  'bloodrage',
  'lodestar',
  'bellow',
  'earth-sphere',
  'diretide-frenzy',
  'entropic-gaze',
  'homeostatic-rebuke',
  'vaaths-brutality',
  'mana-burn',
  'mind-steal',
  'predation'
];

export const MISSIONS = [
  {
    id: 'basics',
    name: 'The Outpost',
    tagline:
      'Kaleos Xaan raids a Lyonar outpost. Take the field and drive his scouts back.',
    location: 'silverguard-outpost'
  },
  {
    id: 'steel-and-shadow',
    name: 'Steel and Shadow',
    tagline:
      'Songhai assassins strike from the shadows. Learn when to fight, and when to fall back.',
    location: 'whistling-woods'
  },
  {
    id: 'supply-lines',
    name: 'Supply Lines',
    tagline:
      'Kaleos burns your supply lines. Master your mana before your army runs dry.',
    location: 'windcliffe-stronghold'
  },
  {
    id: 'two-fronts',
    name: 'Two Fronts',
    tagline:
      'The front splits in two. Hold both battlefields, or choose which one to give up.',
    location: 'vanguard-summit'
  },
  {
    id: 'final-clash',
    name: 'The Final Clash',
    tagline:
      'Kaleos takes the field himself. Lead Argeon Highmane into a real battle.',
    location: 'field-of-broken-blades'
  }
];
/** the mission the made-up player is at: the ones before it are won */
export const CURRENT_MISSION = 1;

// --- shop: the offers of the game's catalogue, grouped the way the prototype shows them
export type OfferCategory = 'packs' | 'bundles' | 'skins' | 'foils' | 'gems';

export type Offer = {
  id: string;
  category: OfferCategory;
  name: string;
  description: string;
  contents: ShopReward[];
  gold?: number;
  gems?: number;
  euros?: string;
  ribbon?: string;
  /** can only be bought once */
  isUnique: boolean;
};

export const OFFER_CATEGORIES: { id: OfferCategory; label: string }[] = [
  { id: 'packs', label: 'Packs' },
  { id: 'bundles', label: 'Bundles' },
  { id: 'skins', label: 'Card skins' },
  { id: 'foils', label: 'Foil effects' },
  { id: 'gems', label: 'Gems' }
];

const CATEGORY_BY_SHOP_ID: Record<string, OfferCategory> = {
  [SHOP_CATEGORIES.BOOSTER_PACKS.id]: 'packs',
  [SHOP_CATEGORIES.BUNDLES.id]: 'bundles',
  [SHOP_CATEGORIES.CARD_SKINS.id]: 'skins',
  [SHOP_CATEGORIES.FOIL_EFFECTS.id]: 'foils'
};
/** where the catalogue has no text yet, or one that doesn't fit */
const OFFER_TEXTS: Record<string, Partial<Offer>> = {
  core_booster_pack_1: {
    name: 'Core Booster Pack',
    description: '8 cards from the Core set.'
  },
  core_booster_pack_10: {
    name: '10 Core Booster Packs',
    description: '80 cards from the Core set.',
    ribbon: 'Save 5%'
  },
  alpha_welcome_bundle: { ribbon: 'Free' },
  'card_skin_hollow-tree': {
    description: 'Every card of a deck, deep in a hollow forest.'
  },
  'card_skin_crimson-battleground': {
    description: 'Every card of a deck, on a blood-red battlefield.'
  }
};

export const OFFERS: Offer[] = [
  ...shopCatalog.map(offer => ({
    id: offer.sku,
    category: CATEGORY_BY_SHOP_ID[offer.category.id],
    name: offer.name,
    description: offer.description,
    contents: offer.contents,
    gold: offer.price.find(price => price.currency === CURRENCY_TYPES.GOLD)
      ?.amount,
    gems: offer.price.find(price => price.currency === CURRENCY_TYPES.PREMIUM)
      ?.amount,
    isUnique: offer.purchaseLimits.length > 0,
    ...OFFER_TEXTS[offer.sku]
  })),
  // sold for money, so it is not in the catalogue
  {
    id: 'gems-500',
    category: 'gems',
    name: '500 Gems',
    description: 'For packs, card skins and foil effects.',
    contents: [],
    euros: '€5.00',
    isUnique: false
  }
];

export const skinOfferId = (skinId: string) => `card_skin_${skinId}`;
export const foilOfferId = (effectId: string) => `foil_effect_${effectId}`;

// the other players are in prototypePlayers.ts, and which are friends in prototypeSocial.ts
export const PLAYER = { name: 'Claude', avatar: 'argeon' };

// --- lobbies
export type LobbyPlayer = { name: string; avatar: string; hasDeck: boolean };
export type Lobby = {
  id: string;
  name: string;
  owner: string;
  password?: string;
  /** opened by a challenge between friends */
  isPrivate?: boolean;
  status: 'waiting' | 'ongoing';
  hasTimers: boolean;
  isSandbox: boolean;
  players: LobbyPlayer[];
  spectators: LobbyPlayer[];
};

const player = (name: string, avatar: string, hasDeck = true) => ({
  name,
  avatar,
  hasDeck
});
export const LOBBIES: Lobby[] = [
  {
    id: 'oskar',
    name: 'Trying out a Vetruvian list',
    owner: 'Oskar',
    status: 'waiting',
    hasTimers: true,
    isSandbox: false,
    players: [player('Oskar', 'kaleos')],
    spectators: []
  },
  {
    id: 'perrin',
    name: 'New player, go easy on me',
    owner: 'Perrin',
    status: 'waiting',
    hasTimers: false,
    isSandbox: true,
    players: [player('Perrin', 'erina', false)],
    spectators: []
  },
  {
    id: 'ilya',
    name: 'Songhai mirrors only',
    owner: 'Ilya',
    password: 'blossom',
    status: 'waiting',
    hasTimers: true,
    isSandbox: false,
    players: [player('Ilya', 'kaleos')],
    spectators: []
  },
  {
    id: 'renn',
    name: 'Friday night games',
    owner: 'Renn',
    status: 'waiting',
    hasTimers: true,
    isSandbox: false,
    players: [player('Renn', 'zirix'), player('Isolde', 'erina', false)],
    spectators: [player('Hugo', 'argeon')]
  },
  {
    id: 'mirelle',
    name: 'Rematch!',
    owner: 'Mirelle',
    status: 'ongoing',
    hasTimers: true,
    isSandbox: false,
    players: [player('Mirelle', 'erina'), player('Corvin', 'zirix')],
    spectators: []
  }
];
/** opened by someone else while the player looks at the list */
export const LOBBY_ARRIVAL: Lobby = {
  id: 'sefa',
  name: 'Any deck, any level',
  owner: 'Sefa',
  status: 'waiting',
  hasTimers: true,
  isSandbox: false,
  players: [player('Sefa', 'zirix')],
  spectators: []
};

// --- gifts: they hold what the ones of the game can hold
export type GiftContent =
  | { kind: 'gold' | 'shards'; amount: number }
  | { kind: 'card'; blueprintId: string; isFoil: boolean; amount: number }
  | { kind: 'deck'; deckId: string };
export type GiftPaper = 'royal' | 'crimson' | 'blossom' | 'emerald';
export type Gift = {
  id: string;
  name: string;
  description: string;
  paper: GiftPaper;
  received: string;
  contents: GiftContent[];
  isOpened: boolean;
};

const card = (blueprintId: string, amount = 1, isFoil = false) =>
  ({ kind: 'card', blueprintId, isFoil, amount }) as const;
export const GIFTS: Gift[] = [
  {
    id: 'season',
    name: 'Season reward',
    description: 'You finished the season at 1200 MMR.',
    paper: 'crimson',
    received: 'Today',
    contents: [{ kind: 'gold', amount: 500 }, card('lodestar', 1, true)],
    isOpened: false
  },
  {
    id: 'blossom',
    name: 'Cherry blossom event',
    description: 'Fresh cards from the Core set.',
    paper: 'blossom',
    received: 'Yesterday',
    contents: [card('skywing'), card('bloodrage', 2), card('earth-sphere', 2)],
    isOpened: false
  },
  {
    id: 'downtime',
    name: 'Sorry for the downtime',
    description: 'The servers were down on Tuesday evening.',
    paper: 'emerald',
    received: '3 days ago',
    contents: [{ kind: 'shards', amount: 400 }],
    isOpened: false
  },
  {
    id: 'songhai-starter',
    name: 'Songhai Starter',
    description: 'A complete deck, ready to play.',
    paper: 'royal',
    received: '5 days ago',
    contents: [{ kind: 'deck', deckId: 'songhai-starter' }],
    isOpened: false
  },
  {
    id: 'lyonar-starter',
    name: 'Lyonar Starter',
    description: 'A complete deck, ready to play.',
    paper: 'royal',
    received: '5 days ago',
    contents: [{ kind: 'deck', deckId: 'lyonar-starter' }],
    isOpened: true
  }
];
