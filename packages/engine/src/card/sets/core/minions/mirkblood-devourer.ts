import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { OnKillModifier } from '../../../../modifier/modifiers/on-kill.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';

export const mirkbloodDevourer: MinionBlueprint = {
  id: 'mirkblood-devourer',
  name: 'Mirkblood Devourer',
  description: dedent /*html*/ `
  <rt-trigger>On Kill</rt-trigger> Gains the Attack and Influence of the destroyed minion.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/mirkblood-devourer'),
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.EPIC,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnKillModifier(game, card, {
        async handler(event) {
          const destroyed = event.data.target;
          const atk = destroyed.atk;
          const cmd = destroyed.commandment;

          await card.modifiers.add(
            new SimpleStatsBuffModifier('mirkblood-devourer-buff', game, card, {
              isUnique: false,
              atk,
              cmd,
              hp: 0
            })
          );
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
