import type { Values } from '@game/shared';
import type { Player } from '../player/player.entity';
import type { Game } from './game';
import { GAME_OVER_REASONS, type GameOverReason } from './game.enums';

export type GameResult = {
  winners: Player[];
  reason: GameOverReason;
};

// null while the game goes on
export type WinConditionChecker = (game: Game) => GameResult | null;

const firstToNPoints: WinConditionChecker = (game: Game) => {
  const winners = game.playerSystem.players.filter(
    player => player.victoryPoints >= game.config.VICTORY_POINTS_TO_WIN
  );
  if (winners.length) {
    return { winners, reason: GAME_OVER_REASONS.VICTORY_POINTS };
  }

  return highestVPAfterNTurns(game);
};

const highestVPAfterNTurns: WinConditionChecker = (game: Game) => {
  // checked at the end of a turn, before it counts as elapsed
  const endedTurns = game.turnSystem.elapsedTurns + 1;
  if (endedTurns < game.config.MAX_TURNS) return null;
  const winners: Player[] = [];
  let highestVP = -1;
  for (const player of game.playerSystem.players) {
    if (player.victoryPoints > highestVP) {
      highestVP = player.victoryPoints;
      winners.length = 0; // Clear the array
      winners.push(player);
    } else if (player.victoryPoints === highestVP) {
      winners.push(player);
    }
  }
  return { winners, reason: GAME_OVER_REASONS.TURN_LIMIT };
};

export const WIN_CONDITION_KEYS = {
  FIRST_TO_VP_THRESHOLD: 'VP_THRESHOLD',
  HIGHEST_VP_AT_N_TURNS: 'HIGHEST_VP_AT_N_TURNS'
} as const;

export const WinConditionsDictionary = {
  [WIN_CONDITION_KEYS.FIRST_TO_VP_THRESHOLD]: firstToNPoints,
  [WIN_CONDITION_KEYS.HIGHEST_VP_AT_N_TURNS]: highestVPAfterNTurns
} as const satisfies Record<string, WinConditionChecker>;

export type WinConditionKey = Values<typeof WIN_CONDITION_KEYS>;
