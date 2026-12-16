import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { InstantMoveModifier } from '../../../../modifier/modifiers/instant-move.modifier';

export const miniJax: MinionBlueprint = {
  id: 'mini-jax',
  name: 'Mini-Jax',
  description: dedent /*html*/ `<rt-keyword>Instant Move</rt-keyword>`,
  collectable: false,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/minijax'),
  sounds: {
    play: 'sfx_unit_deploy',
    attack: 'sfx_neutral_jaxtruesight_attack_swing',
    dealDamage: 'sfx_neutral_jaxtruesight_attack_impact',
    takeDamage: 'sfx_neutral_firespitter_hit',
    death: 'sfx_neutral_jaxtruesight_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 1,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 1,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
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
