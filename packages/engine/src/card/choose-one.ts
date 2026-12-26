import type { MaybePromise } from '@game/shared';
import type { Game } from '../game/game';
import type { AnyCard } from './entities/card.entity';

/**
 * one of the effects of a "Choose one" card
 */
export type EffectChoice = {
  id: string;
  // plain text: it is shown in a button
  label: string;
  // the worth of the effect for the card's owner right now, in AI_SCORE units
  evaluate: () => number;
  apply: () => MaybePromise<void>;
};

/**
 * makes the card's owner choose one of the effects, then applies it
 * running out of time picks the first one
 */
export const chooseOne = async ({
  game,
  card,
  label = 'Choose one',
  choices
}: {
  game: Game;
  card: AnyCard;
  label?: string;
  choices: [EffectChoice, ...EffectChoice[]];
}) => {
  const answer = await game.interaction.askQuestion({
    player: card.player,
    source: card,
    canCancel: false,
    questionId: `${card.blueprintId}-choose-one`,
    label,
    timeoutFallback: choices[0].id,
    choices: choices.map(({ id, label, evaluate }) => ({
      id,
      label,
      aiHints: { shouldPick: evaluate }
    }))
  });
  if (answer.cancelled) return;

  await choices.find(choice => choice.id === answer.result)?.apply();
};

/**
 * the worth of a "Choose one" effect: its best choice
 */
export const evaluateBestChoice = (choices: EffectChoice[]) =>
  Math.max(...choices.map(choice => choice.evaluate()));
