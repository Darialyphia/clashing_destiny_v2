import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { ZealModifier } from '../../../../modifier/modifiers/zeal.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { CleaveModifier } from '../../../../modifier/modifiers/cleave.modifier';

export const eonboundRecruit: MinionBlueprint = {
  id: 'eonbound-recruit',
  name: 'Eonbound Recruit',
  description: dedent /*html*/ `
  <rt-keyword>Zeal 2</rt-keyword>: I have <rt-keyword>Cleave 1</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/eonbound-recruit'),
  sounds: {
    play: 'sfx_spell_immolation_b',
    attack: 'sfx_f1_silverguardsquire_attack_swing',
    dealDamage: 'sfx_f1_silverguardsquire_attack_impact',
    takeDamage: 'sfx_f1_silverguardsquire_hit',
    death: 'sfx_f1_silverguardsquire_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 3,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new ZealModifier('eonbound-recruit-zeal', game, card, {
        amount: 2,
        zealedModifiers: [new CleaveModifier(game, card, { amount: 1 })]
      })
    );
  },
  async onPlay() {},
  aiHints: {
    shouldPlay: () => 1,
    shouldAttack: () => 1,
    shouldMove: () => 1,
    getThreatScore: () => 1
  }
};
