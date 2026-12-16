import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';
import { OnKillModifier } from '../../../../modifier/modifiers/on-kill.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { onKillTrait } from '../../../../ai/minion-traits';
import { evaluateStatBuff } from '../../../../ai/evaluation';
import type { MinionCard } from '../../../entities/minion.entity';

export const mirkbloodDevourer: MinionBlueprint = {
  id: 'mirkblood-devourer',
  name: 'Mirkblood Devourer',
  description: dedent /*html*/ `
  <rt-trigger>On Kill</rt-trigger> Gains the Attack and Influence of the destroyed minion.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/mirkblood-devourer'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_neutral_mirkblooddevourer_attack_swing',
    dealDamage: 'sfx_neutral_mirkblooddevourer_attack_impact',
    takeDamage: 'sfx_neutral_mirkblooddevourer_hit',
    death: 'sfx_neutral_mirkblooddevourer_death'
  },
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
          const destroyed = event.data.card as MinionCard;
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
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onKillTrait((game, card, target) =>
      evaluateStatBuff(game, card.player, card, {
        atk: target.atk,
        cmd: target.commandment
      })
    )
  )
};
