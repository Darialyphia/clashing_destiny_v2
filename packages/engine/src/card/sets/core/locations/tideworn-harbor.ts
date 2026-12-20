import dedent from 'dedent';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { LocationCard } from '../../../entities/location.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { LocationInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';

export const tidewornHarbor: LocationBlueprint = {
  id: 'tideworn-harbor',
  kind: CARD_KINDS.LOCATION,
  collectable: true,
  name: 'Tideworn Harbor',
  description: dedent /*html*/ `
    Minions can be played directly here.
  `,
  setId: CARD_SETS.CORE,
  rarity: RARITIES.COMMON,
  art: defaultCardArt('locations/tideworn-harbor'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>('tideworn-harbor', game, card, {
        mixins: [
          new LocationInterceptorModifierMixin(game, {
            key: 'canMinionsBePlayedHere',
            interceptor: () => true
          })
        ]
      })
    );
  },
  async onPlay() {}
};
