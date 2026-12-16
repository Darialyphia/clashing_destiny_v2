import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { EphemeralModifier } from '../../../../modifier/modifiers/ephemeral.modifier';
import { OnDeathModifier } from '../../../../modifier/modifiers/on-death.modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';

export const cursedDervish: MinionBlueprint = {
  id: 'cursed-dervish',
  name: 'Cursed Dervish',
  description: dedent /*html*/ `
  <rt-trigger>On Destroyed</rt-trigger> Give <rt-keyword>Ephemeral</rt-keyword> to an enemy minion.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/cursed-dervish'),
  sounds: {
    play: 'sfx_spell_icepillar_melt',
    attack: 'sfx_f6_seismicelemental_attack_impact',
    dealDamage: 'sfx_f2_lanternfox_death',
    takeDamage: 'sfx_neutral_golembloodshard_hit',
    death: 'sfx_f2_lanternfox_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 3,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 1,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnDeathModifier<MinionCard>(game, card, {
        async handler() {
          if (!singleEnemyMinionTargetRules.canPlay(game, card)) return;

          const result = await singleEnemyMinionTargetRules.getTargets({
            game,
            card,
            label: 'Select an enemy minion to inflict Ephemeral',
            aiHints: {
              shouldPick: () => 1
            },
            timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
              game,
              card,
              () => true
            )
          });
          if (result.cancelled) return;

          const target = result.result.cards[0];
          if (!target) return;
          await target.modifiers.add(new EphemeralModifier(game, card));
        }
      })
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
