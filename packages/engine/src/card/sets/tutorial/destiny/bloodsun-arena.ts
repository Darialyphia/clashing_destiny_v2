import dedent from 'dedent';
import { isDefined } from '@game/shared';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import type { LocationCard } from '../../../entities/location.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { SimpleAttackBuffModifier } from '../../../../modifier/modifiers/simple-attack-buff.modifier';

export const tutorialBloodsunArena: LocationBlueprint = {
  id: 'tutorial-bloodsun-arena',
  kind: CARD_KINDS.LOCATION,
  collectable: false,
  name: 'Bloodsun Arena',
  description: dedent /*html*/ `
    Minions here have +1 attack.
  `,
  setId: CARD_SETS.TUTORIAL,
  rarity: RARITIES.TOKEN,
  art: defaultCardArt('locations/xenkai-arena'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>(
        'tutorial-bloodsun-arena',
        game,
        card,
        {
          mixins: [
            new CardAuraModifierMixin(game, card, {
              isElligible(candidate) {
                // a Location rotating out has no battlefield: it affects no one
                if (!card.battlefield) return false;
                return card
                  .battlefield!.allSpaces.map(space => space.card)
                  .filter(isDefined)
                  .some(c => c.equals(candidate));
              },
              getModifiers() {
                return [
                  new SimpleAttackBuffModifier(
                    'tutorial-bloodsun-arena-aura',
                    game,
                    card,
                    {
                      amount: 1
                    }
                  )
                ];
              }
            })
          ]
        }
      )
    );
  },
  async onPlay() {}
};
