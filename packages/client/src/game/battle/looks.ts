import {
  getBoardSkin,
  type BoardSkinId
} from '@game/engine/src/board/board-skins';
import type { BattleSide } from './battle';

/** What a ground is painted with, from the darkest tone to the lightest. */
export type GroundPalette = {
  tones: string[];
  /** joints between slabs or planks */
  gap: string;
  /** the edges that catch the light */
  light: string;
  accents: string[];
};
export type GroundPattern = 'slabs' | 'planks' | 'tiles' | 'wild';
export type GroundProp = 'tufts' | 'blades' | 'crystals';
export type Ground = {
  pattern: GroundPattern;
  palette: GroundPalette;
  prop: GroundProp;
  /** how much of it is scattered, from 0 to 1 */
  density: number;
};

/** What is in the air over a ground. */
export type Motes = {
  colors: string[];
  motion: 'rise' | 'fall' | 'drift' | 'twinkle';
  count: number;
};

/** A player's side of the board: a cosmetic, it says nothing about the game. */
export type BoardSkin = {
  id: string;
  motes: Motes;
  /** frames, trims and lights around it */
  trim: string;
  trimDeep: string;
  glow: string;
} & (
  | { ground: Ground; image?: undefined }
  /**
   * The name of a webp in `assets/boards`, the same for both sides. It covers the half and is cropped around its center:
   * about 3:1, with what matters in the middle two thirds of its height.
   */
  | { image: string; ground?: undefined }
);

/** Painted by the game rather than drawn. They are not sold. */
const PAINTED_BOARDS = {
  courtyard: {
    id: 'courtyard',
    ground: {
      pattern: 'slabs',
      palette: {
        tones: ['#5c4a5c', '#675366', '#735e6e', '#806b77'],
        gap: '#37293b',
        light: '#a18a8d',
        accents: ['#6f8f52', '#94b563', '#4b6a44']
      },
      prop: 'tufts',
      density: 0.5
    },
    motes: { colors: ['#fff1c9', '#d9e6a0'], motion: 'drift', count: 26 },
    trim: '#f0d29a',
    trimDeep: '#a9794b',
    glow: '#ffdf94'
  },
  dojo: {
    id: 'dojo',
    ground: {
      pattern: 'planks',
      palette: {
        tones: ['#3c1f2b', '#46252f', '#512c33', '#5d3538'],
        gap: '#1f0f19',
        light: '#7b4a45',
        accents: ['#c8424c', '#ff8f6b']
      },
      prop: 'tufts',
      density: 0
    },
    motes: { colors: ['#ff8f6b', '#ffc9b8'], motion: 'fall', count: 26 },
    trim: '#ff8a72',
    trimDeep: '#8e2f3e',
    glow: '#ff6d5e'
  },
  sands: {
    id: 'sands',
    ground: {
      pattern: 'tiles',
      palette: {
        tones: ['#7a5a3c', '#876646', '#947251', '#a07e5c'],
        gap: '#4a3222',
        light: '#c7a477',
        accents: ['#2f8f8a', '#d9b25f', '#1f6470']
      },
      prop: 'tufts',
      density: 0
    },
    motes: { colors: ['#ffe2a6', '#d9b25f'], motion: 'drift', count: 44 },
    trim: '#ffd98a',
    trimDeep: '#a8743a',
    glow: '#ffdc8a'
  },
  crypt: {
    id: 'crypt',
    ground: {
      pattern: 'slabs',
      palette: {
        tones: ['#2b2140', '#33284b', '#3c3057', '#463a63'],
        gap: '#150f22',
        light: '#6a5a8c',
        accents: ['#a24fd6', '#e08cff', '#5a2f86']
      },
      prop: 'crystals',
      density: 0.16
    },
    motes: { colors: ['#e08cff', '#8a5cff'], motion: 'rise', count: 30 },
    trim: '#c9a0ff',
    trimDeep: '#5d3a92',
    glow: '#b56bff'
  },
  jungle: {
    id: 'jungle',
    ground: {
      pattern: 'wild',
      palette: {
        tones: ['#1f3a30', '#294a36', '#345a3b', '#446c40'],
        gap: '#122420',
        light: '#7da850',
        accents: ['#5f9445', '#a8cf5a', '#2f6a3c']
      },
      prop: 'tufts',
      density: 0.9
    },
    motes: { colors: ['#d9ff8a', '#8fe06a'], motion: 'twinkle', count: 40 },
    trim: '#b6e07a',
    trimDeep: '#4d7a3a',
    glow: '#b9f06a'
  },
  glacier: {
    id: 'glacier',
    ground: {
      pattern: 'slabs',
      palette: {
        tones: ['#4d6688', '#587395', '#6580a1', '#738ead'],
        gap: '#2b3d5c',
        light: '#b4d0e6',
        accents: ['#cfeaff', '#ffffff', '#8fb8dc']
      },
      prop: 'crystals',
      density: 0.1
    },
    motes: { colors: ['#ffffff', '#cfeaff'], motion: 'fall', count: 54 },
    trim: '#c8ecff',
    trimDeep: '#4f7ba6',
    glow: '#a8e4ff'
  }
} satisfies Record<string, BoardSkin>;

/** The boards that players can own, named in the engine. */
const BOARD_LOOKS = {
  bastion: {
    id: 'bastion',
    image: 'bastion',
    motes: { colors: ['#fff1c9', '#ffd98a'], motion: 'drift', count: 26 },
    trim: '#ffd98a',
    trimDeep: '#8f6a34',
    glow: '#ffdf94'
  },
  temple: {
    id: 'temple',
    image: 'temple',
    motes: { colors: ['#ff6b5e', '#ffb37a'], motion: 'fall', count: 26 },
    trim: '#ff9a6b',
    trimDeep: '#8e2f3e',
    glow: '#ff7a4d'
  },
  ruins: {
    id: 'ruins',
    image: 'ruins',
    motes: { colors: ['#ffe2a6', '#7fe0d4'], motion: 'drift', count: 40 },
    trim: '#ffcf73',
    trimDeep: '#9c6428',
    glow: '#ffd07a'
  },
  wastes: {
    id: 'wastes',
    image: 'wastes',
    motes: { colors: ['#f06bff', '#9a4dff'], motion: 'rise', count: 30 },
    trim: '#e08cff',
    trimDeep: '#6a2f8a',
    glow: '#d84dff'
  },
  hatchery: {
    id: 'hatchery',
    image: 'hatchery',
    motes: { colors: ['#ffb14d', '#ff7a33'], motion: 'rise', count: 32 },
    trim: '#ffae6b',
    trimDeep: '#8a3f24',
    glow: '#ff8a45'
  },
  icefield: {
    id: 'icefield',
    image: 'icefield',
    motes: { colors: ['#ffffff', '#a8f4ff'], motion: 'fall', count: 54 },
    trim: '#b8f0ff',
    trimDeep: '#3f7ba6',
    glow: '#8fe8ff'
  }
} satisfies Record<BoardSkinId, BoardSkin>;

/** For the players who haven't chosen one: not the same on both sides, to tell them apart. */
const DEFAULT_BOARDS: Record<BattleSide, BoardSkin> = {
  mine: PAINTED_BOARDS.courtyard,
  theirs: PAINTED_BOARDS.dojo
};

/** How to draw the board a player has chosen. */
export const getBoardLook = (
  skinId: string | null | undefined,
  side: BattleSide
): BoardSkin => {
  const skin = getBoardSkin(skinId);
  return skin ? BOARD_LOOKS[skin.id] : DEFAULT_BOARDS[side];
};

/** The ground of a battlefield takes after its location. */
export const MOODS = {
  embers: {
    ground: {
      pattern: 'wild',
      palette: {
        tones: ['#3a1a26', '#50242b', '#6a3230', '#854436', '#a25a3d'],
        gap: '#271019',
        light: '#e0854a',
        accents: ['#ffcf73', '#ff8f45', '#e9e3ee']
      },
      prop: 'blades',
      density: 0.5
    },
    motes: { colors: ['#ffcf73', '#ff8f45'], motion: 'rise', count: 26 },
    glow: '#ff9a4d'
  },
  crystals: {
    ground: {
      pattern: 'wild',
      palette: {
        tones: ['#1a1a44', '#232a60', '#2e3c7c', '#3c5297', '#5170b3'],
        gap: '#111030',
        light: '#7fb2ea',
        accents: ['#8ff4ff', '#c9a0ff', '#ffffff']
      },
      prop: 'crystals',
      density: 0.5
    },
    motes: {
      colors: ['#ffffff', '#8ff4ff', '#c9a0ff'],
      motion: 'twinkle',
      count: 26
    },
    glow: '#6fd8ff'
  },
  dusk: {
    ground: {
      pattern: 'wild',
      palette: {
        tones: ['#221a3a', '#2d2350', '#3b2e68', '#4d3d84', '#6550a0'],
        gap: '#130e26',
        light: '#a58be0',
        accents: ['#e0b8ff', '#b58cff', '#f3e6ff']
      },
      prop: 'tufts',
      density: 0.6
    },
    motes: { colors: ['#e0b8ff', '#b58cff'], motion: 'fall', count: 26 },
    glow: '#b48cff'
  },
  verdant: {
    ground: {
      pattern: 'wild',
      palette: {
        tones: ['#16302a', '#1d4033', '#27553c', '#387046', '#548e50'],
        gap: '#0c1c1a',
        light: '#a4d868',
        accents: ['#c8f27a', '#6fc06a', '#e9ffb0']
      },
      prop: 'tufts',
      density: 0.9
    },
    motes: { colors: ['#d6ff8f', '#8fe88a'], motion: 'twinkle', count: 30 },
    glow: '#a6ee76'
  },
  sands: {
    ground: {
      pattern: 'wild',
      palette: {
        tones: ['#5a3f2e', '#6e4f36', '#856242', '#9f7a52', '#b99466'],
        gap: '#38261d',
        light: '#ecca8c',
        accents: ['#f2dca0', '#d29a56', '#8fae62']
      },
      prop: 'tufts',
      density: 0.45
    },
    motes: { colors: ['#ffe6ae', '#e8bd74'], motion: 'drift', count: 34 },
    glow: '#ffd184'
  },
  summit: {
    ground: {
      pattern: 'wild',
      palette: {
        tones: ['#3c4a68', '#4b5c7e', '#607496', '#7c92b2', '#9fb4ce'],
        gap: '#232d45',
        light: '#eaf5ff',
        accents: ['#ffffff', '#cfe4f8', '#8aa6c8']
      },
      prop: 'crystals',
      density: 0.12
    },
    motes: { colors: ['#ffffff', '#d8ecff'], motion: 'fall', count: 40 },
    glow: '#bfe2ff'
  },
  tide: {
    ground: {
      pattern: 'wild',
      palette: {
        tones: ['#12303a', '#18404a', '#21555c', '#317074', '#4c9190'],
        gap: '#0a1c24',
        light: '#94dcd0',
        accents: ['#c4fff0', '#6fd0c4', '#ffc98a']
      },
      prop: 'tufts',
      density: 0.4
    },
    motes: { colors: ['#c4fff0', '#ffc98a'], motion: 'rise', count: 26 },
    glow: '#7fe6d6'
  },
  blood: {
    ground: {
      pattern: 'wild',
      palette: {
        tones: ['#260d18', '#371220', '#4e1a2a', '#6c2634', '#8f3a40'],
        gap: '#14060e',
        light: '#e07068',
        accents: ['#ff7a70', '#c23a48', '#ffb8a0']
      },
      prop: 'blades',
      density: 0.3
    },
    motes: { colors: ['#ff7a70', '#c23a48'], motion: 'rise', count: 26 },
    glow: '#ff6a66'
  }
} satisfies Record<string, { ground: Ground; motes: Motes; glow: string }>;
export type MoodId = keyof typeof MOODS;

/** by the art of the Location */
const MOODS_OF_LOCATIONS: Record<string, MoodId> = {
  'agenors-pass': 'sands',
  'alcuin-library': 'dusk',
  'amber-pass': 'crystals',
  'ashes-of-pain': 'embers',
  'aymara-oasis': 'sands',
  'celandine-embassy': 'summit',
  'crystal-caverns': 'crystals',
  'day-of-conquest': 'embers',
  'day-of-fortitude': 'summit',
  'field-of-broken-blades': 'embers',
  'forgotten-marsh': 'verdant',
  'ignite-the-sky': 'embers',
  'obsidian-woods': 'dusk',
  'rashas-tomb': 'sands',
  'restrain-the-beast': 'sands',
  'shrine-of-the-fallen': 'tide',
  'the-lost-ruins': 'verdant',
  'the-ostracon': 'tide',
  'the-solitary-spire': 'tide',
  'tideworn-harbor': 'tide',
  'vanguard-summit': 'summit',
  'whistling-woods': 'sands',
  'windcliffe-stronghold': 'summit',
  'xaan-undercity': 'blood',
  'xenkai-arena': 'blood'
};
/** A Location that nobody has given one yet gets one all the same. */
export const moodOf = ({ art }: { art: { sprite: string } }): MoodId => {
  const name = art.sprite.split('/').at(-1)!;
  return MOODS_OF_LOCATIONS[name] ?? 'embers';
};
