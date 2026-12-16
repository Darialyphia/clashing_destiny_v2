import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { FlankingModifier } from '../../../../modifier/modifiers/flanking.modifier';
import { InstantMoveModifier } from '../../../../modifier/modifiers/instant-move.modifier';

export const wingsOfParadise: MinionBlueprint = {
  id: 'wings-of-paradise',
  name: 'Wings of Paradise',
  description: dedent /*html*/ `
  <rt-keyword>Flanking</rt-keyword>, <rt-keyword>Instant Move</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/wings-of-paradise'),
  sounds: {
    play: 'sfx_neutral_ubo_attack_swing',
    attack: 'sfx_neutral_wingsofparadise_attack_swing',
    dealDamage: 'sfx_neutral_wingsofparadise_attack_impact',
    takeDamage: 'sfx_neutral_wingsofparadise_hit',
    death: 'sfx_neutral_wingsofparadise_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 1,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 1,
  commandment: 3,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new FlankingModifier(game, card));
    await card.modifiers.add(new InstantMoveModifier(game, card));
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
