import dedent from 'dedent';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt, formatStatsBuff, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { LocationCard } from '../../../entities/location.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { CardAuraModifierMixin } from '../../../../modifier/mixins/aura.mixin';
import { SimpleStatsBuffModifier } from '../../../../modifier/modifiers/simple-stats-modifier';
import type { MinionCard } from '../../../entities/minion.entity';
import type { Battlefield } from '../../../../board/battlefield';
import { AIEvaluationInterceptorMixin } from '../../../../ai/ai-evaluation-interceptor.mixin';
import { getBattlefield } from '../../../../ai/evaluation';

const CONFIG = {
  BUFF: { cmd: 2, atk: 2, hp: 2 }
};

const countMinionsOfPlayerAt = (battlefield: Battlefield | null) =>
  battlefield?.spaces.filter(space => space.isOccupied).length ?? 0;

export const theSolitarySpire: LocationBlueprint = {
  id: 'the-solitary-spire',
  kind: CARD_KINDS.LOCATION,
  collectable: true,
  name: 'The Solitary Spire',
  description: dedent /*html*/ `
    If a player has only one minion here, it has ${formatStatsBuff(CONFIG.BUFF)}.
  `,
  setId: CARD_SETS.CORE,
  rarity: RARITIES.COMMON,
  art: defaultCardArt('locations/the-solitary-spire'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>('the-solitary-spire', game, card, {
        mixins: [
          new CardAuraModifierMixin<MinionCard>(game, card, {
            isElligible(candidate) {
              return (
                isMinion(candidate) &&
                card.isOnSameBattlefieldAs(candidate) &&
                countMinionsOfPlayerAt(candidate.battlefield) === 1
              );
            },
            getModifiers() {
              return [
                new SimpleStatsBuffModifier('the-solitary-spire-aura', game, card, {
                  ...CONFIG.BUFF
                })
              ];
            }
          }),
          // a minion alone here already has the buff: only one that would come here alone still gains it
          new AIEvaluationInterceptorMixin(game, {
            key: 'commandment',
            interceptor(value, { minion, zone }) {
              if (zone !== card.location || minion.location === zone) return value;
              const isAlone =
                countMinionsOfPlayerAt(getBattlefield(minion.player, zone)) === 0;
              return isAlone ? value + CONFIG.BUFF.cmd : value;
            }
          })
        ]
      })
    );
  },
  async onPlay() {}
};
