import dedent from 'dedent';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import type { LocationCard } from '../../../entities/location.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { isDefined } from '@game/shared';
import { SimpleCommandmentBuffModifier } from '../../../../modifier/modifiers/simple-commandment-modifier';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';

const CONFIG = {
  COMMANDMENT_REDUCTION: 2
};

export const forgottenMarsh: LocationBlueprint = {
  id: 'austerity',
  kind: CARD_KINDS.LOCATION,
  collectable: true,
  name: 'Forgotten Marsh',
  description: dedent /*html*/ `
    Minions at this battlefield have -${CONFIG.COMMANDMENT_REDUCTION}/+0/+0.
  `,
  setId: CARD_SETS.CORE,
  rarity: RARITIES.COMMON,
  art: defaultCardArt('locations/forgotten-marsh'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>('forgotten-marsh', game, card, {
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
                new SimpleCommandmentBuffModifier('forgotten-marsh-aura', game, card, {
                  amount: -CONFIG.COMMANDMENT_REDUCTION
                })
              ];
            }
          }),
          // a minion already here has the reduction: only one that would come here still loses it
          new AIEvaluationInterceptorMixin(game, {
            key: 'commandment',
            interceptor(value, { minion, zone }) {
              if (zone !== card.location || minion.location === zone) return value;
              return value - CONFIG.COMMANDMENT_REDUCTION;
            }
          })
        ]
      })
    );
  },
  async onPlay() {}
};
