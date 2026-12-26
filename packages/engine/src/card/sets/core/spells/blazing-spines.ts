import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { wallSpell } from '../../../wall-utils';
import { frigidSpines } from '../minions/frigid-spines';

const CONFIG = {
  WALLS: 2
};

export const blazingSpines: SpellBlueprint = {
  id: 'blazing-spines',
  name: 'Blazing Spines',
  description: dedent /*html*/ `
  Summon ${CONFIG.WALLS} <rt-card>Frigid Spines</rt-card> anywhere.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/blazing-spines'),
  sounds: {
    play: 'sfx_f6_ancientgrove_attack_impact'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  async onInit() {},
  ...wallSpell({ wall: frigidSpines, count: CONFIG.WALLS })
};
