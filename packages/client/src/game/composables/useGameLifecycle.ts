import type { InjectionKey } from 'vue';
import { FX_EVENTS } from '@game/engine/src/client/controllers/fx-controller';
import type { GameOverReason } from '@game/engine/src/game/game.enums';
import {
  useFxEvent,
  useGameState,
  useMyPlayer,
  useOpponentPlayer
} from './useGameClient';

/** A Victory Point that was won. The turn is null when it was won before this client joined the game. */
export type WonPoint = { playerId: string; turn: number | null };
export type GameEnding = {
  /** both players for a draw */
  winners: string[];
  reason: GameOverReason;
  /** in the order they were won */
  points: WonPoint[];
  /** the turn the game ended on */
  turn: number;
};
type GameLifecycle = {
  onReady: () => void;
  onEnd: (ending: GameEnding) => void;
};

const GAME_LIFECYCLE_INJECTION_KEY = Symbol(
  'game-lifecycle'
) as InjectionKey<GameLifecycle>;

/** For the pages with their own screens before and after the board, which then doesn't show the end of the game. */
export const provideGameLifecycle = (lifecycle: GameLifecycle) =>
  provide(GAME_LIFECYCLE_INJECTION_KEY, lifecycle);

/** Tells the page how the game goes. Returns whether the page takes care of the end of the game. */
export const useGameLifecycle = () => {
  const lifecycle = inject(GAME_LIFECYCLE_INJECTION_KEY, null);
  if (!lifecycle) return false;

  onMounted(lifecycle.onReady);

  const state = useGameState();
  const players = [useMyPlayer(), useOpponentPlayer()];
  // the events play before the state follows: a turn that ends isn't counted yet
  const currentTurn = () => state.value.turn.elapsedTurns + 1;

  // --- the game only keeps the totals
  let points: WonPoint[] = [];
  const countOf = (playerId: string) =>
    points.filter(point => point.playerId === playerId).length;
  const addMissed = (playerId: string, total: number) => {
    while (countOf(playerId) < total) points.unshift({ playerId, turn: null });
  };
  const forgetAfter = (playerId: string, total: number) => {
    let count = 0;
    points = points.filter(
      point => point.playerId !== playerId || ++count <= total
    );
  };
  useFxEvent(
    FX_EVENTS.PLAYER_AFTER_GAIN_VICTORY_POINT,
    ({ player, amount, total }) => {
      forgetAfter(player, total - amount);
      addMissed(player, total - amount);
      for (let i = 0; i < amount; i++) {
        points.push({ playerId: player, turn: currentTurn() });
      }
    },
    { essential: true }
  );
  // the sandbox can go back in time
  for (const player of players) {
    watch(
      () => player.value.victoryPoints,
      (total, previous) => {
        if (total < previous) forgetAfter(player.value.id, total);
      }
    );
  }

  useFxEvent(
    FX_EVENTS.GAME_OVER,
    ({ winners, reason }) => {
      for (const { value } of players) addMissed(value.id, value.victoryPoints);
      lifecycle.onEnd({ winners, reason, points, turn: currentTurn() });
    },
    { essential: true }
  );

  return true;
};
