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
