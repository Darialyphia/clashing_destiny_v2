import type { TutorialSpeaker } from '@game/engine/src/tutorial/v2/tutorial';

// The cast of the missions
export const SPEAKERS = {
  // nobody in the story: the first thing a new player reads
  welcome: { name: 'Welcome to Duelyst Dominion!' },
  // Argeon's second-in-command, who speaks every instruction. His name and sprite are not final
  lieutenant: { name: 'Lieutenant', portrait: 'arclyte-sentinel' },
  kaleos: { name: 'Kaleos Xaan', portrait: 'kaleos-xaan' }
} satisfies Record<string, TutorialSpeaker>;

// where the Lieutenant speaks from: a corner, off the board
export const LIEUTENANT_CORNER = {
  type: 'screen',
  left: '2%',
  bottom: '8%'
} as const;

export const KALEOS_CORNER = {
  type: 'screen',
  right: '22%',
  top: '35%'
} as const;
