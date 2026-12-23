import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  formatStatsBuff,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { evaluateStatBuff } from '../../../../ai/evaluation';
import { onEnterTargetTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import { pickTarget } from '../../../../ai/targeting';
import { FACTION_IDS } from '../../../factions/factions';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { UntilEndOfTurnModifierMixin } from '../../../../modifier/mixins/until-end-of-turn.mixin';

const CONFIG = {
  BUFF: { cmd: 1, atk: 0, hp: 0 }
};

const rallyAlly: MinionTargeting = {
  getCandidates: (game, card) =>
    singleAllyMinionTargetRules.getCandidates(game, card, c => !c.equals(card)),
  // influence that only lasts this turn is wasted on a minion that can no longer score
  evaluate: (game, card, target) =>
    target.isExhausted
      ? 0
      : evaluateStatBuff(game, card.player, target, CONFIG.BUFF, { thisTurnOnly: true })
};

export const dawnbellWarden: MinionBlueprint = {
  id: 'dawnbell-warden',
  name: 'Dawnbell Warden',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Give another ally minion ${formatStatsBuff(CONFIG.BUFF)} this turn.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/dawnbell-warden'),
  sounds: {
    play: 'sfx_spell_immolation_b',
    attack: 'sfx_f1_silvermanevanguard_attack_swing',
    dealDamage: 'sfx_f1_silvermanevanguard_attack_impact',
    takeDamage: 'sfx_f1_silvermanevanguard_hit',
    death: 'sfx_f1_silvermanevanguard_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 3,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          const hasTarget = singleAllyMinionTargetRules.canPlay(
            game,
            card,
            c => !c.equals(card)
          );
          if (!hasTarget) return;
          const target = await singleAllyMinionTargetRules.getTargets({
            game,
            card,
            label: 'Select another ally minion',
            canCancel: false,
            predicate: c => !c.equals(card),
            timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(
              game,
              card,
              c => !c.equals(card)
            ),
            aiHints: {
              shouldPick: pickTarget(rallyAlly)
            }
          });
          if (!target.result) return;
          const targetCard = target.result.cards[0];
          await targetCard.modifiers.add(
            new SimpleStatsBuffModifier('dawnbell-warden-buff', game, card, {
              ...CONFIG.BUFF,
              mixins: [new UntilEndOfTurnModifierMixin(game)]
            })
          );
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(defaultAIMinion, onEnterTargetTrait(rallyAlly))
};
