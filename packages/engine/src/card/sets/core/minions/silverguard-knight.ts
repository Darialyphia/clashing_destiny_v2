import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { ProtectorModifier } from '../../../../modifier/modifiers/protector.modifier';
import { ZealModifier } from '../../../../modifier/modifiers/zeal.modifier';
import { DefenderModifier } from '../../../../modifier/modifiers/defender.modifier';
import { FACTION_IDS } from '../../../factions/factions';

export const silverGuardKnight: MinionBlueprint = {
  id: 'silverguard-knight',
  name: 'Silverguard Knight',
  description: dedent /*html*/ `
  <rt-keyword>Protector</rt-keyword>.
  <rt-keyword>Zeal 2</rt-keyword>: I gain <rt-keyword>Protector</rt-keyword> and <rt-keyword>Defender 2</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/silverguard-knight'),
  sounds: {
    play: 'sfx_spell_immolation_b',
    attack: 'sfx_f1tank_attack_swing',
    dealDamage: 'sfx_f1tank_attack_impact',
    takeDamage: 'sfx_f1tank_hit',
    death: 'sfx_f1tank_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 0,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new ProtectorModifier(game, card));
    await card.modifiers.add(
      new ZealModifier('silverguard-knight-zeal', game, card, {
        amount: 2,
        zealedModifiers: [new DefenderModifier(game, card, { amount: 2 })]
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
