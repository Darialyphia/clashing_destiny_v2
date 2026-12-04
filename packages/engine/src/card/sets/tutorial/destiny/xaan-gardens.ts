import dedent from 'dedent';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { MinionInterceptorModifierMixin } from '../../../../modifier/mixins/interceptor.mixin';
import type { LocationCard } from '../../../entities/location.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { Modifier } from '../../../../modifier/modifier.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';

export const tutorialXaanGardens: LocationBlueprint = {
  id: 'tutorial-xaan-gardens',
  kind: CARD_KINDS.LOCATION,
  collectable: false,
  name: 'Xaan Gardens',
  description: dedent /*html*/ `
    Ready minions here can't be attacked.
  `,
  setId: CARD_SETS.TUTORIAL,
  rarity: RARITIES.TOKEN,
  art: defaultCardArt('locations/alcuin-library'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>('tutorial-xaan-gardens', game, card, {
        mixins: [
          new CardAuraModifierMixin<MinionCard>(game, card, {
            // a Location rotating out has no battlefield: it affects no one
            isElligible: candidate =>
              isMinion(candidate) && card.isOnSameBattlefieldAs(candidate),
            getModifiers(candidate) {
              return [
                new Modifier<MinionCard>('tutorial-xaan-gardens-aura', game, card, {
                  name: 'Xaan Gardens',
                  description: "Can't be attacked while ready.",
                  mixins: [
                    new MinionInterceptorModifierMixin(game, {
                      key: 'canBeAttacked',
                      interceptor: value => value && candidate.isExhausted
                    })
                  ]
                })
              ];
            }
          })
        ]
      })
    );
  },
  async onPlay() {}
};
