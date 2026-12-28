import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  emptyBoardSpaceTargetRules,
  singleMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { BoardSpace } from '../../../../board/board-space.entity';
import type { AnyCard } from '../../../entities/card.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { isWall, WallModifier } from '../../../../modifier/modifiers/wall.modifier';
import { evaluateMinionSummoned } from '../../../../ai/evaluation';
import { targetedSpellPersona, type SpellTargeting } from '../../../../ai/spell-personas';
import { pickTarget } from '../../../../ai/targeting';

const isAllySpaceNextTo = (card: AnyCard, minion: MinionCard) => (space: BoardSpace) =>
  space.player.equals(card.player) && space.position.zone === minion.location;

const isTargetFor = (card: AnyCard) => (minion: MinionCard) =>
  minion.isOnBattlefield &&
  card.player.boardSide.allSpaces.some(
    space => space.isEmpty && isAllySpaceNextTo(card, minion)(space)
  );

const targeting: SpellTargeting<MinionCard> = {
  getCandidates: (game, card) =>
    singleMinionTargetRules.getCandidates(game, card, isTargetFor(card)),
  // a fresh copy that cannot act, only retaliate, and does not outlive the turn: its On Enter effects are not evaluated
  evaluate: (_game, card, target) =>
    evaluateMinionSummoned(card.player, card.player, target.blueprint, {
      thisTurnOnly: true,
      exhausted: true
    })
};

export const iceSculpture: SpellBlueprint<MinionCard> = {
  id: 'ice-sculpture',
  name: 'Ice Sculpture',
  description: dedent /*html*/ `
  Choose a minion at a battlefield. Summon a copy of it on your side there. It is a <rt-keyword>Wall</rt-keyword>.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/ice-sculpture'),
  sounds: {
    play: 'sfx_spell_icepillar'
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 3,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.VANAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  canPlay: (game, card) => singleMinionTargetRules.canPlay(game, card, isTargetFor(card)),
  // the minion first, then where its copy goes
  async getTargets(game, card) {
    const minion = await singleMinionTargetRules.getTargets({
      game,
      card,
      label: 'Select a minion to copy',
      predicate: isTargetFor(card),
      timeoutFallback: singleMinionTargetRules.defaultTimeoutFallback(
        game,
        card,
        isTargetFor(card)
      ),
      canCancel: true,
      aiHints: { shouldPick: pickTarget(targeting) }
    });
    if (minion.cancelled) return minion;

    const [target] = minion.result.cards;
    const destination = await emptyBoardSpaceTargetRules.getTargets({
      game,
      card,
      label: 'Select a space for the copy',
      predicate: isAllySpaceNextTo(card, target),
      canCancel: true,
      aiHints: { shouldPick: () => 1 }
    });
    if (destination.cancelled) return destination;

    return {
      cancelled: false,
      result: { cards: [target], spaces: destination.result.spaces, effect: null }
    };
  },
  async onInit() {},
  async onPlay(game, card, targets) {
    const [target] = targets.cards;
    const [space] = targets.spaces;
    // things can change in response to the spell
    if (!target?.isOnBattlefield || !space?.isEmpty) return;

    const copy = await card.player.generateCard<MinionCard>(
      target.blueprintId,
      target.isFoil,
      target.foilEffectId
    );
    if (!isWall(copy)) {
      await copy.modifiers.add(new WallModifier(game, card));
    }
    await copy.playImmediatelyAt(space, { shouldExhaust: false, triggersOnEnter: true });
  },
  aiHints: targetedSpellPersona(targeting)
};
