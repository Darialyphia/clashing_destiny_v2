import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { wallSpell } from '../../../wall-utils';
import { iceBarrier } from '../minions/ice-barrier';

const CONFIG = {
  WALLS: 2
};

export const bonechillBarrier: SpellBlueprint = {
  id: 'bonechill-barrier',
  name: 'Bonechill Barrier',
  description: dedent /*html*/ `
  Summon ${CONFIG.WALLS} <rt-card>Ice Barrier</rt-card> anywhere.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/bonechil-lbarrier'),
  sounds: {
    play: 'sfx_neutral_spelljammer_attack_swing'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  async onInit() {},
  ...wallSpell({ wall: iceBarrier, count: CONFIG.WALLS, affectsMinionInFront: true })
};
