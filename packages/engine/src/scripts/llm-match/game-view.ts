import { isArtifact, isMinion } from '../../card/card-utils';
import { CARD_KINDS, CARD_LOCATIONS } from '../../card/card.enums';
import type { AnyCard } from '../../card/entities/card.entity';
import type { BoardSpace } from '../../board/board-space.entity';
import { defaultConfig } from '../../config';
import type { Game } from '../../game/game';
import { GAME_PHASES } from '../../game/game.enums';
import { GAME_EVENTS } from '../../game/game.events';
import type { Player } from '../../player/player.entity';
import { describeLocationText } from './card-text';

export const ZONE_NAMES: Record<string, string> = {
  [CARD_LOCATIONS.BASE]: 'base',
  [CARD_LOCATIONS.LEFT_BATTLEFIELD]: 'left battlefield',
  [CARD_LOCATIONS.RIGHT_BATTLEFIELD]: 'right battlefield'
};

const MAX_LOG_LINES = 30;

// the win condition is checked before the turn counter goes up, so one more turn than MAX_TURNS is played
export const LAST_TURN = defaultConfig.MAX_TURNS + 1;

type LogEntry = { turn: number; text: string };

/**
 * The game as one player sees it, written as text.
 * It must never show what is hidden from that player: the opponent's hand, reserve and Secrets, or any deck order.
 */
export class GameView {
  private readonly refs = new Map<string, number>();

  private readonly log: LogEntry[] = [];

  private readonly unsubscribers: Array<() => void> = [];

  constructor(
    private readonly game: Game,
    private readonly playerId: string
  ) {
    this.recordEvents();
  }

  shutdown() {
    this.unsubscribers.forEach(unsubscribe => unsubscribe());
  }

  private get player() {
    return this.game.playerSystem.getPlayerById(this.playerId)!;
  }

  private get turn() {
    return this.game.turnSystem.elapsedTurns + 1;
  }

  who(player: Player) {
    return player.id === this.playerId ? 'You' : 'Opponent';
  }

  private isHidden(card: AnyCard) {
    if (card.player.id === this.playerId) return false;
    if (card.kind === CARD_KINDS.SECRET) return !card.isRevealed;
    const isInHiddenZone =
      card.location === CARD_LOCATIONS.HAND ||
      card.location === CARD_LOCATIONS.RESERVE ||
      card.location === CARD_LOCATIONS.MAIN_DECK;
    return isInHiddenZone && !card.isRevealed;
  }

  // a short number tells copies of a card apart
  name(card: AnyCard) {
    if (this.isHidden(card)) {
      return card.kind === CARD_KINDS.SECRET ? 'a face-down Secret' : 'a hidden card';
    }
    if (!this.refs.has(card.id)) this.refs.set(card.id, this.refs.size + 1);
    const owner = card.player.id === this.playerId ? 'your' : 'enemy';
    return `${owner} ${card.blueprint.name} #${this.refs.get(card.id)}`;
  }

  describeSpace(space: BoardSpace) {
    const owner = space.position.playerId === this.playerId ? 'your' : 'enemy';
    const front = space.inFront;
    const facing = front
      ? `, facing ${front.card ? this.name(front.card) : 'nothing'}`
      : '';
    return `${owner} ${ZONE_NAMES[space.position.zone]} slot ${space.position.index + 1}${facing}`;
  }

  private record(text: string) {
    this.log.push({ turn: this.turn, text });
  }

  private recordEvents() {
    const { game } = this;
    this.unsubscribers.push(
      game.on(GAME_EVENTS.CARD_AFTER_PLAY, ({ data: { card } }) => {
        // the rotation plays them
        if (card.kind === CARD_KINDS.LOCATION) return;
        const where =
          card.kind === CARD_KINDS.SECRET && card.location
            ? ` at the ${ZONE_NAMES[card.location] ?? 'board'}`
            : '';
        this.record(`${this.who(card.player)} played ${this.name(card)}${where}`);
      }),
      game.on(GAME_EVENTS.ABILITY_BEFORE_USE, ({ data: { card } }) => {
        this.record(`${this.who(card.player)} used the ability of ${this.name(card)}`);
      }),
      game.on(GAME_EVENTS.CARD_AFTER_MOVE, ({ data: { card, to } }) => {
        this.record(`${this.name(card)} moved to ${this.describeSpace(to)}`);
      }),
      game.on(
        GAME_EVENTS.AFTER_DECLARE_ATTACK_TARGET,
        ({ data: { attacker, target } }) => {
          this.record(`${this.name(attacker)} attacked ${this.name(target)}`);
        }
      ),
      game.on(GAME_EVENTS.CARD_AFTER_TAKE_DAMAGE, ({ data: { card, amount } }) => {
        this.record(
          `${this.name(card)} took ${amount} damage (${card.remainingHp} HP left)`
        );
      }),
      game.on(GAME_EVENTS.CARD_AFTER_DESTROY, ({ data: { card } }) => {
        this.record(`${this.name(card)} was destroyed`);
      }),
      game.on(GAME_EVENTS.AFTER_SCORE, ({ data: { card, newScore, battlefield } }) => {
        this.record(
          `${this.name(card)} scored (${this.who(card.player)}: ${newScore} influence at the ${ZONE_NAMES[battlefield.zone]})`
        );
      }),
      game.on(GAME_EVENTS.SECRET_TRIGGERED, ({ data: { card } }) => {
        this.record(`The Secret ${this.name(card)} triggered`);
      }),
      game.on(GAME_EVENTS.TURN_PASS, ({ data: { player } }) => {
        this.record(`${this.who(player)} passed`);
      }),
      game.on(GAME_EVENTS.BATTLEFIELD_SCORED, ({ data }) => {
        this.record(
          `${this.who(data.winner.player)} won the ${ZONE_NAMES[data.battledield.zone]} ${data.winner.score}-${data.loser.score}: +1 VP`
        );
      })
    );
  }

  private describeModifiers(card: AnyCard) {
    const names = card.modifiers.list
      .filter(modifier => modifier.isEnabled)
      .map(modifier => {
        const { name, stacks } = modifier.serialize();
        return name?.replace(/\bX\b/, String(stacks));
      })
      .filter((name): name is string => !!name);
    return names.length ? ` {${[...new Set(names)].join(', ')}}` : '';
  }

  private describeCardInPlay(card: AnyCard | null) {
    if (!card) return 'empty';
    const status = (card as { isExhausted?: boolean }).isExhausted
      ? 'EXHAUSTED'
      : 'ready';
    if (isMinion(card)) {
      const hasMoved = card.serialize().hasMovedThisTurn ? ', already moved' : '';
      return `${this.name(card)} ${card.commandment}/${card.atk}/${card.remainingHp} (max HP ${card.maxHp}) ${status}${hasMoved}${this.describeModifiers(card)}`;
    }
    if (isArtifact(card)) {
      return `${this.name(card)} (artifact, durability ${card.remainingDurability}) ${status}${this.describeModifiers(card)}`;
    }
    return this.name(card);
  }

  private describeBattlefield(side: 'leftBattlefield' | 'rightBattlefield') {
    const mine = this.player.boardSide[side];
    const theirs = mine.opponentBattlefield;
    const location = mine.locationCard ?? theirs.locationCard;
    const secrets = [
      mine.secretCard ? `Your Secret here: ${this.name(mine.secretCard)}.` : '',
      theirs.secretCard ? 'The opponent has a face-down Secret here.' : ''
    ].filter(Boolean);

    return [
      `${ZONE_NAMES[mine.zone].toUpperCase()} - influence: you ${mine.commandmentScore}, opponent ${theirs.commandmentScore}`,
      location ? `  Location: ${describeLocationText(location.blueprint)}` : '',
      ...secrets.map(secret => `  ${secret}`),
      ...mine.spaces.map(
        (space, index) =>
          `  slot ${index + 1}: ${this.describeCardInPlay(space.card)}  <->  ${this.describeCardInPlay(theirs.spaces[index].card)}`
      )
    ]
      .filter(Boolean)
      .join('\n');
  }

  private describeBase(player: Player) {
    const cards = player.boardSide.base.flatMap((space, index) =>
      space.card ? [`  slot ${index + 1}: ${this.describeCardInPlay(space.card)}`] : []
    );
    return cards.length ? cards.join('\n') : '  empty';
  }

  describeState() {
    const { player, game } = this;
    const opponent = player.opponent;
    const { turnSystem, config } = game;
    // the first initiative of the turn alternates, starting with player 1
    const startsNextTurn = this.turn % 2 === 0 ? player.isPlayer1 : !player.isPlayer1;
    const listNames = (cards: Iterable<AnyCard>) =>
      [...cards].map(card => card.blueprint.name).join(', ') || 'none';
    const revealed = opponent.cardManager.hand.filter(card => card.isRevealed);

    return [
      `TURN ${this.turn} of ${LAST_TURN}. VP: you ${player.victoryPoints}, opponent ${opponent.victoryPoints} (${config.VICTORY_POINTS_TO_WIN} to win).`,
      `Initiative: ${this.who(turnSystem.initiativePlayer).toLowerCase()}. ${startsNextTurn ? 'You take' : 'The opponent takes'} the first action next turn.`,
      turnSystem.passedPlayers.some(p => p.equals(opponent))
        ? 'The opponent has just passed: if you pass too, the turn ends now.'
        : '',
      game.gamePhaseSystem.getState() === GAME_PHASES.DRAW
        ? 'Nobody has drawn or received their mana for this turn yet.'
        : `Mana: you ${player.mana}, opponent ${opponent.mana}.`,
      '',
      'Each slot line is: your slot <-> the enemy slot in front of it. Stats are influence/attack/current HP.',
      this.describeBattlefield('leftBattlefield'),
      this.describeBattlefield('rightBattlefield'),
      'YOUR BASE',
      this.describeBase(player),
      'ENEMY BASE',
      this.describeBase(opponent),
      '',
      'YOUR HAND',
      player.cardManager.hand
        .map(
          card =>
            `  ${this.name(card)} (cost ${card.manaCost}, supply ${card.manaSupply})`
        )
        .join('\n') || '  empty',
      `Your Reserve: ${listNames(player.cardManager.reserve)}`,
      `Your discard pile: ${listNames(player.cardManager.discardPile)}`,
      `Opponent: ${opponent.cardManager.hand.length} cards in hand (known: ${listNames(revealed)}), ${opponent.cardManager.reserve.size} in Reserve`,
      `Opponent's discard pile: ${listNames(opponent.cardManager.discardPile)}`
    ]
      .filter((line, index, lines) => line !== '' || lines[index - 1] !== '')
      .join('\n');
  }

  // what happened this turn and the one before
  describeRecentEvents() {
    const lines = this.log
      .filter(entry => entry.turn >= this.turn - 1)
      .slice(-MAX_LOG_LINES)
      .map(entry => `[turn ${entry.turn}] ${entry.text}`);
    return lines.length ? lines.join('\n') : 'nothing yet';
  }
}
