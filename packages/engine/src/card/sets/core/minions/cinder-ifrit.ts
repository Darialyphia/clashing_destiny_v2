import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { BurnModifier } from '../../../../modifier/modifiers/burn.modifier';
import { AbilityDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { onEnterTrait } from '../../../../ai/minion-traits';
import { evaluateBurn, evaluateDamage } from '../../../../ai/evaluation';

const CONFIG = {
  BURN: 2
};

export const cinderIfrit: MinionBlueprint = {
  id: 'cinder-ifrit',
  name: 'Cinder Ifrit',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger>: Enemy minions gain <rt-keyword>Burn ${CONFIG.BURN}</rt-keyword> then take damage equal to their <rt-keyword>Burn</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/cinder-ifrit'),
  sounds: {
    play: 'sfx_unit_deploy_2',
    attack: 'sfx_neutral_golemdragonbone_attack_swing',
    dealDamage: 'sfx_neutral_golemdragonbone_impact',
    takeDamage: 'sfx_neutral_golemdragonbone_hit',
    death: 'sfx_neutral_golemdragonbone_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 8,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 6,
  maxHp: 6,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          for (const enemy of card.player.enemyMinions) {
            await enemy.modifiers.add(
              new BurnModifier(game, card, { stacks: CONFIG.BURN })
            );
          }
          const burningEnemies = card.player.enemyMinions
            .map(enemy => ({ enemy, burn: enemy.modifiers.get(BurnModifier) }))
            .filter(({ burn }) => !!burn && burn.stacks > 0);

          for (const { enemy, burn } of burningEnemies) {
            await enemy.takeDamage(card, new AbilityDamage(burn!.stacks));
          }
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // every enemy takes damage equal to its Burn once it gained more
    onEnterTrait((game, card) =>
      card.player.enemyMinions.reduce((total, enemy) => {
        const burn = (enemy.modifiers.get(BurnModifier)?.stacks ?? 0) + CONFIG.BURN;
        return (
          total +
          evaluateBurn(card.player, enemy, CONFIG.BURN) +
          evaluateDamage(game, card.player, enemy, new AbilityDamage(burn))
        );
      }, 0)
    )
  )
};
