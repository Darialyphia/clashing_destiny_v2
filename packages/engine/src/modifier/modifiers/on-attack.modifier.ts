import { KEYWORDS } from '../../card/card-keywords';
import { CardEffectTriggeredEvent } from '../../card/card.events';
import type { AnyCard } from '../../card/entities/card.entity';
import type { MinionCard } from '../../card/entities/minion.entity';
import type { Game } from '../../game/game';
import { GAME_EVENTS } from '../../game/game.events';
import type { AfterDeclareAttackTargetEvent } from '../../game/systems/combat.system';
import { GameEventModifierMixin } from '../mixins/game-event.mixin';
import { KeywordModifierMixin } from '../mixins/keyword.mixin';
import type { ModifierMixin } from '../modifier-mixin';
import { Modifier, type ModifierOptions } from '../modifier.entity';

export class OnAttackModifier extends Modifier<MinionCard> {
  constructor(
    game: Game,
    source: AnyCard,
    // the name, description, icon and group are for an effect given by another card, to tell players what it does
    private options: Pick<
      ModifierOptions<MinionCard>,
      'name' | 'description' | 'icon' | 'groupKey'
    > & {
      mixins?: ModifierMixin<MinionCard>[];
      handler: (
        event: AfterDeclareAttackTargetEvent,
        modifier: Modifier<MinionCard>
      ) => void;
    }
  ) {
    super(KEYWORDS.ON_ATTACK.id, game, source, {
      name: options.name ?? KEYWORDS.ON_ATTACK.name,
      description: options.description ?? KEYWORDS.ON_ATTACK.description,
      icon: options.icon,
      groupKey: options.groupKey,
      mixins: [
        new KeywordModifierMixin(game, KEYWORDS.ON_ATTACK),
        new GameEventModifierMixin(game, {
          eventName: GAME_EVENTS.AFTER_DECLARE_ATTACK_TARGET,
          filter: event => event.data.attacker.equals(this.target),
          handler: event => this.onDamage(event)
        }),
        ...(options.mixins || [])
      ]
    });
  }

  private async onDamage(event: AfterDeclareAttackTargetEvent) {
    await this.game.emit(
      GAME_EVENTS.CARD_EFFECT_TRIGGERED,
      new CardEffectTriggeredEvent({
        card: this.target,
        message: `${this.target.blueprint.name} triggers its On Attack effect.`
      })
    );
    await this.options.handler(event, this);
  }
}
