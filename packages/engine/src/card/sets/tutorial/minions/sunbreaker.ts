import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OverwhelmModifier } from '../../../../modifier/modifiers/overwhelm.modifier';
import { FACTION_IDS } from '../../../factions/factions';

export const tutorialSunbreaker: MinionBlueprint = {
  id: 'tutorial-sunbreaker',
  name: 'Sunbreaker',
  description: dedent /*html*/ `
  <rt-keyword>Overwhelm</rt-keyword>.
  `,
  collectable: false,
  setId: CARD_SETS.TUTORIAL,
  art: defaultCardArt('minions/sunbreaker'),
  sounds: {
    play: 'sfx_ui_booster_packexplode',
    attack: 'sfx_f1_sunriser_attack_swing',
    dealDamage: 'sfx_f1_sunriser_attack_impact',
    takeDamage: 'sfx_f1_sunriser_hit_noimpact',
    death: 'sfx_f1_sunriser_death_alt'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 4,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new OverwhelmModifier(game, card));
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
