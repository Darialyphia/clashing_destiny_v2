import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { CleaveModifier } from '../../../../modifier/modifiers/cleave.modifier';
import { VigilantModifier } from '../../../../modifier/modifiers/vigilant.modifier';
import { IntimidateModifier } from '../../../../modifier/modifiers/intimidate.modifier';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { FACTION_IDS } from '../../../factions/factions';

export const pantheran: MinionBlueprint = {
  id: 'pantheran',
  name: 'Pantheran',
  description: dedent /*html*/ `
  <rt-keyword>Cleave 3</rt-keyword>, <rt-keyword>Vigilant</rt-keyword>, <rt-keyword>Intimidate</rt-keyword>.
  <rt-trigger>On Enter</rt-trigger>: Exhaust me.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/pantheran'),
  sounds: {
    play: 'sfx_spell_ghostlightning',
    attack: 'sfx_neutral_makantorwarbeast_attack_swing',
    dealDamage: 'sfx_f6_boreanbear_attack_impact',
    takeDamage: 'sfx_f6_boreanbear_hit',
    death: 'sfx_f6_boreanbear_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 6,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 5,
  maxHp: 6,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new CleaveModifier(game, card, { amount: 3 }));
    await card.modifiers.add(new VigilantModifier(game, card));
    await card.modifiers.add(new IntimidateModifier(game, card));

    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          await card.exhaust();
        }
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
