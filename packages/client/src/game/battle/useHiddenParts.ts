import type { InjectionKey, Ref } from 'vue';

/** A part of the screen that the first missions of the tutorial keep for later. */
export type ScreenPart =
  /** who the players are, and how many cards they have */
  | 'plates'
  /** the mana and the reserve */
  | 'funds'
  /** what cards cost, and the mana they bring */
  | 'costs'
  | 'turnButton'
  | 'victoryPoints'
  /** the side of the player who has to wait is in the dark */
  | 'initiative'
  | 'log';
type HiddenParts = Readonly<Ref<ReadonlySet<ScreenPart>>>;
const HIDDEN_PARTS_KEY = Symbol('hidden_parts') as InjectionKey<HiddenParts>;

export const provideHiddenParts = (parts: HiddenParts) =>
  provide(HIDDEN_PARTS_KEY, parts);
/** Everything is shown unless told otherwise. */
export const useHiddenParts = () =>
  inject(HIDDEN_PARTS_KEY, () => shallowRef(new Set<ScreenPart>()), true);
