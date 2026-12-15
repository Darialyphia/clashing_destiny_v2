import dedent from 'dedent';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import type { LocationCard } from '../../../entities/location.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { isDefined } from '@game/shared';
import { SimpleCommandmentBuffModifier } from '../../../../modifier/modifiers/simple-commandment-modifier';

const CONFIG = {
  COMMANDMENT_BUFF: 1
};

export const xenkaiArena: LocationBlueprint = {
  id: 'crowds-favor',
  kind: CARD_KINDS.LOCATION,
  collectable: true,
  name: 'Xenkai Arena',
  description: dedent /*html*/ `
    Minion(s) at this battlefield with the highest Attack have +${CONFIG.COMMANDMENT_BUFF}/+0/+0.
  `,
  setId: CARD_SETS.CORE,
  rarity: RARITIES.COMMON,
  art: defaultCardArt('locations/xenkai-arena'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>('crowds-favor', game, card, {
        mixins: [
          new CardAuraModifierMixin(game, card, {
            isElligible(candidate) {
              // a Location rotating out has no battlefield: it affects no one
              if (!card.battlefield) return false;
              if (!isMinion(candidate)) return false;

              const highestAttackOnBattlefield = Math.max(
                ...card
                  .battlefield!.allSpaces.map(space => space.card)
                  .filter(isDefined)
                  .filter(isMinion)
                  .map(minion => minion.atk)
              );
              if (candidate.atk !== highestAttackOnBattlefield) return false;

              return card.battlefield!.has(candidate);
            },
            getModifiers() {
              return [
                new SimpleCommandmentBuffModifier(
                  'crowds-favor-commandment-buff',
                  game,
                  card,
                  {
                    isUnique: false,
                    amount: CONFIG.COMMANDMENT_BUFF
                  }
                )
              ];
            }
          })
        ]
      })
    );
  },
  async onPlay() {}
};
