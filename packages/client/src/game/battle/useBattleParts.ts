import type { Ref } from 'vue';
import type { Battle } from './battle';
import { provideBattleFx } from './useBattleFx';
import { provideCardDetails } from './useCardDetails';
import { provideChoices } from './useChoices';
import { provideHandTuck } from './useHandTuck';
import { provideImpacts } from './useImpacts';
import { providePanels } from './usePanels';
import { provideSpotlight } from './useSpotlight';
import { provideUnitMotion } from './useUnitMotion';

/** What the table needs that doesn't depend on where the game comes from. The rest is up to the caller. */
export const provideBattleParts = (battle: Readonly<Ref<Battle>>) => {
  const fx = provideBattleFx();
  const impacts = provideImpacts(battle, fx);
  const motion = provideUnitMotion(battle, impacts, fx);
  const spotlight = provideSpotlight(fx);
  const details = provideCardDetails();
  const choices = provideChoices(details);
  const panels = providePanels(details, choices);
  provideHandTuck();
  return { fx, impacts, motion, spotlight, details, choices, panels };
};
export type BattleParts = ReturnType<typeof provideBattleParts>;
