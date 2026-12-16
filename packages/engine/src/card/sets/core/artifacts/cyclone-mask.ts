import dedent from 'dedent';
import type { ArtifactBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  emptyBoardSpaceTargetRules,
  singleAllyMinionTargetRules,
  singleMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';
import { EquippedModifier } from '../../../../modifier/modifiers/equip.modifier';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { askMandatoryYesNoQuestion } from '../../../card-actions-utils';
import { FACTION_IDS } from '../../../factions/factions';
import { abilityArtifactPersona, equipTargeting } from '../../../../ai/artifact-personas';
import { targetedAbilityHints } from '../../../../ai/ability-hints';
import { pickTarget } from '../../../../ai/targeting';
import { evaluateStatBuff } from '../../../../ai/evaluation';

const CONFIG = {
  ATTACK_BUFF: 1,
  DURABILITY_LOSS: 1
};

// the optional move On Move is not evaluated
const equip = equipTargeting((game, card, target) =>
  evaluateStatBuff(game, card.player, target, { atk: CONFIG.ATTACK_BUFF })
);

export const cycloneMask: ArtifactBlueprint = {
  id: 'cycloneMask',
  name: 'Cyclone Mask',
  description: '',
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('artifacts/cyclone-mask'),
  sounds: {
    play: 'sfx_victory_crest'
  },
  kind: CARD_KINDS.ARTIFACT,
  rarity: RARITIES.RARE,
  manaCost: 3,
  manaSupply: 1,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  durability: 2,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  abilities: [
    {
      id: 'cyclone-mask-equip',
      label: 'Equip',
      description: dedent /*html*/ `
      <rt-keyword>Equip</rt-keyword>: Give the equipped minion +0/+${CONFIG.ATTACK_BUFF}/+0 and "<rt-trigger>On Move</rt-trigger> You may move a minion and this loses ${CONFIG.DURABILITY_LOSS} durability."
      `,
      manaCost: 2,
      canUse: (game, card) => singleAllyMinionTargetRules.canPlay(game, card),
      getTargets: (game, card) =>
        singleAllyMinionTargetRules.getTargets({
          game,
          card,
          canCancel: true,
          timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(game, card),
          aiHints: {
            shouldPick: pickTarget(equip)
          }
        }),
      async onResolve(game, card, targets) {
        const target = targets.cards[0] as MinionCard;
        if (!target) return;

        if (card.modifiers.has(EquippedModifier)) {
          await card.modifiers.remove(EquippedModifier);
        }

        await card.modifiers.add(
          new EquippedModifier(game, card, {
            attachedTo: target,
            modifiersToAdd: [
              new SimpleAttackBuffModifier('cyclone-mask-atk-buff', game, card, {
                amount: CONFIG.ATTACK_BUFF
              }),
              new OnMoveModifier(game, card, {
                async handler() {
                  const canMove =
                    singleMinionTargetRules.canPlay(
                      game,
                      card,
                      minion => !minion.equals(target)
                    ) && emptyBoardSpaceTargetRules.canPlay(game);
                  if (!canMove) return;

                  const shouldMove = await askMandatoryYesNoQuestion({
                    game,
                    card,
                    questionId: 'cyclone-mask-on-move',
                    label: 'Do you want to move a minion?',
                    aiChoice: 'no'
                  });

                  if (!shouldMove) return;

                  const targetPredicate = (minion: MinionCard) =>
                    !minion.equals(target) &&
                    emptyBoardSpaceTargetRules.canPlay(game, space =>
                      space.player.equals(target.player)
                    );
                  const targetToMove = await singleMinionTargetRules.getTargets({
                    game,
                    card,
                    canCancel: false,
                    predicate: targetPredicate,
                    timeoutFallback: singleMinionTargetRules.defaultTimeoutFallback(
                      game,
                      card,
                      targetPredicate
                    ),
                    aiHints: {
                      shouldPick: () => 1
                    }
                  });
                  if (targetToMove.cancelled) return;
                  const minionToMove = targetToMove.result.cards[0] as MinionCard;
                  if (!minionToMove) return;

                  const destination = await emptyBoardSpaceTargetRules.getTargets({
                    game,
                    card,
                    canCancel: false,
                    predicate: space => space.player.equals(minionToMove.player),
                    label: 'Select a space to move the minion to.',
                    aiHints: {
                      shouldPick: () => 1
                    }
                  });

                  if (destination.cancelled) return;
                  await minionToMove.moveToSpace(destination.result.spaces[0]);

                  await card.loseDurability(CONFIG.DURABILITY_LOSS);
                }
              })
            ]
          })
        );
      },
      aiHints: targetedAbilityHints(equip)
    }
  ],
  canPlay: () => true,
  async onInit() {},
  async onPlay() {},
  aiHints: abilityArtifactPersona(equip)
};
