import { KEYWORDS } from '../../card/card-keywords';
import { CardEffectTriggeredEvent } from '../../card/card.events';
import type { AnyCard } from '../../card/entities/card.entity';
import type { MinionCard } from '../../card/entities/minion.entity';
import type { Game } from '../../game/game';
import { GAME_EVENTS } from '../../game/game.events';
import { GameEventModifierMixin } from '../mixins/game-event.mixin';
import { KeywordModifierMixin } from '../mixins/keyword.mixin';
import type { ModifierMixin } from '../modifier-mixin';
import { Modifier } from '../modifier.entity';

export class RegenerationModifier extends Modifier<MinionCard> {
  constructor(
    game: Game,
    source: AnyCard,
    options: { amount: number; mixins?: ModifierMixin<MinionCard>[] }
  ) {
    super(KEYWORDS.REGENERATION.id, game, source, {
      icon: 'icons/keyword-regeneration',
      name: () => KEYWORDS.REGENERATION.name.replace('X', this.stacks.toString()),
      description: () =>
        KEYWORDS.REGENERATION.description.replace('X', this.stacks.toString()),
      isUnique: true,
      stacks: options.amount,
      mixins: [
        new KeywordModifierMixin(game, KEYWORDS.REGENERATION),
        new GameEventModifierMixin(game, {
          eventName: GAME_EVENTS.TURN_START,
          filter: () =>
            this.target.isAlive && this.target.remainingHp < this.target.maxHp,
          handler: async () => {
            await game.emit(
              GAME_EVENTS.CARD_EFFECT_TRIGGERED,
              new CardEffectTriggeredEvent({
                card: this.target,
                message: `${this.target.blueprint.name} regenerates ${this.stacks} health.`
              })
            );
            await this.target.heal(this.stacks);
          }
        }),
        ...(options.mixins ?? [])
      ]
    });
  }
}
