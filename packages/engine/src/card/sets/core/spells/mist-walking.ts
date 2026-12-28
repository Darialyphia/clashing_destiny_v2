import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  emptyBoardSpaceTargetRules,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import { CARD_KINDS, CARD_SETS, CARD_SPEED, RARITIES } from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { InstantModifier } from '../../../../modifier/modifiers/instant.modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { spriteFx } from '../../../sprite-fx';

export const mistWalking: SpellBlueprint<MinionCard> = {
  id: 'mistWalking',
  name: 'Mist Walking',
  description: dedent /*html*/ `
  <rt-keyword>Instant</rt-keyword>.
  Move an ally minion.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/mist-walking'),
  sounds: {
    play: 'sfx_neutral_crossbones_attack_swing'
  },
  fx: {
    play: spriteFx({
      applied: [
        {
          sprite: 'fx_smoke',
          animation: 'explosiondarkplume',
          offset: { x: 10, y: -50 },
          rotation: 15
        },
        { sprite: 'fx_f2_teleport', animation: 'default', offset: { x: -10, y: 20 } },
        { sprite: 'fx_smoke2', animation: 'smokeground', offset: { x: 0, y: -60 } }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 1,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (game, card) =>
    singleAllyMinionTargetRules.canPlay(game, card, minion => minion.canMove) &&
    card.player.boardSide.hasEmptySpace,
  getTargets: async (game, card) => {
    const minionToMove = await singleAllyMinionTargetRules.getTargets({
      game,
      card,
      predicate: minion => minion.canMove,
      timeoutFallback: singleAllyMinionTargetRules.defaultTimeoutFallback(game, card),
      canCancel: true,
      aiHints: {
        shouldPick: () => 1
      }
    });

    if (minionToMove.cancelled) return { cancelled: true, result: null };

    const destination = await emptyBoardSpaceTargetRules.getTargets({
      game,
      card,
      aiHints: { shouldPick: () => 1 },
      predicate: space =>
        space.player.equals(card.player) && minionToMove.result.cards[0].canMoveTo(space),
      label: 'Select a space to move the minion to.'
    });

    if (destination.cancelled) return { cancelled: true, result: null };

    return {
      cancelled: false,
      result: {
        cards: minionToMove.result.cards,
        spaces: destination.result.spaces,
        effect: null
      }
    };
  },
  async onInit(game, card) {
    await card.modifiers.add(new InstantModifier(game, card));
  },
  async onPlay(game, card, targets) {
    const target = targets.cards[0];
    if (!target) return;

    const destination = targets.spaces[0];
    if (!destination) return;

    await target.move(destination.position.zone, destination.position.index);
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
