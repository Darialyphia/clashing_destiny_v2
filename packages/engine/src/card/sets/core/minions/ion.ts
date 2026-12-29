import dedent from 'dedent';
import { evaluateCardsGained } from '../../../../ai/evaluation';
import { defaultAIMinion, mergeMinionTraits } from '../../../../ai/hint-personas';
import { onEnterTrait } from '../../../../ai/minion-traits';
import { GAME_EVENTS } from '../../../../game/game.events';
import { GameEventModifierMixin } from '../../../../modifier/mixins/game-event.mixin';
import { Modifier } from '../../../../modifier/modifier.entity';
import { OnEnterModifier } from '../../../../modifier/modifiers/on-enter.modifier';
import { CardEffectTriggeredEvent } from '../../../card.events';
import type { MinionCard } from '../../../entities/minion.entity';
import type { MinionBlueprint } from '../../../card-blueprint';
import { defaultCardArt, emptyBoardSpaceTargetRules } from '../../../card-utils';
import {
  CARD_KINDS,
  CARD_LOCATIONS,
  CARD_SETS,
  CARD_SPEED,
  RARITIES
} from '../../../card.enums';
import { FACTION_IDS } from '../../../factions/factions';

const CONFIG = {
  CARDS_DRAWN: 1
};

export const ion: MinionBlueprint = {
  id: 'ion',
  name: 'Ion',
  description: dedent /*html*/ `
  <rt-trigger>On Enter</rt-trigger> Draw a card.
  When you see me while <rt-keyword>Predicting</rt-keyword>, play me.
  `,
  collectable: false,
  setId: CARD_SETS.CORE,
  art: defaultCardArt('minions/ion'),
  sounds: {
    play: 'sfx_spell_diretidefrenzy',
    attack: 'sfx_neutral_swordmechaz0r_attack_swing',
    dealDamage: 'sfx_neutral_silitharveteran_attack_impact',
    takeDamage: 'sfx_neutral_silitharveteran_hit',
    death: 'sfx_neutral_silitharveteran_death'
  },
  kind: CARD_KINDS.MINION,
  rarity: RARITIES.TOKEN,
  manaCost: 2,
  manaSupply: 2,
  level: 1,
  exp: 1,
  factionId: FACTION_IDS.NEUTRAL,
  speed: CARD_SPEED.SLOW,
  tags: [],
  atk: 1,
  maxHp: 1,
  commandment: 1,
  canPlay: () => true,
  abilities: [],
  async onInit(game, card) {
    await card.modifiers.add(
      new OnEnterModifier(game, card, {
        async handler() {
          await card.player.cardManager.draw(CONFIG.CARDS_DRAWN);
        }
      })
    );

    await card.modifiers.add(
      new Modifier<MinionCard>('ion-predicted', game, card, {
        mixins: [
          new GameEventModifierMixin(game, {
            eventName: GAME_EVENTS.PLAYER_AFTER_PREDICT,
            filter: event =>
              event.data.seenCards.some(seen => seen.equals(card)) &&
              card.location === CARD_LOCATIONS.MAIN_DECK &&
              card.hasAvailablePosition,
            async handler() {
              // the same spaces as when it is played: its base, and battlefields like Tideworn Harbor
              const positions = card.potentialSummonPositions;
              const targetResult = await emptyBoardSpaceTargetRules.getTargets({
                game,
                card,
                label: 'Select position to play Ion',
                predicate: space => positions.includes(space),
                canCancel: false,
                aiHints: {
                  shouldPick: space =>
                    1 + card.blueprint.aiHints.shouldSummonAt(game, card, space)
                }
              });
              if (targetResult.cancelled) return;
              const [space] = targetResult.result.spaces;
              if (!space) return;

              await card.playImmediatelyAt(space, {
                shouldExhaust: false,
                triggersOnEnter: true
              });
              await game.emit(
                GAME_EVENTS.CARD_EFFECT_TRIGGERED,
                new CardEffectTriggeredEvent({
                  card,
                  message: 'Ion joins from the deck.'
                })
              );
            }
          })
        ]
      })
    );
  },
  async onPlay() {},
  aiHints: mergeMinionTraits(
    defaultAIMinion,
    onEnterTrait((game, card) =>
      card.player.cardManager.mainDeck.remaining > 0
        ? evaluateCardsGained(card.player, card.player, CONFIG.CARDS_DRAWN)
        : 0
    )
  )
};
