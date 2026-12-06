import dedent from 'dedent';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import type { LocationCard } from '../../../entities/location.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';

export const tutorialMoonlitPass: LocationBlueprint = {
  id: 'tutorial-moonlit-pass',
  kind: CARD_KINDS.LOCATION,
  collectable: false,
  name: 'Moonlit Pass',
  description: dedent /*html*/ `
    Minions here have +1/+0/+0.
  `,
  setId: CARD_SETS.TUTORIAL,
  rarity: RARITIES.TOKEN,
  art: defaultCardArt('locations/amber-pass'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>('tutorial-moonlit-pass', game, card, {
        mixins: [
          new CardAuraModifierMixin<MinionCard>(game, card, {
            // a Location rotating out has no battlefield: it affects no one
            isElligible: candidate =>
              isMinion(candidate) && card.isOnSameBattlefieldAs(candidate),
            getModifiers() {
              return [
                new SimpleStatsBuffModifier('tutorial-moonlit-pass-aura', game, card, {
                  cmd: 1,
                  atk: 0,
                  hp: 0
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
