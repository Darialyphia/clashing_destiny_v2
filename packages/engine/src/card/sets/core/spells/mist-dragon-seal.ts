import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  emptyBoardSpaceTargetRules,
  singleAllyMinionTargetRules,
  formatStatsBuff
} from '../../../card-utils';
import {
  CARD_KINDS,
  CARD_LOCATIONS,
  CARD_SETS,
  CARD_SPEED,
  RARITIES
} from '../../../card.enums';
import type { MinionCard } from '../../../entities/minion.entity';
import { RemoveOnLeaveBoardModifierMixin } from '../../../../modifier/mixins/remove-on-destroyed';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import { FACTION_IDS } from '../../../factions/factions';
import { spriteFx } from '../../../sprite-fx';

const CONFIG = {
  BUFF: { cmd: 1, atk: 1, hp: 1 }
};

export const mistDragonSeal: SpellBlueprint<MinionCard> = {
  id: 'mistDragonSeal',
  name: 'Mist Dragon Seal',
  description: dedent /*html*/ `
  Move an ally minion to a battlefield. It gains ${formatStatsBuff(CONFIG.BUFF)}.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/mist-dragon-seal'),
  sounds: {
    play: 'sfx_spell_mistdragonseal'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_blueplasma_vertical', animation: 'default' },
        {
          sprite: 'fx_f2_mistdragonseal',
          animation: 'default',
          offset: { x: 0, y: 100 }
        },
        { sprite: 'fx_explosionblueelectrical', animation: 'default', flipX: true },
        { sprite: 'fx_smoke2', animation: 'smokeground', offset: { x: 0, y: -45 } }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.COMMON,
  manaCost: 2,
  manaSupply: 2,
  level: 2,
  exp: 1,
  factionId: FACTION_IDS.SONGHAI,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: true,
  canPlay: (game, card) =>
    singleAllyMinionTargetRules.canPlay(game, card, minion => minion.canMove) &&
    card.player.boardSide.hasEmptySpaceInBattlefield,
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
        space.player.equals(card.player) &&
        (space.position.zone === CARD_LOCATIONS.LEFT_BATTLEFIELD ||
          space.position.zone === CARD_LOCATIONS.RIGHT_BATTLEFIELD) &&
        minionToMove.result.cards[0].canMoveTo(space),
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

    await target.move(destination.position.zone, destination.position.index);

    await target.modifiers.add(
      new SimpleStatsBuffModifier('mist-dragon-seal-stats-buff', game, card, {
        ...CONFIG.BUFF,
        mixins: [new RemoveOnLeaveBoardModifierMixin(game)]
      })
    );
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
