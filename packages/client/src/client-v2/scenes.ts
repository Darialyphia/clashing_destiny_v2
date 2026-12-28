import blossomArch from '@/assets/backgrounds/scene/arch.webp';
import blossomBack from '@/assets/backgrounds/scene/back.webp';
import blossomClouds from '@/assets/backgrounds/scene/clouds.webp';
import blossomFront from '@/assets/backgrounds/scene/front.webp';
import blossomGround from '@/assets/backgrounds/scene/ground.webp';
import blossomTree from '@/assets/backgrounds/scene/tree.webp';
import eclipseBack from '@/assets/backgrounds/scene/eternal_eclipse/back.webp';
import eclipseCastle from '@/assets/backgrounds/scene/eternal_eclipse/middle.webp';
import eclipseFront from '@/assets/backgrounds/scene/eternal_eclipse/front.webp';
import eclipseRocks from '@/assets/backgrounds/scene/eternal_eclipse/clouds.webp';
import songhaiBack from '@/assets/backgrounds/scene/flamewind_monastery/back.webp';
import songhaiClouds from '@/assets/backgrounds/scene/flamewind_monastery/clouds.webp';
import songhaiFront from '@/assets/backgrounds/scene/flamewind_monastery/front.webp';
import songhaiMonastery from '@/assets/backgrounds/scene/flamewind_monastery/middle.webp';
import sentinelBack from '@/assets/backgrounds/scene/sleeping-sentinel/back.webp';
import sentinelClouds from '@/assets/backgrounds/scene/sleeping-sentinel/clouds.webp';
import sentinelFront from '@/assets/backgrounds/scene/sleeping-sentinel/front.webp';
import sentinelHead from '@/assets/backgrounds/scene/sleeping-sentinel/middle.webp';

export type SceneLayer = {
  image: string;
  /** how much it grows when the camera comes closer: 1 is where the champion stands */
  depth: number;
  /** how much it follows the mouse */
  pan: number;
  /** drift: goes round the sky, its left and right edges have to match. float: goes up and down */
  motion?: 'drift' | 'float';
};

export type Scene = {
  name: string;
  /** behind the layers, while they load */
  color: string;
  /** from the farthest to the closest */
  behindChampion: SceneLayer[];
  inFrontOfChampion: SceneLayer[];
  light: 'rays' | 'corona';
  particles: { colors: string[]; motion: 'fall' | 'rise' };
};

// what the champion stands on: a layer that touches it has to move with it
export const GROUND = { depth: 1, pan: 22 };

export const SCENES = {
  blossom: {
    name: 'Blossom Gate',
    color: '#8d78bd',
    behindChampion: [
      { image: blossomBack, depth: 0.35, pan: 6 },
      { image: blossomClouds, depth: 0.45, pan: 10, motion: 'drift' },
      { image: blossomTree, depth: 0.6, pan: 14 },
      { image: blossomGround, ...GROUND },
      { image: blossomArch, ...GROUND }
    ],
    inFrontOfChampion: [{ image: blossomFront, depth: 1.5, pan: 44 }],
    light: 'rays',
    particles: {
      colors: ['#f8c7d2', '#ec82b0', '#c9457f', '#ffe9dc'],
      motion: 'fall'
    }
  },
  'eternal-eclipse': {
    name: 'Eternal Eclipse',
    color: '#4a1f6b',
    behindChampion: [
      { image: eclipseBack, depth: 0.35, pan: 6 },
      // some are cut where the castle hides them: they can't go far from it
      { image: eclipseRocks, depth: 0.5, pan: 11, motion: 'float' },
      { image: eclipseCastle, depth: 0.55, pan: 13 },
      { image: eclipseFront, ...GROUND }
    ],
    inFrontOfChampion: [],
    light: 'corona',
    particles: {
      colors: ['#ffb547', '#ff7a3d', '#ee4fd0', '#ffe2a8'],
      motion: 'rise'
    }
  },
  songhai: {
    name: 'Flamewind Monastery',
    color: '#d94f2b',
    behindChampion: [
      { image: songhaiBack, depth: 0.35, pan: 6 },
      { image: songhaiClouds, depth: 0.45, pan: 10, motion: 'float' },
      { image: songhaiMonastery, depth: 0.55, pan: 13 },
      { image: songhaiFront, ...GROUND }
    ],
    inFrontOfChampion: [],
    light: 'rays',
    particles: {
      colors: ['#f8c7d2', '#ec82b0', '#c9457f', '#ffe9dc'],
      motion: 'fall'
    }
  },
  'sleeping-sentinel': {
    name: 'Sleeping Sentinel',
    color: '#d98a4a',
    behindChampion: [
      { image: sentinelBack, depth: 0.35, pan: 6 },
      { image: sentinelClouds, depth: 0.45, pan: 10, motion: 'float' },
      { image: sentinelHead, depth: 0.55, pan: 13 },
      { image: sentinelFront, ...GROUND }
    ],
    inFrontOfChampion: [],
    light: 'rays',
    particles: {
      colors: ['#ffe2a8', '#f5b45c', '#d98a4a', '#fff3d6'],
      motion: 'rise'
    }
  }
} satisfies Record<string, Scene>;

export type SceneId = keyof typeof SCENES;
export const SCENE_IDS = Object.keys(SCENES) as SceneId[];
export const DEFAULT_SCENE_ID: SceneId = 'blossom';
