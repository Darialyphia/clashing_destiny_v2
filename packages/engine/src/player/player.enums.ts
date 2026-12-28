import type { Values } from '@game/shared';

export const PLAYER_EVENTS = {
  PLAYER_BEFORE_DRAW: 'player_before_draw',
  PLAYER_AFTER_DRAW: 'player_after_draw',
  PLAYER_BEFORE_MANA_CHANGE: 'player_before_mana_change',
  PLAYER_AFTER_MANA_CHANGE: 'player_after_mana_change',
  PLAYER_BEFORE_SET_MANA: 'player_before_set_mana',
  PLAYER_AFTER_SET_MANA: 'player_after_set_mana',
  PLAYER_BEFORE_GAIN_VICTORY_POINT: 'player_before_gain_victory_point',
  PLAYER_AFTER_GAIN_VICTORY_POINT: 'player_after_gain_victory_point',
  PLAYER_BEFORE_GAIN_EXP: 'player_before_gain_exp',
  PLAYER_AFTER_GAIN_EXP: 'player_after_gain_exp',
  PLAYER_BEFORE_LEVEL_UP: 'player_before_level_up',
  PLAYER_AFTER_LEVEL_UP: 'player_after_level_up',
  PLAYER_AFTER_PREDICT: 'player_after_predict'
} as const;
export type PlayerEvent = Values<typeof PLAYER_EVENTS>;
