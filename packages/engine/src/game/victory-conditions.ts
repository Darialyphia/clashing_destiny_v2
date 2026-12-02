import type { Values } from '@game/shared';
import type { Player } from '../player/player.entity';
import type { Game } from './game';

export type WinConditionChecker = (game: Game) => Player[];

const firstToNPoints: WinConditionChecker = (game: Game) => {
  const winners: Player[] = [];
  for (const player of game.playerSystem.players) {
    if (player.victoryPoints >= game.config.VICTORY_POINTS_TO_WIN) {
      winners.push(player);
    }
  }
  if (!winners.length && game.turnSystem.elapsedTurns >= game.config.MAX_TURNS) {
    return highestVPAfterNTurns(game);
  }

  return winners;
};

const highestVPAfterNTurns: WinConditionChecker = (game: Game) => {
  if (game.turnSystem.elapsedTurns < game.config.MAX_TURNS) return [];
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
  return winners;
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
