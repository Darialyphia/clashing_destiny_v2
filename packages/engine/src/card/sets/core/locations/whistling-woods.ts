import dedent from 'dedent';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { LocationCard } from '../../../entities/location.entity';
import type { MinionCard } from '../../../entities/minion.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { CardEffectTriggeredEvent } from '../../../card.events';

export const whistlingWoods: LocationBlueprint = {
  id: 'whistling-woods',
  kind: CARD_KINDS.LOCATION,
  collectable: true,
  name: 'Whistling Woods',
  description: dedent /*html*/ `
    <rt-timing>Once per turn per player</rt-timing> When a minion attacks here, move it to your base after combat.
  `,
  setId: CARD_SETS.CORE,
  rarity: RARITIES.COMMON,
  art: defaultCardArt('locations/whistling-woods'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    const getRetreatSpace = (minion: MinionCard) =>
      minion.player.boardSide.base.find(space => minion.canMoveTo(space));

    // each player has their own use every turn, so their attackers are counted separately
    const makeRetreatMixin = (isCounted: (attacker: MinionCard) => boolean) =>
      new GameEventModifierMixin<typeof GAME_EVENTS.AFTER_RESOLVE_COMBAT, LocationCard>(
        game,
        {
          eventName: GAME_EVENTS.AFTER_RESOLVE_COMBAT,
          frequencyPerGameTurn: 1,
          // an attacker that cannot go back to its base does not use the effect up
          filter: ({ data: { attacker } }) =>
            isCounted(attacker) &&
            attacker.isAlive &&
            attacker.location === card.location &&
            attacker.canMove &&
            !!getRetreatSpace(attacker),
          async handler({ data: { attacker } }) {
            const destination = getRetreatSpace(attacker);
            if (!destination) return;

            await game.emit(
              GAME_EVENTS.CARD_EFFECT_TRIGGERED,
              new CardEffectTriggeredEvent({
                card,
                message: 'Whistling Woods effect triggered'
              })
            );
            await attacker.moveToSpace(destination);
          }
        }
      );

    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>('whistling-woods', game, card, {
        mixins: [
          makeRetreatMixin(attacker => attacker.isAlly(card)),
          makeRetreatMixin(attacker => attacker.isEnemy(card))
        ]
      })
    );
  },
  async onPlay() {}
};
