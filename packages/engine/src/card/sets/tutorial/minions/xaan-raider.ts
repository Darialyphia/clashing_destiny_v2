import { defaultAIMinion } from '../../../../ai/hint-personas';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

export const tutorialXaanRaider: MinionBlueprint = {
  id: 'tutorial-xaan-raider',
  name: 'Xaan Raider',
  description: '',
  collectable: false,
  setId: CARD_SETS.TUTORIAL,
  art: defaultCardArt('minions/bloodbound-invader'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_neutral_mirkblooddevourer_attack_swing',
    dealDamage: 'sfx_neutral_mirkblooddevourer_attack_impact',
    takeDamage: 'sfx_neutral_mirkblooddevourer_hit',
    death: 'sfx_neutral_mirkblooddevourer_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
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
