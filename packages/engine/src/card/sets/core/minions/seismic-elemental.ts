import { defaultAIMinion } from '../../../../ai/hint-personas';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

export const seismicElemental: MinionBlueprint = {
  id: 'seismic-elemental',
  name: 'Seismic Elemental',
  description: '',
  collectable: false,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/seismic-elemental'),
  sounds: {
    play: 'sfx_spell_amplification',
    attack: 'sfx_f6_seismicelemental_attack_swing',
    dealDamage: 'sfx_f6_seismicelemental_attack_impact',
    takeDamage: 'sfx_f6_seismicelemental_hit',
    death: 'sfx_f6_seismicelemental_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 5,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 6,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit() {},
  async onPlay() {},
  aiHints: defaultAIMinion
};
