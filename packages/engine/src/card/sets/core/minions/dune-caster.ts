import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  singleAllyMinionTargetRules,
  formatStatsBuff
} from '../../../card-utils';
import { EphemeralModifier } from '../../../../modifier/modifiers/ephemeral.modifier';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { windDervish } from './wind-dervish';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { onEnterTargetTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import { evaluateStatBuff, evaluateDestroy } from '../../../../ai/evaluation';
import { pickTarget } from '../../../../ai/targeting';

const CONFIG = {
  BUFF: { cmd: 0, atk: 1, hp: 2 }
};

const empowerDervish: MinionTargeting = {
  getCandidates: (game, card) =>
    singleAllyMinionTargetRules.getCandidates(
      game,
      card,
      minion => minion.blueprintId === windDervish.id
    ),
  evaluate: (game, card, target) => {
    const buffValue = evaluateStatBuff(game, card.player, target, CONFIG.BUFF);
    // removing Ephemeral saves the Dervish from being banished at the end of the turn
    const savedValue = target.modifiers.has(EphemeralModifier)
      ? -evaluateDestroy(game, card.player, target)
      : 0;
    return buffValue + savedValue;
  }
};

export const duneCaster: MinionBlueprint = {
  id: 'dune-caster',
  name: 'Dune Caster',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger>: Give an ally <rt-card>Wind Dervish</rt-card> ${formatStatsBuff(CONFIG.BUFF)} and remove <rt-keyword>Ephemeral</rt-keyword> from it.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/dune-caster'),
  sounds: {
    play: 'sfx_spell_ghostlightning',
    attack: 'sfx_f3_dunecaster_attack_swing',
    dealDamage: 'sfx_f3_dunecaster_impact',
    takeDamage: 'sfx_f3_dunecaster_hit',
    death: 'sfx_f3_dunecaster_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 2,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        handler: async () => {
          const hasTarget = singleAllyMinionTargetRules.canPlay(
            game,
            card,
            minion => minion.blueprintId === windDervish.id
          );
          if (!hasTarget) return;

          const targetResult = await singleAllyMinionTargetRules.getTargets({
            game,
            card,
            timeoutFallback: [],
            canCancel: true,
            label: 'Select an ally Wind Dervish',
            predicate(c) {
              return c.blueprintId === windDervish.id;
            },
            aiHints: {
              shouldPick: pickTarget(empowerDervish)
            }
          });

          if (targetResult.cancelled) return;
          const target = targetResult.result.cards[0];
          if (!target) return;
          await target.modifiers.add(
            new SimpleStatsBuffModifier('dune-caster-buff', game, card, {
              ...CONFIG.BUFF
            })
          );
          await target.modifiers.remove(EphemeralModifier);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEnterTargetTrait(empowerDervish, { optional: true })
  )
};
