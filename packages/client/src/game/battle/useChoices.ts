import type { InjectionKey } from 'vue';
import { useSafeInject } from '@/shared/composables/useSafeInject';
import { usePlaySound } from '@/shared/composables/useSoundEffect';
import type { CardFace, HandCard } from './battle';
import type { CardDetailsState } from './useCardDetails';

type WithLabel = { label: string };
export type PickRequest = WithLabel & {
  kind: 'pick';
  cards: HandCard[];
  min: number;
  max: number;
  /** what happens to the cards that are picked, like "Discard" */
  verb?: string;
  /** what it means to pick none of them */
  none?: string;
  /** the opponent chooses at the same time: when they are done, after this answer */
  opponent?: (picked: string[]) => Promise<unknown>;
};
/** Which cards go on top of the deck and which ones at the bottom, in the order they are drawn. */
export type ArrangeRequest = WithLabel & {
  kind: 'arrange';
  cards: HandCard[];
};
export type QuestionRequest = WithLabel & {
  kind: 'question';
  /** the card that asks */
  source: CardFace;
  answers: { id: string; label: string }[];
};
export type ChoiceRequest = PickRequest | ArrangeRequest | QuestionRequest;
type Answers = {
  pick: string[];
  arrange: { top: string[]; bottom: string[] };
  question: string;
};
type RequestOf<K extends keyof Answers> = Extract<ChoiceRequest, { kind: K }>;

/** A single card has to be picked: there is nothing to confirm. */
export const isPickedAtOnce = ({ min, max }: PickRequest) =>
  min === 1 && max === 1;

/** Asks the player something that isn't picked on the board, in a window over it that they can put aside to look at it. */
const makeChoices = (details: CardDetailsState) => {
  const playSound = usePlaySound();
  const current = shallowRef<ChoiceRequest | null>(null);
  /** goes up with each request: the next one can come right after, and starts from nothing */
  const count = ref(0);
  /** the window is put aside */
  const isAside = ref(false);
  /** for the opponent, once the player has answered */
  const isWaiting = ref(false);
  let settle: ((answer: never) => void) | null = null;
  const settleWith = (answer: Answers[keyof Answers]) => {
    details.close();
    const resolve = settle;
    settle = null;
    resolve?.(answer as never);
  };

  return {
    current,
    count,
    isAside,
    isWaiting,
    isOpen: computed(() => !!current.value && !isAside.value),
    /** nothing else can be done until then, in words for the player */
    whyNot: () => (current.value ? 'Make your choice first' : null),
    toggleAside: () => {
      details.close();
      isAside.value = !isAside.value;
      playSound('select');
    },
    ask: async <K extends keyof Answers>(
      request: RequestOf<K>
    ): Promise<Answers[K]> => {
      details.close();
      isAside.value = false;
      isWaiting.value = false;
      current.value = request;
      count.value++;
      playSound('whoosh');
      const answer = await new Promise<Answers[K]>(resolve => {
        settle = resolve as (answer: never) => void;
      });
      const opponent = 'opponent' in request ? request.opponent : null;
      if (opponent) {
        isWaiting.value = true;
        await opponent(answer as string[]);
        if (current.value === request) isWaiting.value = false;
      }
      if (current.value === request) {
        isAside.value = false;
        current.value = null;
      }
      return answer;
    },
    answer: <K extends keyof Answers>(_kind: K, answer: Answers[K]) =>
      settleWith(answer),
    /** nothing is asked any more: whoever did is left without an answer */
    dismiss: () => {
      if (!current.value) return;
      details.close();
      settle = null;
      isWaiting.value = false;
      isAside.value = false;
      current.value = null;
    }
  };
};

export type Choices = ReturnType<typeof makeChoices>;
const CHOICES_KEY = Symbol('choices') as InjectionKey<Choices>;

export const provideChoices = (details: CardDetailsState) => {
  const choices = makeChoices(details);
  provide(CHOICES_KEY, choices);
  return choices;
};
export const useChoices = () => useSafeInject(CHOICES_KEY);
