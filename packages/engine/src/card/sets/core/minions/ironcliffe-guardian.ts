import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { AirdropModifier } from '../../../../modifier/modifiers/airdrop.modifier';
import { ProtectorModifier } from '../../../../modifier/modifiers/protector.modifier';
import { VigilantModifier } from '../../../../modifier/modifiers/vigilant.modifier';
import { FACTION_IDS } from '../../../factions/factions';

export const ironcliffeGuardian: MinionBlueprint = {
  id: 'ironcliffe-guardian',
  name: 'Ironcliffe Guardian',
  description: dedent /*html*/ `
  <rt-keyword>Airdrop</rt-keyword>, <rt-keyword>Protector</rt-keyword>, <rt-keyword>Vigilant</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/ironcliffe-guardian'),
  sounds: {
    play: 'sfx_spell_immolation_b',
    attack: 'sfx_f1_ironcliffeguardian_attack_swing',
    dealDamage: 'sfx_f1_ironcliffeguardian_attack_impact',
    takeDamage: 'sfx_f1_ironcliffeguardian_hit',
    death: 'sfx_f1_ironcliffeguardian_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 7,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 8,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new AirdropModifier(game, card));
    await card.modifiers.add(new ProtectorModifier(game, card));
    await card.modifiers.add(new VigilantModifier(game, card));
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
