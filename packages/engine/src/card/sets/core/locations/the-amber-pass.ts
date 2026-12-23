import dedent from 'dedent';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { WhileOnBoardModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { GAME_EVENTS } from '../../../../game/game.events';
import type { LocationCard } from '../../../entities/location.entity';

const CONFIG = {
  INFLUENCE_GAINED: 1
};

export const theAmberPass: LocationBlueprint = {
  id: 'the-amber-pass',
  kind: CARD_KINDS.LOCATION,
  collectable: true,
  name: 'The Amber Pass',
  description: dedent /*html*/ `
  When a secret is revealed at this battlefield, its owner gains ${CONFIG.INFLUENCE_GAINED} influence here and draw 1 card.
  `,
  setId: CARD_SETS.CORE,
  rarity: RARITIES.COMMON,
  art: defaultCardArt('locations/amber-pass'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBoardModifier<LocationCard>('the-amber-pass', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.SECRET_TRIGGERED,
            filter: event => event.data.card.location === card.location,
            async handler(event) {
              await event.data.card.battlefield?.gainScore(CONFIG.INFLUENCE_GAINED);
              await event.data.card.player.cardManager.draw(1);
            }
          })
        ]
      })
    );
  },
  async onPlay() {}
};
