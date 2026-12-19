import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  emptyBoardSpaceTargetRules,
  isMinion
} from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { windDervish } from './wind-dervish';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import type { MinionCard } from '../../../entities/minion.entity';
import { OnAttackModifier } from '../../../../modifier/modifiers/on-attack.modifier';
import { BurnModifier } from '../../../../modifier/modifiers/burn.modifier';
import { StructureModifier } from '../../../../modifier/modifiers/structure.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';

const CONFIG = {
  BURN: 1
};

export const fireblazeObelysk: MinionBlueprint = {
  id: 'fireblaze-obelysk',
  name: 'Fireblaze Obelysk',
  description: dedent /*html*/ `
  <rt-keyword>Structure</rt-keyword>.
  Your <rt-card>Wind Dervish</rt-card> have <rt-trigger>On Attack</rt-trigger>: Infict <rt-keyword>Burn ${CONFIG.BURN}</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/fireblaze-obelysk'),
  sounds: {
    play: 'sfx_spell_divineblood',
    attack: 'sfx_neutral_monsterdreamoracle_attack_swing',
    dealDamage: 'sfx_f1_general_attack_impact',
    takeDamage: 'sfx_neutral_monsterdreamoracle_hit',
    death: 'sfx_neutral_golembloodshard_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 4,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VETRUVIAN,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 0,
  maxHp: 2,
  commandment: 1,
  canPlay: () => true,
  abilities: [
    {
      id: 'fireblaze-obelysk-ability',
      label: 'Summon Wind Dervish',
      description: 'Summon a Wind Dervish in your base.',
      shouldExhaust: true,
      canUse: (game, card) =>
        emptyBoardSpaceTargetRules.canPlay(
          game,
          space => space.isInBase && space.player.equals(card.player)
        ),
      getTargets: (game, card) =>
        emptyBoardSpaceTargetRules.getTargets({
          game,
          card,
          label: 'Select an empty space in your base',
          canCancel: true,
          predicate: space => space.isInBase && space.player.equals(card.player),
          timeoutFallback: emptyBoardSpaceTargetRules.defaultTimeoutFallback(
            game,
            space => space.isInBase && space.player.equals(card.player)
          ),
          aiHints: {
            shouldPick: () => 1
          }
        }),
      manaCost: 0,
      // the Dervish is Ephemeral: it is only around this turn
      aiHints: {
        shouldUse: (game, card) =>
          evaluateMinionSummoned(card.player, card.player, windDervish, {
            thisTurnOnly: true
          })
      },
      async onResolve(game, card, targets) {
        const space = targets.spaces[0];
        if (!space) return;
        const dervish = await card.player.generateCard<MinionCard>(
          windDervish.id,
          card.isFoil,
          card.foilEffectId
        );
        await dervish.playImmediatelyAt(space, { shouldExhaust: false });
      }
    }
  ],
  async onInit(game, card) {
    await card.modifiers.add(new StructureModifier(game, card));

    await card.modifiers.add(
      new WhileOnBoardModifier<MinionCard>('fireblaze-obelysk-aura', game, card, {
        mixins: [
          new CardAuraModifierMixin(game, card, {
            isElligible(candidate) {
              return (
                candidate.isAlly(card) &&
                isMinion(candidate) &&
                candidate.isOnBoard &&
                candidate.blueprintId === windDervish.id
              );
            },
            getModifiers() {
              return [
                new OnAttackModifier(game, card, {
                  async handler(event) {
                    await event.data.target.modifiers.add(
                      new BurnModifier(game, card, { stacks: CONFIG.BURN })
                    );
                  }
                })
              ];
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: defaultAIMinion
};
