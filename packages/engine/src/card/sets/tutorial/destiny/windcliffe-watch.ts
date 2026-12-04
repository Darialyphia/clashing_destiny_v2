import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';

export const tutorialWindcliffeWatch: LocationBlueprint = {
  id: 'tutorial-windcliffe-watch',
  kind: CARD_KINDS.LOCATION,
  collectable: false,
  name: 'Windcliffe Watch',
  description: '',
  setId: CARD_SETS.TUTORIAL,
  rarity: RARITIES.TOKEN,
  art: defaultCardArt('locations/alcuin-library'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit() {},
  async onPlay() {}
};
