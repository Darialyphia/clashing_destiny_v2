import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleAllyMinionTargetRules } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { EmpoweredModifier } from '../../../../modifier/modifiers/empowered.modifier';
import { ChannelModifier } from '../../../../modifier/modifiers/channel.modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { channelTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import { evaluateStatBuff } from '../../../../ai/evaluation';
import { evaluateBestTarget, pickTarget } from '../../../../ai/targeting';
import { targetedAbilityHints } from '../../../../ai/ability-hints';

const CONFIG = {
  ENEMY_DEBUFF: { cmd: -1, atk: -1, hp: -1 }
};

const isSwapTarget = (card: MinionCard) => (minion: MinionCard) =>
  !minion.equals(card) && minion.canMove && minion.isOnBattlefield;

const swap: MinionTargeting = {
  getCandidates: (game, card) =>
    singleAllyMinionTargetRules.getCandidates(game, card, isSwapTarget(card)),
  // I end up where the ally was: the enemies there are debuffed
  evaluate: (game, card, target) =>
    card.player.enemyMinions
      .filter(enemy => enemy.location === target.location)
      .reduce(
        (total, enemy) =>
          total + evaluateStatBuff(game, card.player, enemy, CONFIG.ENEMY_DEBUFF),
        0
      )
};

export const zephyr: MinionBlueprint = {
  id: 'zephyr',
  name: 'Zephyr',
  description: dedent /*html*/ `
  <rt-keyword>Channel</rt-keyword>: <rt-keyword>Empower me<rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/zephyr'),
  sounds: {
    play: 'sfx_spell_ghostlightning',
    attack: 'sfx_f3_orbweaver_attack_swing',
    dealDamage: 'sfx_f3_orbweaver_impact',
    takeDamage: 'sfx_f3_orbweaver_hit',
    death: 'sfx_f3_orbweaver_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 3,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [
    {
      id: 'zephyr-ability',
      label: 'Move me and debuff enemies',
      description:
        '<rt-keyword>Disempower</rt-keyword> me. Swap my position with an ally minion at a battlefield, then give enemies at this battlefield -1/-1/-1.',
      manaCost: 1,
      canUse: (game, card) =>
        card.modifiers.has(EmpoweredModifier) &&
        singleAllyMinionTargetRules.canPlay(game, card, isSwapTarget(card)),
      getTargets: (game, card) =>
        singleAllyMinionTargetRules.getTargets({
          game,
          card,
          predicate: isSwapTarget(card),
          aiHints: {
            shouldPick: pickTarget(swap)
          },
          timeoutFallback: []
        }),
      async onResolve(game, card, targets) {
        const target = targets.cards[0] as MinionCard;
        if (!target) return;

        await card.modifiers.remove(EmpoweredModifier);

        await card.player.boardSide.swapMinionPositions(card, target);

        const enemies = card.player.enemyMinions.filter(
          minion => minion.location === card.location
        );

        for (const enemy of enemies) {
          await enemy.modifiers.add(
            new SimpleStatsBuffModifier('zephyr-debuff', game, card, {
              ...CONFIG.ENEMY_DEBUFF
            })
          );
        }
      },
      aiHints: targetedAbilityHints(swap)
    }
  ],
  async onInit(game, card) {
    await card.modifiers.add(
      new ChannelModifier('zephyr-channel', game, card, {
        async handler() {
          if (card.modifiers.has(EmpoweredModifier)) return;
          await card.modifiers.add(new EmpoweredModifier(game, card));
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // the Channel is only worth something until I am Empowered
    channelTrait((game, card) =>
      card.modifiers.has(EmpoweredModifier) ? 0 : evaluateBestTarget(game, card, swap)
    )
  )
};
