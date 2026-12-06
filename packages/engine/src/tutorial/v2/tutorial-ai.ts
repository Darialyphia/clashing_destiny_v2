import type { Battlefield } from '../../board/battlefield';
import { isArtifact, isMinion, isSecret } from '../../card/card-utils';
import type { AnyCard } from '../../card/entities/card.entity';
import type { MinionCard } from '../../card/entities/minion.entity';
import type { Game } from '../../game/game';
import { GAME_PHASES, INTERACTION_STATES } from '../../game/game.enums';
import type { InteractionContext } from '../../game/systems/game-interaction.system';
import type { SerializedInput } from '../../input/input-system';
import type { Player } from '../../player/player.entity';
import { waitFor } from '@game/shared';
import { GAME_EVENTS } from '../../game/game.events';
import type { TutorialContext } from './tutorial';
import { BATTLEFIELD_ZONES, type BattlefieldZone } from './tutorial-goals';

/**
 * A rule-based opponent for tutorial skirmishes: predictable on purpose, so players can learn its habits.
 * Each decision is one input; the AI only acts through dispatched inputs, so a retry replays it.
 */

export type TutorialAiMinionAction =
  | { type: 'attack'; target: MinionCard }
  | { type: 'score' };

/**
 * What a ready minion on a battlefield does when the AI considers it. null: it waits.
 * A mission gives each of the AI's cards a profile.
 */
export type TutorialAiProfile = (minion: MinionCard) => TutorialAiMinionAction | null;

const canKill = (attacker: MinionCard, target: MinionCard) =>
  target.remainingHp <= attacker.atk;

/**
 * A minion it can kill first, then an exhausted one (exhausted minions don't strike back),
 * then board order.
 */
const pickTarget = (
  attacker: MinionCard,
  targets: MinionCard[]
): MinionCard | undefined =>
  targets
    .map((target, index) => ({ target, index }))
    .sort(
      (a, b) =>
        Number(canKill(attacker, b.target)) - Number(canKill(attacker, a.target)) ||
        Number(b.target.isExhausted) - Number(a.target.isExhausted) ||
        a.index - b.index
    )[0]?.target;

const attack = (
  minion: MinionCard,
  filter: (target: MinionCard) => boolean = () => true
): TutorialAiMinionAction | null => {
  const target = pickTarget(minion, minion.potentialAttackTargets.filter(filter));
  return target ? { type: 'attack', target } : null;
};

const score: TutorialAiProfile = () => ({ type: 'score' });

// an exhausted minion doesn't strike back
const survivesStrikeBack = (attacker: MinionCard, target: MinionCard) =>
  target.isExhausted || target.atk < attacker.remainingHp;

export const TUTORIAL_AI_PROFILES = {
  // always scores, like a Shrine Keeper
  scorer: score,
  // attacks the exhausted minion it can kill, otherwise any exhausted minion,
  // and waits while there is none, like an Executioner
  hunter: minion => attack(minion, target => target.isExhausted),
  // scores when behind on its battlefield, otherwise attacks, like an Initiate.
  // It scores when there is nothing to attack
  skirmisher: minion => {
    if (minion.battlefield?.isLosing) return score(minion);
    return attack(minion) ?? score(minion);
  },
  // attacks a minion it can kill and survive the strike back, otherwise scores.
  // The profile of minions without one, good enough for a full game
  standard: minion =>
    attack(
      minion,
      target => canKill(minion, target) && survivesStrikeBack(minion, target)
    ) ?? score(minion)
} satisfies Record<string, TutorialAiProfile>;

export type TutorialAiOptions = {
  // the player the AI plays, player 2 by default
  playerId?: string;
  // by blueprint id
  profiles?: Record<string, TutorialAiProfile>;
  // for minions without a profile, standard by default
  defaultProfile?: TutorialAiProfile;
  // the battlefields it moves to, both by default: a single-board mission only uses the left one
  battlefields?: BattlefieldZone[];
  /**
   * Which card in hand it plays first, highest first; null: never plays it.
   * By default the most expensive one, so it spends its mana on its strongest card.
   */
  playPriority?: (card: AnyCard) => number | null;
};

const getAiPlayer = (game: Game, options: TutorialAiOptions): Player =>
  options.playerId
    ? game.playerSystem.getPlayerById(options.playerId)!
    : game.playerSystem.player2;

const toInput = (
  player: Player,
  minion: MinionCard,
  action: TutorialAiMinionAction
): SerializedInput =>
  action.type === 'score'
    ? { type: 'score', payload: { playerId: player.id, minionId: minion.id } }
    : {
        type: 'declareAttack',
        payload: {
          playerId: player.id,
          attackerId: minion.id,
          targetId: action.target.id
        }
      };

// a card played when it can't be is lost. card.canPlay() only answers once the card is being played,
// so this checks its parts the main phase can: mana, level, the card's own rule, and room on the board
const canPlayFromHand = (game: Game, card: AnyCard) => {
  const blueprint = card.blueprint as {
    canPlay?: (game: Game, card: AnyCard) => boolean;
  };
  if (!card.canPayManaCost || !card.meetsLevelRequirement) return false;
  if (blueprint.canPlay && !blueprint.canPlay(game, card)) return false;
  if (isMinion(card)) return card.potentialSummonPositions.length > 0;
  if (isArtifact(card)) return card.potentialPlayPositions.length > 0;
  if (isSecret(card)) {
    const { leftBattlefield, rightBattlefield } = card.player.boardSide;
    return !leftBattlefield.secretCard || !rightBattlefield.secretCard;
  }
  return true;
};

const playCardInput = (player: Player, card: AnyCard): SerializedInput => ({
  type: 'declarePlayCard',
  payload: { playerId: player.id, id: card.id }
});

const getPlayCardInputs = (game: Game, player: Player, options: TutorialAiOptions) => {
  const playPriority = options.playPriority ?? ((card: AnyCard) => card.manaCost);
  return (
    player.cardManager.hand
      .map(card => ({ card, priority: playPriority(card) }))
      .filter(
        (candidate): candidate is { card: AnyCard; priority: number } =>
          candidate.priority !== null && canPlayFromHand(game, candidate.card)
      )
      // stable: hand order breaks ties
      .sort((a, b) => b.priority - a.priority)
      .map(candidate => playCardInput(player, candidate.card))
  );
};

const sumInfluence = (minions: MinionCard[]) =>
  minions.reduce((total, minion) => total + minion.commandment, 0);

const readyMinionsOn = (battlefield: Battlefield, player: Player) =>
  battlefield.allSpaces
    .map(space => space.card)
    .filter((card): card is MinionCard => !!card && !card.isExhausted)
    .filter(minion => minion.player.equals(player));

/**
 * How much a battlefield needs reinforcements: how far behind the AI is in influence there,
 * then how much more influence the enemy's ready minions there can still score than its own.
 */
const getNeed = (battlefield: Battlefield, player: Player) => [
  battlefield.opponentCommandmentScore - battlefield.commandmentScore,
  sumInfluence(readyMinionsOn(battlefield, player.opponent)) -
    sumInfluence(readyMinionsOn(battlefield, player))
];

// highest first, comparing the first values, then the next ones on a tie
const compareRanks = (a: number[], b: number[]) =>
  a.map((value, index) => b[index] - value).find(difference => difference !== 0) ?? 0;

// each minion of the Base that can move, to the neediest battlefield it can reach
const getMoveInputs = (player: Player, options: TutorialAiOptions) => {
  const zones = options.battlefields ?? BATTLEFIELD_ZONES;
  const battlefields = [
    player.boardSide.leftBattlefield,
    player.boardSide.rightBattlefield
  ]
    .filter(battlefield => zones.includes(battlefield.zone))
    // stable: the left battlefield wins a tie
    .sort((a, b) => compareRanks(getNeed(a, player), getNeed(b, player)));

  return player.minionsInBase.flatMap((minion): SerializedInput[] => {
    if (!minion.canMoveManually) return [];
    const destinations = minion.potentialMoveTargets;
    for (const battlefield of battlefields) {
      const space = destinations.find(space => space.position.zone === battlefield.zone);
      if (!space) continue;
      return [
        {
          type: 'move',
          payload: {
            playerId: player.id,
            cardId: minion.id,
            zone: battlefield.zone,
            index: space.index
          }
        }
      ];
    }
    return [];
  });
};

// what each ready minion on a battlefield does, by profile, in board order
const getProfileInputs = (player: Player, options: TutorialAiOptions) =>
  player.minionsInBattlefield.flatMap((minion): SerializedInput[] => {
    if (minion.isExhausted) return [];
    const profile =
      options.profiles?.[minion.blueprintId] ??
      options.defaultProfile ??
      TUTORIAL_AI_PROFILES.standard;
    const action = profile(minion);
    // attack targets come from the minion's legal ones, scoring is checked here
    if (!action || (action.type === 'score' && !minion.canScore)) return [];
    return [toInput(player, minion, action)];
  });

const rankTargets = (cards: AnyCard[], player: Player, options: TutorialAiOptions) => {
  const zones: string[] = options.battlefields ?? BATTLEFIELD_ZONES;
  const isOnUnusedBattlefield = (card: AnyCard) =>
    BATTLEFIELD_ZONES.includes(card.location as BattlefieldZone) &&
    !zones.includes(card.location!);
  const rank = (card: AnyCard) => [
    Number(!card.player.equals(player)),
    Number(!isOnUnusedBattlefield(card)),
    isMinion(card) ? card.commandment : 0
  ];
  return [...cards].sort((a, b) => compareRanks(rank(a), rank(b)));
};

const byScore =
  <T>(getScore: (item: T) => number) =>
  (a: T, b: T) =>
    getScore(b) - getScore(a);

const cancelInput = (player: Player): SerializedInput => ({
  type: 'cancelInteraction',
  payload: { playerId: player.id }
});

const answerInteraction = (
  game: Game,
  player: Player,
  interaction: InteractionContext,
  options: TutorialAiOptions
): SerializedInput | null => {
  const playerId = player.id;
  const cancel = cancelInput(player);
  // most interactions wait for one player only
  const isAsked = (ctx: { players: Player[] }) => ctx.players.some(p => p.equals(player));

  switch (interaction.state) {
    case INTERACTION_STATES.SELECTING_SPACE_ON_BOARD: {
      const { ctx } = interaction;
      if (!isAsked(ctx)) return null;
      const { selectedSpaces, canCommit, canCancel } = ctx.serialize();
      const [space] = ctx.elligibleSpaces;
      // it selects one space, more only when it has to
      if (space && (selectedSpaces.length === 0 || !canCommit)) {
        return { type: 'selectSpaceOnBoard', payload: { playerId, id: space.id } };
      }
      if (canCommit) return { type: 'commitSpaceSelection', payload: { playerId } };
      return canCancel ? cancel : null;
    }
    case INTERACTION_STATES.SELECTING_CARDS_ON_BOARD: {
      const { ctx } = interaction;
      if (!isAsked(ctx)) return null;
      const { selectedCards, elligibleCards, canCommit, canCancel } = ctx.serialize();
      const [card] = rankTargets(
        elligibleCards.map(id => game.cardSystem.getCardById(id)!),
        player,
        options
      );
      // it selects one card, more only when it has to
      if (card && (selectedCards.length === 0 || !canCommit)) {
        return { type: 'selectCardOnBoard', payload: { playerId, cardId: card.id } };
      }
      if (canCommit) return { type: 'commitCardSelection', payload: { playerId } };
      return canCancel ? cancel : null;
    }
    case INTERACTION_STATES.CHOOSING_CARDS: {
      const { ctx } = interaction;
      // players who already chose are done
      if (!ctx.serialize().players.includes(playerId)) return null;
      const choices = ctx.getChoices(player);
      const { minChoiceCount } = ctx.getPlayerConfig(player);
      // as few as it may: it replaces no card
      const indices = choices
        .map((choice, index) => ({
          index,
          score: choice.aiHints.shouldPick(game, player)
        }))
        .sort(byScore(choice => choice.score))
        .slice(0, minChoiceCount)
        .map(choice => choice.index);
      return { type: 'chooseCards', payload: { playerId, indices } };
    }
    case INTERACTION_STATES.ASK_QUESTION: {
      const { ctx } = interaction;
      if (!isAsked(ctx)) return null;
      const [choice] = ctx
        .getChoices()
        .sort(byScore(choice => choice.aiHints.shouldPick(game, player, choice.id)));
      return choice
        ? { type: 'answerQuestion', payload: { playerId, id: choice.id } }
        : null;
    }
    case INTERACTION_STATES.REARRANGING_CARDS: {
      const { ctx } = interaction;
      if (!isAsked(ctx)) return null;
      // keeps the order it was given
      return {
        type: 'commitRearrangeCards',
        payload: {
          playerId,
          buckets: ctx.buckets.map(bucket => ({
            id: bucket.id,
            cards: bucket.cards.map(card => card.id)
          }))
        }
      };
    }
    case INTERACTION_STATES.CHOOSING_CHAIN_EFFECT: {
      const { ctx } = interaction;
      if (!isAsked(ctx)) return null;
      const [id] = ctx.serialize().elligibleEffectsIds;
      return id ? { type: 'chooseChainEffects', payload: { playerId, id } } : null;
    }
    default:
      // using an ability commits on its own
      return null;
  }
};

const isAiTurn = (game: Game, player: Player) =>
  game.gamePhaseSystem.getState() === GAME_PHASES.MAIN &&
  game.turnSystem.initiativePlayer.equals(player) &&
  !game.combatSystem.isCombatOngoing;

const decide = (
  game: Game,
  options: TutorialAiOptions,
  isAvoided: (input: SerializedInput) => boolean
): SerializedInput | null => {
  if (game.gamePhaseSystem.getState() === GAME_PHASES.GAME_END) return null;
  const player = getAiPlayer(game, options);
  const pass: SerializedInput = { type: 'pass', payload: { playerId: player.id } };

  const interaction = game.interaction.getContext();
  if (interaction.state !== INTERACTION_STATES.IDLE) {
    const answer = answerInteraction(game, player, interaction, options);
    if (!answer || !isAvoided(answer)) return answer;
    // its answer failed: it gives up instead, when it can
    const cancel = cancelInput(player);
    return isAvoided(cancel) ? null : cancel;
  }

  const chain = game.effectChainSystem.currentChain;
  // it never responds to an effect chain
  if (chain) return chain.currentPlayer.equals(player) ? pass : null;

  if (!isAiTurn(game, player)) return null;

  const candidates = [
    ...getPlayCardInputs(game, player, options),
    ...getMoveInputs(player, options),
    ...getProfileInputs(player, options)
  ];
  return candidates.find(input => !isAvoided(input)) ?? pass;
};

/**
 * The input the AI dispatches next, or null when it isn't its move.
 * It answers what the game asks it first (a position, a target, a choice), then on its turn:
 * 1. plays a card from hand, by priority;
 * 2. moves a minion from the Base to the battlefield that needs it most;
 * 3. acts with a ready minion on a battlefield, by profile, in board order;
 * 4. passes.
 */
export const getTutorialAiInput = (game: Game, options: TutorialAiOptions = {}) =>
  decide(game, options, () => false);

export type StartTutorialAiOptions = TutorialAiOptions & {
  // how long it waits before each input, so the player can follow. 700ms by default
  delayMs?: number;
};

const inputKey = (input: SerializedInput) => JSON.stringify(input);

/**
 * Plays the AI's moves as the game asks for them, until the game ends or the returned function is called.
 * Stop it in the step's teardown: a retry creates a new game, and an AI started on it again.
 * It decides after each client update; an input that fails, or a card whose play it had to cancel,
 * isn't tried again that turn, so it can't loop.
 */
export const startTutorialAi = (
  ctx: TutorialContext,
  options: StartTutorialAiOptions = {}
) => {
  const { game, client } = ctx;
  const { delayMs = 700 } = options;
  const playerId = getAiPlayer(game, options).id;

  const avoided = new Set<string>();
  const isAvoided = (input: SerializedInput) => avoided.has(inputKey(input));
  let lastInput: SerializedInput | null = null;
  let isActing = false;
  let isStopped = false;

  const avoidCardBeingPlayed = () => {
    const phase = game.gamePhaseSystem.getContext();
    if (phase.state !== GAME_PHASES.PLAY_CARD) return;
    avoided.add(inputKey(playCardInput(phase.ctx.card.player, phase.ctx.card)));
  };

  const act = async () => {
    if (isStopped || isActing) return;
    if (game.gamePhaseSystem.getState() === GAME_PHASES.GAME_END) return stop();
    if (!decide(game, options, isAvoided)) return;

    isActing = true;
    try {
      await waitFor(delayMs);
      if (isStopped) return;
      // the game may have changed while it waited
      const input = decide(game, options, isAvoided);
      if (!input) return;
      if (input.type === 'cancelInteraction') avoidCardBeingPlayed();
      lastInput = input;
      // not awaited: playing a card waits for the position and targets the AI selects next
      void game.dispatch(input);
    } finally {
      isActing = false;
    }
  };

  const unsubscribers = [
    client.onUpdateCompleted(() => void act()),
    game.on(GAME_EVENTS.TURN_START, async () => avoided.clear()),
    game.on(GAME_EVENTS.ERROR, async event => {
      const failedInput = event.data.debugDump.history.at(-1);
      if (!lastInput || failedInput?.payload.playerId !== playerId) return;
      avoided.add(inputKey(lastInput));
      // a failed input may not change the game, so no update would come
      setTimeout(() => void act());
    })
  ];

  const stop = () => {
    isStopped = true;
    for (const unsubscribe of unsubscribers) unsubscribe();
  };

  void act();
  return stop;
};
