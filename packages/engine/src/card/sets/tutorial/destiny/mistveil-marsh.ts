import dedent from 'dedent';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { LocationCard } from '../../../entities/location.entity';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';

export const tutorialMistveilMarsh: LocationBlueprint = {
  id: 'tutorial-mistveil-marsh',
  kind: CARD_KINDS.LOCATION,
  collectable: false,
  name: 'Mistveil Marsh',
  description: dedent /*html*/ `
    When a minion scores here, its owner draws a card.
  `,
  setId: CARD_SETS.TUTORIAL,
  rarity: RARITIES.TOKEN,
  art: defaultCardArt('locations/forgotten-marsh'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>(
        'tutorial-mistveil-marsh',
        game,
        card,
        {
          mixins: [
            new GameEventModifierMixin(game, {
              eventName: GAME_EVENTS.AFTER_SCORE,
              filter: event =>
                isMinion(event.data.card) && event.data.locationCard.equals(card),
              async handler(event) {
                await game.emit(
                  GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                  new CardEffectTriggeredEvent({
                    card,
                    message: 'Mistveil Marsh effect triggered'
                  })
                );
                await event.data.card.player.cardManager.draw(1);
              }
            })
          ]
        }
      )
    );
  },
  async onPlay() {}
};
