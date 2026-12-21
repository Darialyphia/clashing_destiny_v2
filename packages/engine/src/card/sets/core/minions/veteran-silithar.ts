import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt } from '../../../card-utils';
import { OverwhelmModifier } from '../../../../modifier/modifiers/overwhelm.modifier';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import { layEggWhereDestroyedModifier } from '../../../egg-utils';

export const veteranSilithar: MinionBlueprint = {
  id: 'veteran-silithar',
  name: 'Veteran Silithar',
  description: dedent /*html*/ `
  <rt-keyword>Overwhelm</rt-keyword>.
  <rt-trigger>On Destroyed</rt-trigger> Summon an <rt-card>Egg</rt-card> of <rt-card>Veteran Silithar</rt-card> where I died.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/silithar-veteran'),
  sounds: {
    play: 'sfx_screenshake',
    attack: 'sfx_neutral_silitharveteran_attack_swing',
    dealDamage: 'sfx_neutral_silitharveteran_attack_impact',
    takeDamage: 'sfx_neutral_silitharveteran_hit',
    death: 'sfx_neutral_silitharveteran_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 4,
  maxHp: 5,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new OverwhelmModifier(game, card));
    await card.modifiers.add(layEggWhereDestroyedModifier(game, card, veteranSilithar));
  },
  async onPlay() {},
  // attack evaluations count the influence Overwhelm gains
  aiHints: defaultAIMinion
};
