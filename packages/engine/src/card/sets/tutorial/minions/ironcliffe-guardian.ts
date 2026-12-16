import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { ProtectorModifier } from '../../../../modifier/modifiers/protector.modifier';
import { FACTION_IDS } from '../../../factions/factions';

export const tutorialIroncliffeGuardian: MinionBlueprint = {
  id: 'tutorial-ironcliffe-guardian',
  name: 'Ironcliffe Guardian',
  description: dedent /*html*/ `
  <rt-keyword>Protector</rt-keyword>.
  `,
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
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 7,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new ProtectorModifier(game, card));
  },
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    shouldScore: () => 1,
    getThreatScore: () => 1
  }
};
