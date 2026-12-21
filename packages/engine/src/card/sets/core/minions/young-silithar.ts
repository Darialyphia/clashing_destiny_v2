import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { defaultCardArt } from '../../../card-utils';
import { defaultAIMinion } from '../../../../ai/hint-personas';
import { layEggWhereDestroyedModifier } from '../../../egg-utils';

export const youngSilithar: MinionBlueprint = {
  id: 'young-silithar',
  name: 'Young Silithar',
  description: dedent /*html*/ `
  <rt-trigger>On Destroyed</rt-trigger> Summon an <rt-card>Egg</rt-card> of <rt-card>Young Silithar</rt-card> where I died.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/young-silithar'),
  sounds: {
    play: 'sfx_screenshake',
    attack: 'sfx_neutral_komodocharger_attack_swing',
    dealDamage: 'sfx_neutral_komodocharger_attack_impact',
    takeDamage: 'sfx_neutral_komodocharger_hit',
    death: 'sfx_neutral_komodocharger_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.MAGMAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(layEggWhereDestroyedModifier(game, card, youngSilithar));
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
