import dedent from 'dedent';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { LocationCard } from '../../../entities/location.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { FleetingModifier } from '../../../../modifier/modifiers/fleeting.modifier';
import { phoenixFire } from '../spells/phoenix-fire';

export const igniteTheSky: LocationBlueprint = {
  id: 'ignite-the-sky',
  kind: CARD_KINDS.LOCATION,
  collectable: true,
  name: 'Ignite the Sky',
  description: dedent /*html*/ `
    When a minion moves to this battlefield, add a <rt-card>Phoenix Fire</rt-card> to its owner's hand and give it <rt-keyword>Fleeting</rt-keyword>.
  `,
  setId: CARD_SETS.CORE,
  rarity: RARITIES.COMMON,
  art: defaultCardArt('locations/ignite-the-sky'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>('ignite-the-sky', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_MOVE,
            filter: event =>
              isMinion(event.data.card) && event.data.to.position.zone === card.location,
            async handler(event) {
              const generatedCard = await event.data.card.player.generateCard(
                phoenixFire.id,
                event.data.card.isFoil,
                event.data.card.foilEffectId
              );

              await generatedCard.modifiers.add(new FleetingModifier(game, card));
              await generatedCard.addToHand();
            }
          })
        ]
      })
    );
  },
  async onPlay() {}
};
