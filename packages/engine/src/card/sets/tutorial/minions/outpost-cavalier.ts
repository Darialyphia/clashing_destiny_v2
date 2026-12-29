import { defaultAIMinion } from '../../../../ai/hint-personas';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

export const tutorialOutpostCavalier: MinionBlueprint = {
  id: 'tutorial-outpost-cavalier',
  name: 'Outpost Cavalier',
  description: '',
  collectable: false,
  setId: CARD_SETS.TUTORIAL,
  art: defaultCardArt('minions/arclyte-sentinel'),
  sounds: {
    play: 'sfx_spell_immolation_b',
    attack: 'sfx_f2_stormkage_attack_swing',
    dealDamage: 'sfx_f2_mage4winds_impact',
    takeDamage: 'sfx_f2_stormkage_hit',
    death: 'sfx_f2_stormkage_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit() {},
  async onPlay() {},
  aiHints: defaultAIMinion
};
