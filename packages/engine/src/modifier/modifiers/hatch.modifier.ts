import type { MinionBlueprint } from '../../card/card-blueprint';
import { CardEffectTriggeredEvent } from '../../card/card.events';
import { MinionHatchedEvent } from '../../card/events/minion.events';
import type { AnyCard } from '../../card/entities/card.entity';
import type { MinionCard } from '../../card/entities/minion.entity';
import type { Game } from '../../game/game';
import { GAME_EVENTS } from '../../game/game.events';
import { GameEventModifierMixin } from '../mixins/game-event.mixin';
import type { ModifierMixin } from '../modifier-mixin';
import { Modifier } from '../modifier.entity';

export const HATCH_MODIFIER_TYPE = 'hatch';

/**
 * what an Egg hatches into
 * it hatches at the first start of turn it is on the board for: events only reach the listeners there were when
 * they were emitted, so an Egg laid during a start of turn waits for the next one
 */
export class HatchModifier extends Modifier<MinionCard> {
  constructor(
    game: Game,
    source: AnyCard,
    private options: { blueprint: MinionBlueprint; mixins?: ModifierMixin<MinionCard>[] }
  ) {
    super(HATCH_MODIFIER_TYPE, game, source, {
      name: `Egg of ${options.blueprint.name}`,
      description: `At the start of the next turn, I hatch into ${options.blueprint.name}.`,
      isUnique: true,
      mixins: [
        new GameEventModifierMixin(game, {
          eventName: GAME_EVENTS.TURN_START,
          filter: () => this.target.isOnBoard,
          handler: () => this.hatch()
        }),
        ...(options.mixins ?? [])
      ]
    });
  }

  get blueprint() {
    return this.options.blueprint;
  }

  /**
   * replaces the Egg with what it hatches into, ready: it is not destroyed, so nothing dies
   * the hatchling is not played, but its On Enter effects trigger
   */
  async hatch() {
    const egg = this.target;
    const space = egg.position;
    if (!space || !egg.isOnBoard) return;

    await this.game.emit(
      GAME_EVENTS.CARD_EFFECT_TRIGGERED,
      new CardEffectTriggeredEvent({
        card: egg,
        message: `The Egg hatches into ${this.blueprint.name}.`
      })
    );
    await egg.sendToBanishPile();
    const hatchling = await egg.player.generateCard<MinionCard>(
      this.blueprint.id,
      egg.isFoil,
      egg.foilEffectId
    );
    await hatchling.playImmediatelyAt(space, {
      shouldExhaust: false,
      triggersOnEnter: true
    });
    await this.game.emit(
      GAME_EVENTS.MINION_HATCHED,
      new MinionHatchedEvent({ egg, card: hatchling })
    );
  }
}
