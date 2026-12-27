import { useEventListener, useLocalStorage, useTimeoutFn } from '@vueuse/core';
import {
  createCardQuiz,
  type QuizChoice,
  type QuizQuestion
} from '../card-quiz';

const NEXT_DELAY_CORRECT = 1200;
const NEXT_DELAY_WRONG = 2600;

/** The questions asked in the matchmaking queue, answered with a click or with the keys 1 to 3. */
export const useCardQuiz = () => {
  const quiz = createCardQuiz();
  const question = ref<QuizQuestion>(quiz.nextQuestion());
  const selectedId = ref<string | null>(null);

  const streak = ref(0);
  const bestStreak = useLocalStorage('card-quiz-best-streak', 0);
  const correctCount = ref(0);
  const answeredCount = ref(0);

  const isAnswered = computed(() => selectedId.value !== null);
  const isCorrect = computed(
    () => selectedId.value === question.value.answerId
  );
  const isArtQuestion = computed(() => question.value.field === 'art');
  const isSilhouetteQuestion = computed(
    () => question.value.field === 'silhouette'
  );

  const masked = computed(() => {
    const { field } = question.value;
    if (isAnswered.value || field === 'art' || field === 'silhouette') {
      return {};
    }
    return { [field]: field === 'name' ? '???' : '?' };
  });

  const next = () => {
    stopNextTimer();
    selectedId.value = null;
    question.value = quiz.nextQuestion();
  };

  const { start: startNextTimer, stop: stopNextTimer } = useTimeoutFn(
    next,
    () => (isCorrect.value ? NEXT_DELAY_CORRECT : NEXT_DELAY_WRONG),
    { immediate: false }
  );

  const answer = (choice: QuizChoice) => {
    if (isAnswered.value) return;
    selectedId.value = choice.id;
    answeredCount.value++;
    if (isCorrect.value) {
      correctCount.value++;
      streak.value++;
      bestStreak.value = Math.max(bestStreak.value, streak.value);
    } else {
      streak.value = 0;
    }
    startNextTimer();
  };

  const getChoiceState = (choice: QuizChoice) => {
    if (!isAnswered.value) return null;
    if (choice.id === question.value.answerId) return 'correct';
    if (choice.id === selectedId.value) return 'wrong';
    return 'dimmed';
  };

  // 1 / 2 / 3 to answer, Enter or Space to skip to the next card
  useEventListener('keydown', (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, [contenteditable]')) return;

    if (isAnswered.value) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        next();
      }
      return;
    }
    const choice = question.value.choices[Number(e.key) - 1];
    if (choice) answer(choice);
  });

  return {
    question,
    streak,
    bestStreak,
    correctCount,
    answeredCount,
    isAnswered,
    isCorrect,
    isArtQuestion,
    isSilhouetteQuestion,
    masked,
    next,
    answer,
    getChoiceState
  };
};
