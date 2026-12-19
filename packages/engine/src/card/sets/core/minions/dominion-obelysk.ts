import { defaultAIMinion } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  emptyBoardSpaceTargetRules,
  isMinion,
  formatStatsBuff
} from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { windDervish } from './wind-dervish';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import type { MinionCard } from '../../../entities/minion.entity';
import { StructureModifier } from '../../../../modifier/modifiers/structure.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';

const CONFIG = {
  DERVISH_BUFF: { cmd: 1, atk: 0, hp: 0 }
};

export const dominionObelysk: MinionBlueprint = {
  id: 'dominion-obelysk',
  name: 'Dominion Obelysk',
  description: dedent /*html*/ `
  <rt-keyword>Structure</rt-keyword>.
  Your <rt-card>Wind Dervish</rt-card> have ${formatStatsBuff(CONFIG.DERVISH_BUFF)}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/dominion-obelysk'),
  sounds: {
    play: 'sfx_spell_divineblood',
    attack: 'sfx_neutral_monsterdreamoracle_attack_swing',
    dealDamage: 'sfx_f1_general_attack_impact',
    takeDamage: 'sfx_neutral_monsterdreamoracle_hit',
    death: 'sfx_neutral_golembloodshard_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.RARE,
  manaCost: 5,
  manaSupply: 2,
  level: 3,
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
      id: 'dominion-obelysk-ability',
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
      new WhileOnBoardModifier<MinionCard>('dominion-obelysk-aura', game, card, {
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
                new SimpleStatsBuffModifier('dominion-obelysk-buff', game, card, {
                  ...CONFIG.DERVISH_BUFF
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
