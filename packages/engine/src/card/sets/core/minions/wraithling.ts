import { defaultAIMinion } from '../../../../ai/hint-personas';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

export const wraithling: MinionBlueprint = {
  id: 'wraithling',
  name: 'Wraithling',
  description: '',
  collectable: false,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/wraithling'),
  sounds: {
    play: 'sfx_f4_blacksolus_death',
    attack: 'sfx_f4_crawler_attack_swing',
    dealDamage: 'sfx_f4_crawler_hit',
    takeDamage: 'sfx_f4_crawler_attack_impact',
    death: 'sfx_f4_crawler_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 1,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 1,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit() {},
  async onPlay() {},
  aiHints: defaultAIMinion
};
