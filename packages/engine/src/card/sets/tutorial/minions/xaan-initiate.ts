import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

export const tutorialXaanInitiate: MinionBlueprint = {
  id: 'tutorial-xaan-initiate',
  name: 'Xaan Initiate',
  description: '',
  collectable: false,
  setId: CARD_SETS.TUTORIAL,
  art: defaultCardArt('minions/calligrapher'),
  sounds: {
    play: 'sfx_spell_deathstrikeseal',
    attack: 'sfx_f2_jadeogre_attack_swing',
    dealDamage: 'sfx_f2_jadeogre_attack_impact',
    takeDamage: 'sfx_f2_jadeogre_hit',
    death: 'sfx_f2_jadeogre_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 2,
  commandment: 2,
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
