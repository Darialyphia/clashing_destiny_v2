import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  emptyBoardSpaceTargetRules,
  isMinion,
  singleAllyMinionTargetRules
} from '../../../card-utils';
import {
  CARD_KINDS,
  CARD_LOCATIONS,
  CARD_SETS,
  CARD_SPEED,
  RARITIES
} from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { SpellDamage } from '../../../../utils/damage';
import { FACTION_IDS } from '../../../factions/factions';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  DAMAGE: 1
};

const canRetreat = (minion: MinionCard) =>
  minion.isOnBattlefield && minion.canMove && minion.canMoveToZone(CARD_LOCATIONS.BASE);

export const backstep: SpellBlueprint<MinionCard> = {
  id: 'backstep',
  name: 'Backstep',
  description: dedent /*html*/ `
  An ally minion at a battlefield deals ${CONFIG.DAMAGE} damage in front of it, then moves to your base.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/backstep'),
  sounds: {
    play: 'sfx_neutral_khymera_death'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_bladestorm', animation: 'default', offset: { x: 0, y: 30 } },
        { sprite: 'fx_f2', animation: 'attack', tint: '#ff3232' },
        {
          sprite: 'fx_bladestorm',
          animation: 'default',
          offset: { x: 0, y: -30 },
          flipX: true
        }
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
    singleAllyMinionTargetRules.canPlay(game, card, canRetreat) &&
    card.player.boardSide.hasEmptySpaceInBase,
  getTargets: async (game, card) => {
    const minionToMove = await singleAllyMinionTargetRules.getTargets({
      game,
      card,
      predicate: canRetreat,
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
        space.player.equals(card.player) && space.position.zone === CARD_LOCATIONS.BASE,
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
  async onInit() {},
  async onPlay(game, card, targets) {
    const target = targets.cards[0];
    if (!target) return;

    const destination = targets.spaces[0];
    if (!destination) return;

    const inFront = target.position?.inFront?.card;
    if (inFront && isMinion(inFront)) {
      await inFront.takeDamage(card, new SpellDamage(CONFIG.DAMAGE, card));
    }

    await target.moveToSpace(destination);
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
