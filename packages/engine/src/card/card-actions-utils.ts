import { isDefined } from '@game/shared';
import type { BoardSpace } from '../board/board-space.entity';
import type { Game } from '../game/game';
import { GAME_EVENTS } from '../game/game.events';
import { CardInterceptorModifierMixin } from '../modifier/mixins/interceptor.mixin';
import type { ModifierMixin } from '../modifier/modifier-mixin';
import { Modifier } from '../modifier/modifier.entity';
import { SimpleAttackBuffModifier } from '../modifier/modifiers/simple-attack-buff.modifier';
import { SimpleCommandmentBuffModifier } from '../modifier/modifiers/simple-commandment-modifier';
import { SimpleHealthBuffModifier } from '../modifier/modifiers/simple-health-buff.modifier';
import type { AnyCard } from './entities/card.entity';
import type { MinionCard } from './entities/minion.entity';
import type { Player } from '../player/player.entity';
import { PlayerPredictEvent } from '../player/player.events';

export const scry = async (game: Game, card: AnyCard, amount: number) => {
  const cards = card.player.cardManager.mainDeck.peek(amount);

  const result = await game.interaction.rearrangeCards<{
    top: AnyCard[];
    bottom: AnyCard[];
  }>({
    player: card.player,
    source: card,
    canCancel: false,
    label: `Drag cards to put them at the top or bottom of your deck`,
    buckets: [
      { id: 'top', label: 'Top', cards: cards.slice() },
      { id: 'bottom', label: 'Bottom', cards: [] }
    ]
  });

  if (result.cancelled) {
    return { cancelled: true };
  }

  result.result.top.reverse().forEach(card => {
    card.player.cardManager.mainDeck.pluck(card);
    card.player.cardManager.mainDeck.addToTop(card);
  });
  result.result.bottom.reverse().forEach(card => {
    card.player.cardManager.mainDeck.pluck(card);
    card.player.cardManager.mainDeck.addToBottom(card);
  });

  return { cancelled: false, cards, result: result.result };
};

export const discover = async <T extends AnyCard>(
  game: Game,
  card: AnyCard,
  choicePool: T[]
) => {
  const choices: AnyCard[] = [];
  const maxChoices = Math.min(3, choicePool.length);

  for (let i = 0; i < maxChoices; i++) {
    const index = game.rngSystem.nextInt(choicePool.length - 1);
    choices.push(...choicePool.splice(index, 1));
  }
  const result = await game.interaction.chooseCards<T, false>({
    players: {
      [card.player.id]: {
        minChoiceCount: 1,
        maxChoiceCount: 1,
        label: 'Choose a card to add to your hand',
        choices: choices.map(c => ({
          card: c,
          aiHints: { shouldPick: () => 1 }
        })),
        timeoutFallback: [choicePool[0]]
      }
    },
    canCancel: false
  });

  if (result.cancelled) {
    return { cancelled: true };
  }

  const playerResult = result.result[card.player.id];
  for (const selectedCard of playerResult.cards) {
    await selectedCard.addToHand();
  }

  return { cancelled: false, cards: playerResult.cards, choices };
};

export const predict = async (game: Game, card: AnyCard) => {
  const choices: AnyCard[] = [];
  const choicePool = Array.from(card.player.cardManager.mainDeck.cards);
  // with nothing to look at, the player did not predict
  if (!choicePool.length) return { cancelled: false, cards: [] };

  const maxChoices = Math.min(3, choicePool.length);

  for (let i = 0; i < maxChoices; i++) {
    const index = game.rngSystem.nextInt(choicePool.length - 1);
    choices.push(...choicePool.splice(index, 1));
  }
  const result = await game.interaction.chooseCards<AnyCard, false>({
    players: {
      [card.player.id]: {
        minChoiceCount: 1,
        maxChoiceCount: 1,
        choices: choices.map(c => ({
          card: c,
          aiHints: { shouldPick: () => 1 }
        })),
        timeoutFallback: [choices[0]],
        label: 'Choose a card to put on top of your deck'
      }
    },
    canCancel: false
  });

  if (result.cancelled) {
    return { cancelled: true };
  }

  const playerResult = result.result[card.player.id];
  for (const selectedCard of playerResult.cards) {
    await selectedCard.sendToTopOfDeck();
  }

  await game.emit(
    GAME_EVENTS.PLAYER_AFTER_PREDICT,
    new PlayerPredictEvent({ player: card.player, source: card, seenCards: choices })
  );

  return { cancelled: false, cards: playerResult.cards };
};

/**
 * how many times a player predicted this turn, end of turn effects included:
 * the turn count has already gone up when they run, so the turn is looked up from its start instead
 */
export const countPredictionsThisTurn = (game: Game, player: Player) => {
  const events = player.eventTracker.getEventsSince(game.turnSystem.elapsedTurns - 1);
  const turnStart = events.findLastIndex(
    event => event.data.eventName === GAME_EVENTS.TURN_START
  );
  return events
    .slice(turnStart + 1)
    .filter(
      event =>
        event.data.eventName === GAME_EVENTS.PLAYER_AFTER_PREDICT &&
        (event.data.event as PlayerPredictEvent).data.player.equals(player)
    ).length;
};

export const discardFromHand = async (
  game: Game,
  card: AnyCard,
  options: { min: number; max: number; predicate?: (card: AnyCard) => boolean }
) => {
  const cards = card.player.cardManager.hand.filter(
    c => !options.predicate || options.predicate(c)
  );
  if (cards.length === 0 || cards.length < options.min) {
    return { cancelled: false, discardedCards: [] };
  }

  const result = await game.interaction.chooseCards<AnyCard, false>({
    players: {
      [card.player.id]: {
        minChoiceCount: options.min,
        maxChoiceCount: options.max,
        choices: cards.map(c => ({
          card: c,
          aiHints: { shouldPick: () => 1 }
        })),
        timeoutFallback: cards.slice(0, options.min),
        label:
          options.min === options.max
            ? `Choose ${options.max} cards to discard`
            : `Choose up to ${options.max} cards to discard`
      }
    },
    canCancel: false
  });

  if (result.cancelled) {
    return { cancelled: true };
  }

  const playerResult = result.result[card.player.id];
  for (const discardedCard of playerResult.cards) {
    await discardedCard.discard();
  }

  return {
    cancelled: false,
    discardedCards: playerResult.cards
  };
};

export const askMandatoryYesNoQuestion = async ({
  game,
  card,
  player = card.player,
  questionId,
  label,
  timeoutFallback = 'no',
  aiChoice
}: {
  game: Game;
  card: AnyCard;
  // defaults to the card's owner
  player?: Player;
  questionId: string;
  label: string;
  timeoutFallback?: 'yes' | 'no';
  aiChoice: 'yes' | 'no';
}) => {
  const answer = await game.interaction.askQuestion({
    player,
    canCancel: false,
    label,
    questionId,
    source: card,
    timeoutFallback,
    choices: [
      {
        id: 'yes',
        label: 'Yes',
        aiHints: {
          shouldPick: () => (aiChoice === 'yes' ? 1 : 0)
        }
      },
      {
        id: 'no',
        label: 'No',
        aiHints: {
          shouldPick: () => (aiChoice === 'no' ? 1 : 0)
        }
      }
    ]
  });
  if (answer.cancelled) return true;

  return answer.result === 'yes';
};

export const statsBuff = async (
  game: Game,
  source: AnyCard,
  card: MinionCard,
  options: {
    modifierType: string;
    atk?: number | (() => number);
    maxHp?: number | (() => number);
    cmd?: number | (() => number);
    mixins?: () => ModifierMixin<MinionCard>[];
  }
) => {
  if (isDefined(options.atk)) {
    await card.modifiers.add(
      new SimpleAttackBuffModifier(`${options.modifierType}-atk`, game, source, {
        amount: options.atk,
        mixins: options.mixins?.() ?? []
      })
    );
  }

  if (isDefined(options.maxHp)) {
    await card.modifiers.add(
      new SimpleHealthBuffModifier(`${options.modifierType}-hp`, game, source, {
        amount: options.maxHp,
        mixins: options.mixins?.() ?? []
      })
    );
  }

  if (isDefined(options.cmd)) {
    await card.modifiers.add(
      new SimpleCommandmentBuffModifier(`${options.modifierType}-cmd`, game, source, {
        amount: options.cmd,
        mixins: options.mixins?.() ?? []
      })
    );
  }
};

/**
 * gives the control of a minion to the player whose space it is put on, for as long as it stays on the board
 * it did not move: it keeps its damage, its effects and whether it is exhausted
 */
export const takeControl = async (
  game: Game,
  source: AnyCard,
  minion: MinionCard,
  destination: BoardSpace
) => {
  const controller = destination.player;
  // Removing the card from the board clears its player interceptor,
  // so control naturally ends whenever it leaves the board later on.
  minion.removeFromCurrentLocation();
  await minion.modifiers.add(
    new Modifier<MinionCard>(`${source.blueprintId}-control`, game, source, {
      mixins: [
        new CardInterceptorModifierMixin(game, {
          key: 'player',
          interceptor: () => controller
        })
      ]
    })
  );
  destination.placeCard(minion);
};
