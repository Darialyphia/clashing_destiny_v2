import { defaultAIMinion } from '../../../../ai/hint-personas';
import { FlankingModifier } from '../../../../modifier/modifiers/flanking.modifier';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

export const whiteWyvern: MinionBlueprint = {
  id: 'white-wyvern',
  name: 'White Wyvern',
  description: '<rt-keyword>Flanking</rt-keyword>.',
  collectable: false,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/white-wyvern'),
  sounds: {
    play: 'sfx_spell_amplification',
    attack: 'sfx_neutral_grimrock_attack_swing',
    dealDamage: 'sfx_neutral_earthwalker_attack_impact',
    takeDamage: 'sfx_neutral_earthwalker_hit',
    death: 'sfx_neutral_serpenti_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 4,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new FlankingModifier(game, card));
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
