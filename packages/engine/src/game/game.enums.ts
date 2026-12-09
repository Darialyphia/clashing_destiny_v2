import type { Values } from '@game/shared';

export const GAME_PHASES = {
  DRAW: 'draw_phase',
  MAIN: 'main_phase',
  PLAY_CARD: 'play_card_phase',
  END: 'end_phase',
  GAME_END: 'game_end'
} as const;
export type GamePhasesDict = typeof GAME_PHASES;
export type GamePhase = Values<typeof GAME_PHASES>;

export const GAME_PHASE_EVENTS = {
  BEFORE_CHANGE_PHASE: 'game_phase_before_change_phase',
  AFTER_CHANGE_PHASE: 'game_phase_after_change_phase'
} as const;
export type GamePhaseEventName = Values<typeof GAME_PHASE_EVENTS>;

export const TURN_EVENTS = {
  TURN_START: 'turn_start',
  TURN_END: 'turn_end',
  TURN_INITATIVE_CHANGE: 'turn_initiative_change',
  TURN_PASS: 'turn_pass'
} as const;
export type TurnEventName = Values<typeof TURN_EVENTS>;

export const GAME_PHASE_TRANSITIONS = {
  DRAWN_FOR_TURN: 'drawn_for_turn',
  END_TURN: 'end_turn',
  START_TURN: 'start_turn',
  PLAYER_WON: 'player_won',
  START_PLAYING_CARD: 'start_playing_card',
  COMMIT_PLAYING_CARD: 'commit_playing_card',
  CANCEL_PLAYING_CARD: 'cancel_playing_card'
} as const;
export type GamePhaseTransition = Values<typeof GAME_PHASE_TRANSITIONS>;

// why a game ended
export const GAME_OVER_REASONS = {
  // a player reached the VP threshold
  VICTORY_POINTS: 'victory_points',
  // the last turn ended: the player(s) with the most VP win
  TURN_LIMIT: 'turn_limit',
  SURRENDER: 'surrender'
} as const;
export type GameOverReason = Values<typeof GAME_OVER_REASONS>;

export const COMBAT_STEPS = {
  DECLARE_ATTACKER: 'declare-attacker',
  DECLARE_TARGET: 'declare-target',
  REACTION: 'reaction',
  RESOLVING_COMBAT: 'resolving'
} as const;

export type CombatStep = Values<typeof COMBAT_STEPS>;

export const COMBAT_STEP_TRANSITIONS = {
  ATTACKER_DECLARED: 'attacker-declared',
  ATTACKER_TARGET_DECLARED: 'attacker-target-declared',
  ABORT_COMBAT: 'abort-combat',
  RESOLVE_COMBAT: 'resolve-combat',
  FINISHED: 'finished',
  CANCEL: 'cancel'
} as const;

export type CombatStepTransition = Values<typeof COMBAT_STEP_TRANSITIONS>;

export const SCORING_STEPS = {
  DECLARE_SCORING: 'declare-scoring',
  REACTION: 'reaction',
  RESOLVING_SCORING: 'resolving-scoring'
} as const;
export type ScoringStep = Values<typeof SCORING_STEPS>;

export const SCORING_STEP_TRANSITIONS = {
  SCORING_DECLARED: 'scoring-declared',
  ABORT_SCORING: 'abort-scoring',
  RESOLVE_SCORING: 'resolve-scoring',
  FINISHED: 'finished'
} as const;
export type ScoringStepTransition = Values<typeof SCORING_STEP_TRANSITIONS>;

export const EFFECT_TYPE = {
  CARD: 'CARD',
  ABILITY: 'ABILITY',
  RETALIATION: 'RETALIATION'
} as const;
export type EffectType = Values<typeof EFFECT_TYPE>;

export const GAME_QUESTIONS = {
  SUMMON_POSITION: 'summon_position'
};

export const INTERACTION_STATES = {
  IDLE: 'idle',
  SELECTING_CARDS_ON_BOARD: 'selecting_cards_on_board',
  SELECTING_SPACE_ON_BOARD: 'select_space_on_board',
  CHOOSING_CHAIN_EFFECT: 'choosing_chain_effect',
  CHOOSING_CARDS: 'choosing_cards',
  REARRANGING_CARDS: 'rearranging_cards',
  USING_ABILITY: 'using_ability',
  ASK_QUESTION: 'ask_question'
} as const;
export type InteractionStateDict = typeof INTERACTION_STATES;
export type InteractionState = Values<typeof INTERACTION_STATES>;

export const INTERACTION_STATE_TRANSITIONS = {
  START_SELECTING_CARDS_ON_BOARD: 'start_selecting_cards_on_board',
  COMMIT_SELECTING_CARDS_ON_BOARD: 'commit_selecting_cards_on_board',
  CANCEL_SELECTING_CARDS_ON_BOARD: 'cancel_selecting_cards_on_board',

  START_CHOOSING_CARDS: 'start_choosing_cards',
  COMMIT_CHOOSING_CARDS: 'commit_choosing_cards',
  CANCEL_CHOOSING_CARDS: 'cancel_choosing_cards',

  START_CHOOSING_CHAIN_EFFECT: 'start_choosing_chain_effect',
  COMMIT_CHOOSING_CHAIN_EFFECT: 'commit_choosing_chain_effect',
  CANCEL_CHOOSING_CHAIN_EFFECT: 'cancel_choosing_chain_effect',

  START_USING_ABILITY: 'start_using_ability',
  COMMIT_USING_ABILITY: 'commit_using_ability',
  CANCEL_USING_ABILITY: 'cancel_using_ability',

  START_ASKING_QUESTION: 'start_asking_question',
  COMMIT_ASKING_QUESTION: 'commit_asking_question',
  CANCEL_ASKING_QUESTION: 'cancel_asking_question',

  START_REARRANGING_CARDS: 'start_rearranging_cards',
  COMMIT_REARRANGING_CARDS: 'commit_rearranging_cards',
  CANCEL_REARRANGING_CARDS: 'cancel_rearranging_cards',

  START_SELECTING_SPACE_ON_BOARD: 'start_selecting_space_on_board',
  COMMIT_SELECTING_SPACE_ON_BOARD: 'commit_selecting_space_on_board',
  CANCEL_SELECTING_SPACE_ON_BOARD: 'cancel_selecting_space_on_board'
} as const;
export type InteractionStateTransition = Values<typeof INTERACTION_STATE_TRANSITIONS>;

export const INTERACTION_EVENTS = {
  INTERACTION_BEFORE_CHANGE_STATE: 'interaction_before_change_state',
  INTERACTION_AFTER_CHANGE_STATE: 'interaction_after_change_state'
} as const;

export const ANIMATIONS_NAMES = {
  IDLE: 'idle',
  BREATHING: 'breathing',
  ATTACK: 'attack',
  DEATH: 'death',
  RUN: 'run',
  HIT: 'hit',
  DEFAULT: 'default',
  ACTIVE: 'active',
  CAST_START: 'caststart',
  CAST: 'cast',
  CAST_LOOP: 'castloop',
  CAST_END: 'castend',
  PROJECTILE: 'projectile'
} as const;
export type AnimationName = Values<typeof ANIMATIONS_NAMES>;
