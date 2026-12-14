import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { DoubleAttackModifier } from '../../../../modifier/modifiers/double-attack.modifier';
import { FlankingModifier } from '../../../../modifier/modifiers/flanking.modifier';
import { ProtectorModifier } from '../../../../modifier/modifiers/protector.modifier';

export const trinityWing: MinionBlueprint = {
  id: 'trinity-wing',
  name: 'Trinity Wing',
  description: dedent /*html*/ `
  <rt-keyword>Protector</rt-keyword>, <rt-keyword>Flanking</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/trinity-wing'),
  sounds: {
    play: 'sfx_unit_deploy_2',
    attack: 'sfx_spell_blindscorch',
    dealDamage: 'sfx_f2_lanternfox_attack_impact',
    takeDamage: 'sfx_f2_jadeogre_hit',
    death: 'sfx_f6_draugarlord_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 6,
  manaSupply: 3,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new ProtectorModifier(game, card));
    await card.modifiers.add(new FlankingModifier(game, card));
  },
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    getThreatScore: () => 1
  }
};
