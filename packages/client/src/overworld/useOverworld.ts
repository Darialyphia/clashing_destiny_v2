import type { InjectionKey, Ref } from 'vue';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import { PLAYER_SPAWN, type OverworldNpcId, type Point } from './overworldMap';
import type { Direction } from './overworldMovement';

export type OverworldPlayer = Point & {
  facing: Direction;
  isWalking: boolean;
};

export type OverworldContext = {
  /** The world only runs on the home page. Behind the other pages, it stays on its last frame. */
  isPaused: Ref<boolean>;
  /** Whether the world is drawn, so that what goes on top of it can show up. */
  isReady: Ref<boolean>;
  /** Not reactive: it changes on every frame. */
  player: OverworldPlayer;
  /** The directions held down, the last one pressed at the end. Not reactive either. */
  heldDirections: Set<Direction>;
  hasWalked: Ref<boolean>;
  npcInRangeId: Ref<OverworldNpcId | null>;
  talkingNpcId: Ref<OverworldNpcId | null>;
  /** How many screen pixels one pixel of the world takes. */
  scale: Ref<number>;
  /** Where the top left corner of the world is on the screen, in world pixels. */
  origin: Ref<Point>;
};

const OVERWORLD_INJECTION_KEY = Symbol(
  'overworld'
) as InjectionKey<OverworldContext>;

// kept when the player leaves the client's pages, e.g. for a mission, so that they come back where they were
const player: OverworldPlayer = {
  ...PLAYER_SPAWN,
  facing: 'down',
  isWalking: false
};
const hasWalked = ref(false);

export const provideOverworld = () => {
  const route = useRoute();

  provide(OVERWORLD_INJECTION_KEY, {
    isPaused: computed(() => route.name !== 'ClientHome'),
    isReady: ref(false),
    player,
    heldDirections: new Set<Direction>(),
    hasWalked,
    npcInRangeId: ref(null),
    talkingNpcId: ref(null),
    scale: ref(1),
    origin: shallowRef<Point>({ x: 0, y: 0 })
  });
};

export const useOverworld = () => useSafeInject(OVERWORLD_INJECTION_KEY);
