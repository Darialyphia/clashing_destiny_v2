import { INTERACTION_STATES } from '@game/engine/src/game/game.enums';
import { isDefined } from '@game/shared';
import { useIsGameCovered } from '../../composables/useGameCover';
import type { HandCard } from '../battle';
import type { Choices } from '../useChoices';
import { handCardOf } from './live-face';
import type { LiveGame } from './live-game';

const { CHOOSING_CARDS, REARRANGING_CARDS, ASK_QUESTION } = INTERACTION_STATES;

/** Asks the player what the game wants to know, when it isn't something to pick on the board. */
export const useLiveChoices = (game: LiveGame, choices: Choices) => {
  const { client, state, playerId, find } = game;
  // the first one comes as soon as the game is ready: it waits for the versus screen to be gone
  const isCovered = useIsGameCovered();

  /** what is asked, that stays the same until something else is */
  const asked = computed(() => {
    const { interaction } = state.value;
    const me = playerId.value;
    if (client.value.isSpectator || isCovered.value) return null;
    if (interaction.state === CHOOSING_CARDS) {
      const { initialPlayers, playerConfig } = interaction.ctx;
      if (!initialPlayers.includes(me)) return null;
      return JSON.stringify([interaction.state, playerConfig[me]?.choices]);
    }
    if (
      interaction.state !== REARRANGING_CARDS &&
      interaction.state !== ASK_QUESTION
    ) {
      return null;
    }
    if (!interaction.ctx.players.includes(me)) return null;
    return JSON.stringify([
      interaction.state,
      interaction.state === ASK_QUESTION
        ? interaction.ctx.questionId
        : interaction.ctx.buckets
    ]);
  });
  const isPending = computed(() =>
    state.value.interaction.ctx.players.includes(playerId.value)
  );
  const cardsOf = (ids: string[]): HandCard[] =>
    ids
      .map(id => find.value.card(id))
      .filter(isDefined)
      .map(card => handCardOf(card, find.value));

  /** when the game moves on to something else: the others are done too */
  const waitForOthers = (question: string) =>
    new Promise<void>(resolve => {
      const stop = watch(asked, now => {
        if (now === question) return;
        stop();
        resolve();
      });
    });

  let answered: string | null = null;
  const ask = async (question: string) => {
    answered = null;
    const { interaction } = state.value;
    if (interaction.state === CHOOSING_CARDS) {
      const { playerConfig, initialPlayers } = interaction.ctx;
      const config = playerConfig[playerId.value];
      if (!config) return;
      const isReplacing = /replace/i.test(config.label);
      const { choices: ids } = config;
      const isAlone = initialPlayers.length === 1;
      const send = (answer: string[]) => {
        answered = question;
        client.value.chooseCards(answer.map(id => ids.indexOf(id)));
      };
      const picked = await choices.ask({
        kind: 'pick',
        label: config.label,
        cards: cardsOf(ids),
        min: config.minChoiceCount,
        max: config.maxChoiceCount,
        verb: isReplacing ? 'Replace' : undefined,
        none: isReplacing ? 'Keep all' : undefined,
        opponent: isAlone
          ? undefined
          : answer => {
              send(answer);
              return waitForOthers(question);
            }
      });
      if (isAlone) send(picked);
      return;
    }
    if (interaction.state === REARRANGING_CARDS) {
      const { label, buckets } = interaction.ctx;
      const { top, bottom } = await choices.ask({
        kind: 'arrange',
        label,
        cards: cardsOf(buckets.flatMap(({ cards }) => cards))
      });
      answered = question;
      client.value.commitRearrangeCards([
        { id: 'top', cards: top },
        // the game takes them from the last one that is drawn
        { id: 'bottom', cards: [...bottom].reverse() }
      ]);
      return;
    }
    if (interaction.state === ASK_QUESTION) {
      const { label, source, choices: answers } = interaction.ctx;
      const face = game.faceOf(source);
      if (!face) return;
      const answer = await choices.ask({
        kind: 'question',
        label,
        source: face,
        answers: answers.map(({ id, label }) => ({ id, label }))
      });
      answered = question;
      client.value.answerQuestion(answer);
    }
  };

  watch(
    asked,
    question => {
      choices.dismiss();
      // after a reload, the player may have answered already
      if (question && isPending.value) ask(question);
    },
    { immediate: true }
  );

  // the answer can be lost along with the connection: the game still asks once it's back
  const askAgain = () => {
    const question = asked.value;
    if (!question || question !== answered || !isPending.value) return;
    choices.dismiss();
    ask(question);
  };
  onUnmounted(client.value.onInitialized(askAgain));
  return { askAgain };
};
