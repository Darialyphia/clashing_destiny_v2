import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { wallSpell } from '../../../wall-utils';
import { frostWell } from '../minions/frost-well';

const CONFIG = {
  WALLS: 2
};

export const gravityWell: SpellBlueprint = {
  id: 'gravity-well',
  name: 'Gravity Well',
  description: dedent /*html*/ `
  Summon ${CONFIG.WALLS} <rt-card>Frost Well</rt-card> anywhere.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/gravity-well'),
  sounds: {
    play: 'sfx_spell_manavortex'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  async onInit() {},
  ...wallSpell({
    wall: frostWell,
    count: CONFIG.WALLS,
    affectsMinionInFront: true,
    preventsScoringInFront: true
  })
};
