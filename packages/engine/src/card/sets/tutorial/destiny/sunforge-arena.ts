import dedent from 'dedent';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import type { LocationCard } from '../../../entities/location.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';

export const tutorialSunforgeArena: LocationBlueprint = {
  id: 'tutorial-sunforge-arena',
  kind: CARD_KINDS.LOCATION,
  collectable: false,
  name: 'Sunforge Arena',
  description: dedent /*html*/ `
    Minions here have +0/+1/+0.
  `,
  setId: CARD_SETS.TUTORIAL,
  rarity: RARITIES.TOKEN,
  art: defaultCardArt('locations/xenkai-arena'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>(
        'tutorial-sunforge-arena',
        game,
        card,
        {
          mixins: [
            new CardAuraModifierMixin<MinionCard>(game, card, {
              // a Location rotating out has no battlefield: it affects no one
              isElligible: candidate =>
                isMinion(candidate) && card.isOnSameBattlefieldAs(candidate),
              getModifiers() {
                return [
                  new SimpleStatsBuffModifier(
                    'tutorial-sunforge-arena-aura',
                    game,
                    card,
                    {
                      cmd: 0,
                      atk: 1,
                      hp: 0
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
