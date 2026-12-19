import { AIMoveEvaluator } from '../../ai/ai-move-evaluator';
import { CARD_LOCATIONS } from '../../card/card.enums';
import type { Game } from '../../game/game';
import { INTERACTION_STATES } from '../../game/game.enums';
import type { SerializedInput } from '../../input/input-system';
import { ZONE_NAMES, type GameView } from './game-view';

/**
 * What a player has to decide now, with every legal option.
 * Nothing in it comes from the scores of the heuristic AI.
 */
export type Decision = {
  question: string;
  options: string[];
  // how many options to pick
  min: number;
  max: number;
  // indices are those of the options picked
  toInput: (indices: number[]) => SerializedInput;
  // the options the heuristic AI would pick
  heuristicPick: number[];
};

type Option = { label: string; input: SerializedInput };

export const getInputKey = (input: SerializedInput) =>
  JSON.stringify([input.type, input.payload]);

const describeInput = (game: Game, view: GameView, input: SerializedInput): string => {
  const card = (id: string) => view.name(game.cardSystem.getCardById(id)!);
  switch (input.type) {
    case 'pass':
      return 'Pass';
    case 'declarePlayCard': {
      const played = game.cardSystem.getCardById(input.payload.id)!;
      return `Play ${played.blueprint.name} (cost ${played.manaCost})`;
    }
    case 'move': {
      // any slot of the base is as good as another for a minion going back to it
      if (input.payload.zone === CARD_LOCATIONS.BASE) {
        return `Move ${card(input.payload.cardId)} to your base`;
      }
      const space = game.playerSystem
        .getPlayerById(input.payload.playerId)!
        .boardSide.getSpace(input.payload.zone, input.payload.index);
      return `Move ${card(input.payload.cardId)} to ${view.describeSpace(space)}`;
    }
    case 'declareAttack':
      return `Attack ${card(input.payload.targetId)} with ${card(input.payload.attackerId)}`;
    case 'score':
      return `Score with ${card(input.payload.minionId)}`;
    case 'declareUseCardAbility':
      return `Use the ability of ${card(input.payload.cardId)}`;
    case 'selectCardOnBoard': {
      // a Location stands for its battlefield, when setting a Secret for instance
      const { location } = game.cardSystem.getCardById(input.payload.cardId)!;
      const where = location ? ` (${ZONE_NAMES[location] ?? location})` : '';
      return `Choose ${card(input.payload.cardId)}${where}`;
    }
    case 'selectSpaceOnBoard':
      return `Choose ${view.describeSpace(game.boardSystem.getBoardSpaceById(input.payload.id)!)}`;
    case 'commitCardSelection':
    case 'commitSpaceSelection':
      return 'Confirm the current selection';
    case 'cancelInteraction':
      return 'Cancel (a card being played goes back to your hand, at no cost)';
    default:
      return input.type;
  }
};

const getQuestion = (game: Game, view: GameView) => {
  const { state, ctx } = game.interaction.getContext();
  if (
    state !== INTERACTION_STATES.SELECTING_CARDS_ON_BOARD &&
    state !== INTERACTION_STATES.SELECTING_SPACE_ON_BOARD
  ) {
    return 'You have the initiative. Choose your action.';
  }
  const { source: sourceId } = ctx.serialize();
  const source = game.cardSystem.getCardById(sourceId);
  const label =
    state === INTERACTION_STATES.SELECTING_CARDS_ON_BOARD
      ? ctx.label
      : 'Select a space on the board';
  return `Choose for ${source ? view.name(source) : 'an effect'}: ${label}.`;
};

/**
 * @param excluded keys of the inputs the engine rejected, not to offer them again
 */
export const getDecision = (
  game: Game,
  playerId: string,
  view: GameView,
  cancelledPlays: ReadonlySet<string>,
  excluded: ReadonlySet<string>
): Decision | null => {
  const evaluator = new AIMoveEvaluator(game, playerId, { cancelledPlays });
  const moves = evaluator.getPossibleMoves();
  if (!moves.length) return null;
  const [heuristicMove] = moves;
  const player = game.playerSystem.getPlayerById(playerId)!;
  const interaction = game.interaction.getContext();

  // the evaluator only returns its own favourite for these two, so the options come from the game
  if (interaction.state === INTERACTION_STATES.ASK_QUESTION) {
    const choices = interaction.ctx.getChoices();
    const { source, label } = interaction.ctx.serialize();
    const heuristicId = (heuristicMove.input.payload as { id: string }).id;
    return {
      question: `Question from ${view.name(game.cardSystem.getCardById(source)!)}: ${label}`,
      options: choices.map(choice => choice.label),
      min: 1,
      max: 1,
      toInput: ([index]) => ({
        type: 'answerQuestion',
        payload: { playerId, id: choices[index].id }
      }),
      heuristicPick: [choices.findIndex(choice => choice.id === heuristicId)]
    };
  }
  if (interaction.state === INTERACTION_STATES.CHOOSING_CARDS) {
    const { choices, minChoiceCount, maxChoiceCount, label } =
      interaction.ctx.getPlayerConfig(player);
    return {
      question: `${label}.`,
      options: choices.map(
        ({ card }) =>
          `${card.blueprint.name} (cost ${card.manaCost}, supply ${card.manaSupply})`
      ),
      min: Math.min(minChoiceCount, choices.length),
      max: Math.min(maxChoiceCount, choices.length),
      toInput: indices => ({ type: 'chooseCards', payload: { playerId, indices } }),
      heuristicPick: (heuristicMove.input.payload as { indices: number[] }).indices
    };
  }

  // sorted by label, as the order of the evaluator is its ranking
  const options: Option[] = moves
    .filter(move => !excluded.has(getInputKey(move.input)))
    .map(({ input }) => ({ label: describeInput(game, view, input), input }))
    .sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true }));
  // options that come down to the same thing, like playing one copy of a card or the other
  const uniqueOptions = options.filter(
    (option, index) => options.findIndex(o => o.label === option.label) === index
  );
  if (!uniqueOptions.length) return null;
  const heuristicLabel = describeInput(game, view, heuristicMove.input);

  return {
    question: getQuestion(game, view),
    options: uniqueOptions.map(option => option.label),
    min: 1,
    max: 1,
    toInput: ([index]) => uniqueOptions[index].input,
    heuristicPick: [
      Math.max(
        0,
        uniqueOptions.findIndex(option => option.label === heuristicLabel)
      )
    ]
  };
};
