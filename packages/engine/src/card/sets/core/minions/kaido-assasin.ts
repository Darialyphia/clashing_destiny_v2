import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { BackstabModifier } from '../../../../modifier/modifiers/backstab.modifier';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  BACKSTAB: 1
};

export const kaidoAssassin: MinionBlueprint = {
  id: 'kaido-assassin',
  name: 'Kaido Assasin',
  description: dedent /*html*/ `
  <rt-keyword>Backstab ${CONFIG.BACKSTAB}</rt-keyword>
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/kaido-assasin'),
  sounds: {
    play: 'sfx_spell_deathstrikeseal',
    attack: 'sfx_f2_kaidoassassin_attack_swing',
    dealDamage: 'sfx_f2_kaidoassassin_attack_impact',
    takeDamage: 'sfx_f2_kaidoassassin_hit',
    death: 'sfx_f2_kaidoassassin_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 2,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new BackstabModifier(game, card, { amount: CONFIG.BACKSTAB })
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
