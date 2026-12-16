import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

export const tutorialSunforgeColossus: MinionBlueprint = {
  id: 'tutorial-sunforge-colossus',
  name: 'Sunforge Colossus',
  description: '',
  collectable: false,
  setId: CARD_SETS.TUTORIAL,
  art: defaultCardArt('minions/ironcliffe-guardian'),
  sounds: {
    play: 'sfx_spell_immolation_b',
    attack: 'sfx_f1_ironcliffeguardian_attack_swing',
    dealDamage: 'sfx_f1_ironcliffeguardian_attack_impact',
    takeDamage: 'sfx_f1_ironcliffeguardian_hit',
    death: 'sfx_f1_ironcliffeguardian_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 12,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 6,
  maxHp: 9,
  commandment: 5,
  canPlay: () => true,
  abilities: [],
  async onInit() {},
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    shouldScore: () => 1,
    getThreatScore: () => 1
  }
};
