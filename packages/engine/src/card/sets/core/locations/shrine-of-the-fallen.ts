import dedent from 'dedent';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { LocationCard } from '../../../entities/location.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { CardEffectTriggeredEvent } from '../../../card.events';

const CONFIG = {
  CARDS_RESERVED: 1
};

export const shrineOfTheFallen: LocationBlueprint = {
  id: 'shrine-of-the-fallen',
  kind: CARD_KINDS.LOCATION,
  collectable: true,
  name: 'Shrine of the Fallen',
  description: dedent /*html*/ `
    When a player loses this battlefield, they <rt-keyword>Reserve</rt-keyword> a card.
  `,
  setId: CARD_SETS.CORE,
  rarity: RARITIES.COMMON,
  art: defaultCardArt('locations/shrine-of-the-fallen'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>('shrine-of-the-fallen', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.BATTLEFIELD_SCORED,
            filter: event => event.data.battledield.zone === card.location,
            async handler(event) {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Shrine of the Fallen effect triggered'
                })
              );
              await event.data.loser.player.cardManager.drawIntoReserve(
                CONFIG.CARDS_RESERVED
              );
            }
          })
        ]
      })
    );
  },
  async onPlay() {}
};
