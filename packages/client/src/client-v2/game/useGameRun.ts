import { provideGameCover } from '@/game/composables/useGameCover';
import {
  provideGameLifecycle,
  type GameEnding
} from '@/game/composables/useGameLifecycle';

/** A game from its two players meeting to its end, whatever board it is played on: see GameFrame. */
export const useGameRun = () => {
  /** the board can be seen */
  const isReady = ref(false);
  const isIntroVisible = ref(true);
  const ending = shallowRef<GameEnding | null>(null);

  provideGameCover(isIntroVisible);
  provideGameLifecycle({
    onReady() {
      isReady.value = true;
    },
    onEnd(value) {
      ending.value = value;
    }
  });

  /** for another game on the same page */
  const restart = ({ hasIntro }: { hasIntro: boolean }) => {
    isReady.value = false;
    isIntroVisible.value = hasIntro;
    ending.value = null;
  };

  return { isReady, isIntroVisible, ending, restart };
};
