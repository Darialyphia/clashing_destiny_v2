import type { TutorialSpeaker } from '@game/engine/src/tutorial/v2/tutorial';

// The cast of the missions, see docs/tutorial-plan.md (Narrative and cast)
export const SPEAKERS = {
  // Argeon's second-in-command, who speaks every instruction. His name and sprite are not final
  lieutenant: { name: 'Lieutenant', portrait: 'arclyte-sentinel' },
  kaleos: { name: 'Kaleos Xaan', portrait: 'kaleos-xaan' },
  // minions on the board speak through a bubble on their own card, without a portrait
  windbladeAdept: { name: 'Windblade Adept' },
  silverguardKnight: { name: 'Silverguard Knight' }
} satisfies Record<string, TutorialSpeaker>;

// where the Lieutenant speaks from: a corner, off the board
export const LIEUTENANT_CORNER = {
  type: 'screen',
  left: '2%',
  bottom: '8%'
} as const;

// the Lieutenant above our deck, from Mission 3 on: in the bottom-left corner,
// the box grows over the mana as it gets taller
export const LIEUTENANT_ABOVE_DECK = {
  type: 'screen',
  right: '2%',
  bottom: '24%'
} as const;

export const KALEOS_CORNER = {
  type: 'screen',
  right: '22%',
  top: '35%'
} as const;
