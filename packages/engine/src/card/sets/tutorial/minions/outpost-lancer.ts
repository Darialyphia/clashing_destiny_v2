import { defaultAIMinion } from '../../../../ai/hint-personas';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

export const tutorialOutpostLancer: MinionBlueprint = {
  id: 'tutorial-outpost-lancer',
  name: 'Outpost Lancer',
  description: '',
  collectable: false,
  setId: CARD_SETS.TUTORIAL,
  art: defaultCardArt('minions/f1_sunbreaker'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_f1_sunriser_attack_swing',
    dealDamage: 'sfx_f1_sunriser_attack_impact',
    takeDamage: 'sfx_f1_sunriser_hit_noimpact',
    death: 'sfx_f1_sunriser_death_alt'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit() {},
  async onPlay() {},
  aiHints: defaultAIMinion
};
