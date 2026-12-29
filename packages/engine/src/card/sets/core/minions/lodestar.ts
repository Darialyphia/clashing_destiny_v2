import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import dedent from 'dedent';
import type { MinionBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  emptyBoardSpaceTargetRules,
  minionTargetRules,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import type { BoardSpace } from '../../../../board/board-space.entity';
import type { Game } from '../../../../game/game';
import { AirdropModifier } from '../../../../modifier/modifiers/airdrop.modifier';
import { OnMoveModifier } from '../../../../modifier/modifiers/on-move.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { onMoveTrait, type MinionTargeting } from '../../../../ai/minion-traits';
import {
  evaluateMinionMovementReward,
  evaluateMoveByEffect
} from '../../../../ai/evaluation';
import { evaluateBestTarget, pickTarget } from '../../../../ai/targeting';

/**
 * the spaces an ally can be moved to when Lodestar is on a space
 */
const getDestinations = (ally: MinionCard, lodestarSpace: BoardSpace) =>
  ally.player.boardSide.allSpaces.filter(
    space =>
      space.position.zone === lodestarSpace.position.zone &&
      space !== lodestarSpace &&
      ally.canMoveTo(space)
  );

const isMovableAlly =
  (card: MinionCard, lodestarSpace: BoardSpace) => (minion: MinionCard) =>
    minion.isAlly(card) &&
    !minion.equals(card) &&
    minion.canMove &&
    getDestinations(minion, lodestarSpace).length > 0;

// two Lodestars would evaluate moving each other forever: the On Move of the one brought along is not evaluated
const evaluateAllyMove = (
  game: Game,
  card: MinionCard,
  ally: MinionCard,
  space: BoardSpace
) =>
  ally.blueprintId === card.blueprintId
    ? evaluateMinionMovementReward(game, ally, space)
    : evaluateMoveByEffect(game, ally, space);

const moveAllyTo = (lodestarSpace: BoardSpace): MinionTargeting => ({
  getCandidates: (game, card) =>
    singleAllyMinionTargetRules.getCandidates(
      game,
      card,
      isMovableAlly(card, lodestarSpace)
    ),
  evaluate: (game, card, ally) =>
    Math.max(
      ...getDestinations(ally, lodestarSpace).map(space =>
        evaluateAllyMove(game, card, ally, space)
      )
    )
});

export const lodestar: MinionBlueprint = {
  id: 'lodestar',
  name: 'Lodestar',
  description: dedent /*html*/ `
  <rt-keyword>Airdrop</rt-keyword>.
  <rt-trigger>On Move</rt-trigger> You may move an ally minion at another location to my location.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/lodestar'),
  sounds: {
    play: 'sfx_summonlegendary',
    attack: 'sfx_neutral_grimrock_attack_swing',
    dealDamage: 'sfx_f5_unstableleviathan_attack_impact',
    takeDamage: 'sfx_f5_unstableleviathan_hit',
    death: 'sfx_f5_unstableleviathan_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.LEGENDARY,
  manaCost: 4,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 2,
  maxHp: 4,
  commandment: 2,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(new AirdropModifier(game, card));

    await card.modifiers.add(
      new OnMoveModifier(game, card, {
        async handler() {
          // another effect triggered by the move may have removed it from the board
          const lodestarSpace = card.position;
          if (!lodestarSpace) return;

          const targeting = moveAllyTo(lodestarSpace);
          if (targeting.getCandidates(game, card).length === 0) return;

          const allyResult = await minionTargetRules.getTargets({
            game,
            card,
            label: 'You may select an ally minion to move to the location of Lodestar',
            predicate: isMovableAlly(card, lodestarSpace),
            min: 0,
            max: 1,
            allowRepeat: false,
            canCancel: true,
            timeoutFallback: [],
            aiHints: { shouldPick: pickTarget(targeting) }
          });
          if (allyResult.cancelled) return;
          const [ally] = allyResult.result.cards;
          if (!ally) return;

          const spaceResult = await emptyBoardSpaceTargetRules.getTargets({
            game,
            card,
            label: `Select a space to move ${ally.blueprint.name} to`,
            predicate: space => getDestinations(ally, lodestarSpace).includes(space),
            canCancel: true,
            aiHints: {
              shouldPick: space => evaluateAllyMove(game, card, ally, space)
            }
          });
          if (spaceResult.cancelled) return;

          await ally.moveToSpace(spaceResult.result.spaces[0]);
        }
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    // the effect is optional: it is never worth less than nothing
    onMoveTrait((game, card, space) =>
      Math.max(0, evaluateBestTarget(game, card, moveAllyTo(space)))
    )
  )
};
