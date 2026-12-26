import { defaultAIMinion } from '../../../../ai/hint-personas';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

export const winterMaerid: MinionBlueprint = {
  id: 'winter-maerid',
  name: 'Winter Maerid',
  description: '',
  collectable: false,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/winter-maerid'),
  sounds: {
    play: 'sfx_spell_amplification',
    attack: 'sfx_f6_waterelemental_attack_swing',
    dealDamage: 'sfx_f6_waterelemental_attack_impact',
    takeDamage: 'sfx_f6_waterelemental_hit',
    death: 'sfx_f6_waterelemental_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 2,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit() {},
  async onPlay() {},
  aiHints: defaultAIMinion
};
