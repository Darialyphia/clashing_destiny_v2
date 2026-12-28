import dedent from 'dedent';
import type { SpellBlueprint } from '../../../card-blueprint';
import {
  defaultCardArt,
  emptyBoardSpaceTargetRules,
  isMinion
} from '../../../card-utils';
import {
  CARD_KINDS,
  CARD_LOCATIONS,
  CARD_SETS,
  CARD_SPEED,
  RARITIES
} from '../../../card.enums';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { CardAfterDestroyEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import { FACTION_IDS } from '../../../factions/factions';
import { spriteFx } from '../../../sprite-fx';

export const skyBurial: SpellBlueprint = {
  id: 'sky-burial',
  name: 'Sky Burial',
  description: dedent /*html*/ `
  Summon an ally minion that was destroyed this turn in your base exhausted.
  `,
  collectable: true,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('spells/sky-burial'),
  sounds: {
    play: 'sfx_neutral_swordmechaz0r_death'
  },
  fx: {
    play: spriteFx({
      cast: [
        { sprite: 'fx_f1_decimate', animation: 'default' },
        { type: 'light', color: '#ffa03c', duration: 1000 },
        { sprite: 'fx_smoke2', animation: 'smokeground', offset: { x: 0, y: -35 } }
      ]
    })
  },
  kind: CARD_KINDS.SPELL,
  rarity: RARITIES.EPIC,
  manaCost: 4,
  manaSupply: 2,
  level: 3,
  exp: 1,
  factionId: FACTION_IDS.LYONAR,
  speed: CARD_SPEED.FAST,
  tags: [],
  shouldHideTargetArrows: false,
  canPlay: (game, card) => {
    const minionHasDiedThisTurn =
      card.player.eventTracker
        .getEventsThisGameTurnByName(GAME_EVENTS.CARD_AFTER_DESTROY)
        .filter(event => {
          const destroyEvent = event.data.event as CardAfterDestroyEvent;

          return destroyEvent.data.card.isAlly(card) && isMinion(destroyEvent.data.card);
        }).length > 0;

    return (
      minionHasDiedThisTurn &&
      emptyBoardSpaceTargetRules.canPlay(
        game,
        space => space.position.zone === CARD_LOCATIONS.BASE
      )
    );
  },
  getTargets: (game, card) =>
    emptyBoardSpaceTargetRules.getTargets({
      game,
      card,
      aiHints: { shouldPick: () => 1 },
      canCancel: true,
      predicate: space => space.position.zone === CARD_LOCATIONS.BASE
    }),
  async onInit() {},
  async onPlay(game, card, targets) {
    const space = targets.spaces[0];
    if (!space) return;

    const minionResult = await game.interaction.chooseCards<MinionCard, false>({
      canCancel: false,
      players: {
        [card.player.id]: {
          label: 'Choose a minion to resurrect',
          minChoiceCount: 1,
          maxChoiceCount: 1,
          choices: card.player.eventTracker
            .getEventsThisGameTurnByName(GAME_EVENTS.CARD_AFTER_DESTROY)
            .filter(event => {
              const destroyEvent = event.data.event as CardAfterDestroyEvent;

              return (
                destroyEvent.data.card.isAlly(card) &&
                isMinion(destroyEvent.data.card) &&
                destroyEvent.data.card.location === CARD_LOCATIONS.DISCARD_PILE
              );
            })
            .map(event => {
              return {
                card: (event.data.event as CardAfterDestroyEvent).data.card,
                aiHints: {
                  shouldPick: () => 1
                }
              };
            }),
          timeoutFallback: []
        }
      }
    });

    const minion = minionResult.result[card.player.id].cards[0];
    if (!minion) return;

    await minion.playImmediatelyAt(space, { shouldExhaust: true });
  },
  aiHints: {
    shouldPlay: () => 1
  }
};
