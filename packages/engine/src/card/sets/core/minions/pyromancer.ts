import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, singleEnemyMinionTargetRules } from '../../../card-utils';
import {
  CARD_SETS,
  CARD_KINDS,
  RARITIES,
  CARD_SPEED,
  CARD_LOCATIONS
} from '../../../card.enums';
import { ChannelModifier } from '../../../../modifier/modifiers/channel.modifier';
import { BurnModifier } from '../../../../modifier/modifiers/burn.modifier';
import { TogglableModifierMixin } from '../../../../modifier/mixins/togglable.mixin';
import { EmpoweredModifier } from '../../../../modifier/modifiers/empowered.modifier';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { onMoveTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import { evaluateDamage } from '../../../../ai/evaluation';
import { evaluateBestTarget, pickTarget } from '../../../../ai/targeting';
import { AbilityDamage } from '../../../../utils/damage';

const CONFIG = {
  BURN: 2
};

const burn: MinionTargeting = {
  getCandidates: (game, card) => singleEnemyMinionTargetRules.getCandidates(game, card),
  // Burn deals its damage at the start of every turn: worth at least one hit
  evaluate: (game, card, target) =>
    evaluateDamage(game, card.player, target, new AbilityDamage(CONFIG.BURN))
};

export const pyromancer: MinionBlueprint = {
  id: 'pyromancer',
  name: 'Pyromancer',
  description: dedent /*html*/ `
  <rt-location locations="base"></rt-location> <rt-keyword>Channel</rt-keyword>: <rt-keyword>Empower</rt-keyword> me.
  While empowered, I have <rt-trigger>On Engage</rt-trigger> Inflict <rt-keyword>Burn ${CONFIG.BURN}</rt-keyword> to an enemy minion.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/pyromancer'),
  sounds: {
    play: 'sfx_spell_blindscorch',
    attack: 'sfx_spell_blaststarfire',
    dealDamage: 'sfx_spell_immolation_a',
    takeDamage: 'sfx_f4_engulfingshadow_attack_impact',
    death: 'sfx_f1_elyxstormblade_death'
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
  atk: 2,
  maxHp: 2,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new ChannelModifier('pyromancer-burn', game, card, {
        async handler() {
          if (card.modifiers.has(EmpoweredModifier)) return;
          await card.modifiers.add(new EmpoweredModifier(game, card));
        },
        mixins: [
          new TogglableModifierMixin(game, () => card.location === CARD_LOCATIONS.BASE)
        ]
      })
    );

    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        location: 'battlefield',
        async handler() {
          const hasTarget = singleEnemyMinionTargetRules.canPlay(game, card);
          if (!hasTarget) return;

          const targetResult = await singleEnemyMinionTargetRules.getTargets({
            game,
            card,
            canCancel: false,
            label: 'Select an enemy minion to burn',
            timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
              game,
              card
            ),
            aiHints: {
              shouldPick: pickTarget(burn)
            }
          });

          if (targetResult.cancelled) return;
          const target = targetResult.result.cards[0];
          if (!target) return;
          await target.modifiers.add(
            new BurnModifier(game, card, { stacks: CONFIG.BURN })
          );
        },
        mixins: [
          new TogglableModifierMixin(game, () => card.modifiers.has(EmpoweredModifier))
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onMoveTrait((game, card) => evaluateBestTarget(game, card, burn), {
      to: 'battlefield'
    })
  )
};
