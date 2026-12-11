import {
  GAME_STATUS,
  GAME_TYPES,
  type GameStatus,
  type GameType
} from './game.constants';

// friendly challenges are private games between Friends, their replay is not kept
const REPLAYED_GAME_TYPES: GameType[] = [GAME_TYPES.MATCHMAKING, GAME_TYPES.LOBBY];

export const canHaveReplay = (game: { type?: GameType; status: GameStatus }) =>
  game.status === GAME_STATUS.FINISHED &&
  !!game.type &&
  REPLAYED_GAME_TYPES.includes(game.type);
