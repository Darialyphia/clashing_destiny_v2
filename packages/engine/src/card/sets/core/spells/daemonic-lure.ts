import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  emptyBoardSpaceTargetRules,
  singleEnemyMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import type { BoardSpace } from '../../../../board/board-space.entity';
import type { Game } from '../../../../game/game';
import { SpellDamage } from '../../../../utils/damage';
import { evaluateDamage, evaluateExhaust } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';

const CONFIG = {
  DAMAGE: 1
};

// sent back to the base, the enemy only loses an action moving again: less than being exhausted
const RETREAT_VALUE_MODIFIER = 0.5;

const evaluateDestination = (
  game: Game,
  card: AnyCard,
  target: MinionCard,
  space: BoardSpace
) =>
  target.isOnBattlefield && space.isInBase
    ? evaluateExhaust(game, card.player, target) * RETREAT_VALUE_MODIFIER
    : 0;

const isTarget = (minion: MinionCard) => minion.canMove;

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleEnemyMinionTargetRules.getCandidates(game, card, isTarget),
  evaluate: (game, card, target) => {
    const damage = new SpellDamage(CONFIG.DAMAGE, card);
    const damageValue = evaluateDamage(game, card.player, target, damage);
    if (damage.getFinalAmount(target) >= target.remainingHp) return damageValue;

    const moveValues = target.player.boardSide.allSpaces
      .filter(space => target.canMoveTo(space))
      .map(space => evaluateDestination(game, card, target, space));
    return damageValue + Math.max(0, ...moveValues);
  }
};

export const daemonicLure: SpellBlueprint<MinionCard> = {
  id: 'daemonic-lure',
  name: 'Daemonic Lure',
  description: dedent /*html*/ `
  Deal ${CONFIG.DAMAGE} damage to an enemy minion, then move it.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/daemonic-lure'),
  sounds: {
    play: 'sfx_spell_daemoniclure'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.ABYSSIAN,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (game, card) => singleEnemyMinionTargetRules.canPlay(game, card, isTarget),
  getTargets: async (game, card) => {
    const enemy = await singleEnemyMinionTargetRules.getTargets({
      game,
      card,
      label: 'Select an enemy minion to damage and move',
      predicate: isTarget,
      timeoutFallback: singleEnemyMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isTarget
      ),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    });
    if (enemy.cancelled) return { cancelled: true, result: null };
    const [target] = enemy.result.cards;

    const destination = await emptyBoardSpaceTargetRules.getTargets({
      game,
      card,
      label: 'Select a space to move the minion to.',
      predicate: space => space.player.equals(target.player) && target.canMoveTo(space),
      aiHints: {
        // always above passing: the AI already chose to lure the minion
        shouldPick: space => 1 + evaluateDestination(game, card, target, space)
      }
    });
    if (destination.cancelled) return { cancelled: true, result: null };

    return {
      cancelled: false,
      result: {
        cards: enemy.result.cards,
        spaces: destination.result.spaces,
        effect: null
      }
    };
  },
  async onInit() {},
  async onPlay(_game, card, targets) {
    const [target] = targets.cards;
    if (!target) return;

    await target.takeDamage(card, new SpellDamage(CONFIG.DAMAGE, card));

    const [destination] = targets.spaces;
    if (!destination?.isEmpty) return;
    await target.moveToSpace(destination);
  },
  aiHints: targetedSpellPersona(targeting)
};
