import dedent from 'dedent';
import type { LocationBlueprint } from '../../../card-blueprint';
import { defaultCardArt } from '../../../card-utils';
import { CARD_SETS, CARD_KINDS, RARITIES, CARD_SPEED } from '../../../card.enums';
import type { LocationCard } from '../../../entities/location.entity';
import { WhileOnBattlefieldModifier } from '../../../../modifier/modifiers/while-on-board.modifier';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { CardEffectTriggeredEvent } from '../../../card.events';
import { COMBAT_STEPS } from '../../../../game/game.enums';

export const fieldOfBrokenBlades: LocationBlueprint = {
  id: 'field-of-broken-blades',
  kind: CARD_KINDS.LOCATION,
  collectable: true,
  name: 'Field of Broken Blades',
  description: dedent /*html*/ `
    The first time a minion attacks and destroys an enemy here each turn, ready it.
  `,
  setId: CARD_SETS.CORE,
  rarity: RARITIES.COMMON,
  art: defaultCardArt('locations/field-of-broken-blades'),
  speed: CARD_SPEED.SLOW,
  tags: [],
  async onInit(game, card) {
    // the attacker is exhausted at the end of the combat, after the destruction: it is readied once it is over
    let victorId: string | null = null;

    await card.modifiers.add(
      new WhileOnBattlefieldModifier<LocationCard>('field-of-broken-blades', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.CARD_AFTER_DESTROY,
            frequencyPerGameTurn: 1,
            filter(event) {
              const { state, attacker, defender } = game.combatSystem;
              return (
                state === COMBAT_STEPS.RESOLVING_COMBAT &&
                !!attacker?.equals(event.data.source) &&
                !!defender?.equals(event.data.card) &&
                attacker.location === card.location
              );
            },
            handler(event) {
              victorId = event.data.source.id;
            }
          }),
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.AFTER_RESOLVE_COMBAT,
            filter: event => event.data.attacker.id === victorId,
            async handler(event) {
              victorId = null;
              const { attacker } = event.data;
              if (!attacker.isAlive) return;
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Field of Broken Blades effect triggered'
                })
              );
              await attacker.wakeUp();
            }
          })
        ]
      })
    );
  },
  async onPlay() {}
};
