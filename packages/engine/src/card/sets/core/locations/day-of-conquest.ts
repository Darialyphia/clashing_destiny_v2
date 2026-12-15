import dedent from 'dedent';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import type { LocationCard } from '../../../entities/location.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { isDefined } from '@game/shared';
import { AttackerModifier } from '../../../../modifier/modifiers/attacker.modifier';

const CONFIG = {
  ATTACKER: 1
};

export const dayOfConquest: LocationBlueprint = {
  id: 'day-of-conquest',
  kind: CARD_KINDS.LOCATION,
  collectable: true,
  name: 'Day of Conquest',
  description: dedent /*html*/ `
    Minions at this battlefield have <rt-keyword>Attacker ${CONFIG.ATTACKER}</rt-keyword>.
  `,
  setId: CARD_SETS.CORE,
  rarity: RARITIES.COMMON,
  art: defaultCardArt('locations/day-of-conquest'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>('day-of-conquest', game, card, {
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
              return [new AttackerModifier(game, card, { amount: CONFIG.ATTACKER })];
            }
          })
        ]
      })
    );
  },
  async onPlay() {}
};
