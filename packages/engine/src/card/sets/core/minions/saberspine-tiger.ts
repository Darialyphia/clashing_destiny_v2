import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { AttackerModifier } from '../../../../modifier/modifiers/attacker.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { InstantMoveModifier } from '../../../../modifier/modifiers/instant-move.modifier';

const CONFIG = {
  ATTACKER: 1
};

export const saberspineTiger: MinionBlueprint = {
  id: 'saberspine-tiger',
  name: 'Saberspine Tiger',
  description: dedent /*html*/ `
  <rt-keyword>Instant Move</rt-keyword>, <rt-keyword>Attacker ${CONFIG.ATTACKER}</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/saberspine-tiger'),
  sounds: {
    play: 'sfx_unit_deploy_1',
    attack: 'sfx_f6_boreanbear_attack_swing',
    dealDamage: 'sfx_neutral_beastsaberspinetiger_attack_impact',
    takeDamage: 'sfx_neutral_beastsaberspinetiger_hit',
    death: 'sfx_neutral_beastsaberspinetiger_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 2,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new InstantMoveModifier(game, card));
    await card.modifiers.add(
      new AttackerModifier(game, card, { amount: CONFIG.ATTACKER })
    );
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
