import { KEYWORDS } from '../../card/card-keywords';
import { CardEffectTriggeredEvent } from '../../card/card.events';
import type { AnyCard } from '../../card/entities/card.entity';
import type { MinionCard } from '../../card/entities/minion.entity';
import type { Game } from '../../game/game';
import { GAME_EVENTS } from '../../game/game.events';
import { CardAuraModifierMixin } from '../mixins/aura.mixin';
import { KeywordModifierMixin } from '../mixins/keyword.mixin';
import { TogglableModifierMixin } from '../mixins/togglable.mixin';
import type { ModifierMixin } from '../modifier-mixin';
import type { Modifier } from '../modifier.entity';
import { WhileOnBoardModifier } from './while-on-board.modifier';

export class ZealModifier extends WhileOnBoardModifier<MinionCard> {
  constructor(
    modifierType: string,
    game: Game,
    source: AnyCard,
    options: {
      mixins?: ModifierMixin<MinionCard>[];
      zealedModifiers: Modifier<MinionCard>[];
      amount: number;
      onGainZeal?: (candidate: MinionCard) => void;
      onLoseZeal?: (candidate: MinionCard) => void;
    }
  ) {
    super(modifierType, game, source, {
      name: KEYWORDS.ZEAL.name,
      description: KEYWORDS.ZEAL.description.replace(' X', ` ${options.amount}`),
      mixins: [
        // the card only has the keyword while its Zeal is active
        new KeywordModifierMixin(game, KEYWORDS.ZEAL),
        new CardAuraModifierMixin<MinionCard>(game, source, {
          isElligible: candidate => {
            return candidate.equals(this.target);
          },
          getModifiers() {
            return options.zealedModifiers;
          },
          onGainAura: async candidate => {
            if (options.onGainZeal) {
              await this.game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card: candidate,
                  message: `${candidate.blueprint.name} becomes Zealed!`
                })
              );
              await options.onGainZeal(candidate);
            }
          },
          onLoseAura(candidate) {
            options.onLoseZeal?.(candidate);
          }
        }),
        new TogglableModifierMixin(
          game,
          () =>
            this.target.isOnBattlefield &&
            this.target.battlefield!.commandmentScore >= options.amount
        ),
        ...(options.mixins ?? [])
      ]
    });
  }
}
