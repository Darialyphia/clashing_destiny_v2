import dedent from 'dedent';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt, isMinion } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { LocationCard } from '../../../entities/location.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { isDefined } from '@game/shared';

const CONFIG = {
  HEAL: 2
};

const getDamagedMinionsHere = (card: LocationCard) =>
  (card.battlefield?.allSpaces ?? [])
    .map(space => space.card)
    .filter(isDefined)
    .filter(isMinion)
    .filter(minion => minion.remainingHp < minion.maxHp);

export const aymaraOasis: LocationBlueprint = {
  id: 'aymara-oasis',
  kind: CARD_KINDS.LOCATION,
  collectable: true,
  name: 'Aymara Oasis',
  description: dedent /*html*/ `
    At the end of the turn, heal minions here for ${CONFIG.HEAL}.
  `,
  setId: CARD_SETS.CORE,
  rarity: RARITIES.COMMON,
  art: defaultCardArt('locations/aymara-oasis'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>('aymara-oasis', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.TURN_END,
            filter: () => getDamagedMinionsHere(card).length > 0,
            async handler() {
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Aymara Oasis effect triggered'
                })
              );
              for (const minion of getDamagedMinionsHere(card)) {
                await minion.heal(CONFIG.HEAL);
              }
            }
          })
        ]
      })
    );
  },
  async onPlay() {}
};
