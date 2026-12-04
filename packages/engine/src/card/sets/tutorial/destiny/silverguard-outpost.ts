import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';

export const tutorialSilverguardOutpost: LocationBlueprint = {
  id: 'tutorial-silverguard-outpost',
  kind: CARD_KINDS.LOCATION,
  collectable: false,
  name: 'Silverguard Outpost',
  description: '',
  setId: CARD_SETS.TUTORIAL,
  rarity: RARITIES.TOKEN,
  art: defaultCardArt('locations/silverguard-outpost'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit() {},
  async onPlay() {}
};
