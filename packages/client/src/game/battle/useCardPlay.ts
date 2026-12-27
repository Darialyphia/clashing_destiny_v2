import type { InjectionKey, Ref } from 'vue';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import type { HandCard } from './battle';

/** Something of the board while a card is dragged: it can go there, or it will if it's released now. */
export type DropState = 'possible' | 'aimed';

/** The place that is all of the board, for a card that isn't aimed at anything. */
export const BOARD = 'board';

/** The card that is being played, shared by the hand that it leaves and the board that it goes to. */
export type CardPlay = {
  dragged: Readonly<Ref<HandCard | null>>;
  aimedAt: Readonly<Ref<string | null>>;
  /** a card that was dropped, but still needs other targets */
  waiting: Readonly<Ref<HandCard | null>>;
  /** the hand leaves the board in sight */
  isBoardShown: Readonly<Ref<boolean>>;
  /** where the card that is dragged can go */
  targets: Readonly<Ref<Set<string>>>;
  /** where the card that is dragged can go isn't known yet */
  isAsking?: () => boolean;
  /** what the card costs, once it's clear that it will be played */
  aimedCost: Readonly<Ref<number>>;
  /** the units it can't be cast on step back */
  isAimingAtUnits: Readonly<Ref<boolean>>;
  dropState: (id: string) => DropState | null;
  whyNot: (card: HandCard) => string | null;
  canAfford: (card: HandCard) => boolean;
  pickUp: (card: HandCard) => void;
  aim: (targetId: string | null) => void;
  cancel: () => void;
  /** on what it's aimed at */
  play: () => void;
};
const CARD_PLAY_KEY = Symbol('card_play') as InjectionKey<CardPlay>;

export const provideCardPlay = (play: CardPlay) => provide(CARD_PLAY_KEY, play);
export const useCardPlay = () => useSafeInject(CARD_PLAY_KEY);
