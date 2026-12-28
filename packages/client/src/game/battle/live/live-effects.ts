import { CARD_KINDS, CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import { FX_EVENTS } from '@game/engine/src/client/controllers/fx-controller';
import {
  GAME_EVENTS,
  type SerializedEvent,
  type SerializedStarEvent
} from '@game/engine/src/game/game.events';
import type { VFXSequence } from '@game/engine/src/game/systems/vfx.system';
import { usePlaySound } from '@/shared/composables/useSoundEffect';
import { useFxEvent } from '../../composables/useGameClient';
import {
  scoreId,
  spaceAt,
  spacesOf,
  type Battle,
  type BattleField,
  type BattleMinion,
  type BattleSide
} from '../battle';
import { SPARKS, spot } from '../useBattleFx';
import type { BattleParts } from '../useBattleParts';
import type { StagePoint } from '../useBattleStage';
import { secretSpot } from '../useSpotlight';
import { BANNER, SCORING } from '../useTurns';
import { influenceId, type LiveGame } from './live-game';
import type { LiveSelection } from './live-targets';
import type { LiveTurns } from './live-turns';

/** In milliseconds: how long the next event waits for what an event shows. */
const WAIT = {
  /** the damage can be read before what is defeated falls */
  damage: 300,
  /** between the units that are hit by the same thing */
  stagger: 60,
  heal: 260,
  fall: 480,
  /** what falls is gone, and the board settles */
  defeat: 180,
  landing: 380,
  token: 200,
  trigger: 320,
  ability: 380,
  secret: 750,
  draw: 100,
  score: 260
};
const ON_BOARD: (string | null)[] = [
  CARD_LOCATIONS.BASE,
  CARD_LOCATIONS.LEFT_BATTLEFIELD,
  CARD_LOCATIONS.RIGHT_BATTLEFIELD
];
/** What is seen as something of its own: things that happen before and after it aren't shown together. */
const STEPS: string[] = [
  GAME_EVENTS.CARD_BEFORE_PLAY,
  GAME_EVENTS.CARD_AFTER_PLAY,
  GAME_EVENTS.MINION_SUMMONED,
  GAME_EVENTS.CARD_AFTER_MOVE,
  GAME_EVENTS.SECRET_TRIGGERED,
  GAME_EVENTS.CARD_BEFORE_DEAL_COMBAT_DAMAGE,
  GAME_EVENTS.TURN_START,
  GAME_EVENTS.TURN_END
];

const wait = (duration: number) =>
  new Promise<void>(resolve => window.setTimeout(resolve, duration));
type EventOf<T extends SerializedStarEvent['eventName']> = Extract<
  SerializedStarEvent,
  { eventName: T }
>;

/** Shows what happens in the game, event by event: the next one plays once this one was seen. */
export const useLiveEffects = (
  game: LiveGame,
  { impacts, motion, locations, spotlight, details, fx, vfx }: BattleParts,
  turns: LiveTurns,
  selection: LiveSelection
) => {
  const { client, state, battle, ahead, landing, find } = game;
  const playSound = usePlaySound();
  /** the events that were shown with one that came before them */
  let shown = new WeakSet<object>();
  const isShown = (event: object) => shown.has(toRaw(event));
  const markShown = (event: object) => shown.add(toRaw(event));

  const sideOfCard = (cardId: string) => {
    const owner = find.value.card(cardId)?.serialize().player;
    return owner ? game.sideOf(owner) : 'theirs';
  };

  /** The player knows what they did themselves: everything else has to be shown. */
  const isOwn = (cardId: string) =>
    !client.value.isSpectator && sideOfCard(cardId) === 'mine';

  /** The events of a kind that come next, before anything else happens. */
  const comingUp = <T extends SerializedStarEvent['eventName']>(
    name: T,
    until: string[] = STEPS
  ): EventOf<T>['event'][] => {
    const found: EventOf<T>['event'][] = [];
    for (const { eventName, event } of client.value.fx.upcoming) {
      if (eventName === name) found.push(event as EventOf<T>['event']);
      else if (until.includes(eventName)) break;
    }
    return found.filter(event => !isShown(event));
  };

  // --- damage
  type Damage = SerializedEvent<'CARD_BEFORE_TAKE_DAMAGE'>;
  const hurt = (
    { card, amount }: Damage,
    push?: StagePoint,
    kind?: 'attack' | 'spell'
  ) => {
    const spaceId = game.placeOf(card);
    if (!spaceId) return;
    const hp = ahead.hp.get(card) ?? find.value.card(card)?.hp ?? 0;
    impacts.showDamage(spaceId, amount, push, kind);
    ahead.hp.set(card, hp - amount);
  };

  useFxEvent(FX_EVENTS.CARD_BEFORE_DEAL_COMBAT_DAMAGE, async event => {
    if (isShown(event)) return;
    const from = game.placeOf(event.card);
    const to = game.placeOf(event.target);
    if (!from || !to) return;
    // both strike in the rules too: one after the other, but the first one can't stop the second one
    const answer = comingUp(GAME_EVENTS.CARD_BEFORE_DEAL_COMBAT_DAMAGE, [
      GAME_EVENTS.COMBAT_ENDED
    ]).find(({ card }) => card === event.target);
    const blows = comingUp(GAME_EVENTS.CARD_BEFORE_TAKE_DAMAGE, [
      GAME_EVENTS.COMBAT_ENDED
    ]).filter(
      ({ source }) =>
        source === event.card || (answer && source === answer.card)
    );
    if (answer) markShown(answer);
    blows.forEach(markShown);
    await motion.fight(from, to, {
      isAnswered: !!answer,
      onContact: push => {
        for (const blow of blows) {
          const isMain = blow.card === event.target;
          hurt(blow, isMain ? push : undefined, 'attack');
        }
      }
    });
  });
  useFxEvent(FX_EVENTS.CARD_BEFORE_TAKE_DAMAGE, async event => {
    if (isShown(event)) return;
    // everything that is hit by the same thing, once each
    const hits = [event];
    for (const next of comingUp(GAME_EVENTS.CARD_BEFORE_TAKE_DAMAGE)) {
      if (next.source !== event.source) break;
      if (hits.some(({ card }) => card === next.card)) break;
      hits.push(next);
    }
    for (const hit of hits) {
      markShown(hit);
      hurt(hit);
      await wait(WAIT.stagger);
    }
    await wait(WAIT.damage);
  });
  // the state has it now
  useFxEvent(FX_EVENTS.CARD_AFTER_TAKE_DAMAGE, ({ card }) => {
    ahead.hp.delete(card.id);
  });
  useFxEvent(FX_EVENTS.MINION_AFTER_HEAL, async ({ card, amount }) => {
    const spaceId = game.placeOf(card.id);
    if (!spaceId || !amount) return;
    impacts.showHeal(spaceId, amount);
    await wait(WAIT.heal);
  });

  // --- what leaves the board
  useFxEvent(FX_EVENTS.CARD_BEFORE_DESTROY, async event => {
    if (isShown(event)) return;
    const falling = [event, ...comingUp(GAME_EVENTS.CARD_BEFORE_DESTROY)];
    falling.forEach(markShown);
    const places = falling
      .map(({ card }) => ({ card, spaceId: game.placeOf(card) }))
      .filter(({ spaceId }) => !!spaceId);
    if (!places.length) return;
    places.forEach(({ spaceId }) => impacts.showFall(spaceId!));
    await wait(WAIT.fall);
    for (const { card, spaceId } of places) {
      impacts.showDefeat(spaceId!);
      ahead.gone.add(card);
    }
    await wait(WAIT.defeat);
  });
  useFxEvent(FX_EVENTS.CARD_AFTER_CHANGE_LOCATION, async event => {
    const { card, from, to } = event;
    if (to === CARD_LOCATIONS.HAND && !ON_BOARD.includes(from)) {
      // the hands show it by themselves: one card after the other
      return wait(WAIT.draw);
    }
    if (!ON_BOARD.includes(from) || ON_BOARD.includes(to)) return;
    const spaceId = game.placeOf(card);
    if (!spaceId || !spaceAt(battle.value, spaceId)) return;
    ahead.gone.add(card);
    playSound('whoosh');
    fx.burst(spot(spaceId), {
      colors: SPARKS.dust,
      count: 20,
      power: 0.5,
      weight: 0
    });
  });

  // --- moving and scoring
  type Move = SerializedEvent<'CARD_AFTER_MOVE'>;
  useFxEvent(FX_EVENTS.CARD_AFTER_MOVE, async event => {
    if (isShown(event)) return;
    // two units that change places do it at the same time
    const swapped = comingUp(GAME_EVENTS.CARD_AFTER_MOVE, [
      GAME_EVENTS.CARD_AFTER_PLAY,
      GAME_EVENTS.TURN_END
    ]).find(
      ({ from, to }) => from.id === event.to.id && to.id === event.from.id
    );
    if (swapped) markShown(swapped);
    const slide = ({ card, from, to }: Move) =>
      motion.slide(from.id, to.id, () => ahead.places.set(card, to.id));
    await Promise.all([slide(event), swapped && slide(swapped)]);
  });
  useFxEvent(FX_EVENTS.BEFORE_SCORE, async ({ card, battlefield }) => {
    const from = game.placeOf(card);
    const field = game.fieldOfBattlefield(battlefield);
    if (!from || !field || isOwn(card)) return;
    await spotlight.aim(from, scoreId({ id: field }), 'score');
  });
  useFxEvent(FX_EVENTS.AFTER_SCORE, async ({ card, battlefield, newScore }) => {
    const from = game.placeOf(card);
    const id = game.fieldOfBattlefield(battlefield);
    const field = battle.value.fields.find(field => field.id === id);
    if (!from || !field) return;
    const side = sideOfCard(card);
    await motion.hop(from);
    await impacts.sendInfluence(
      field,
      side,
      from,
      Math.max(1, newScore - field.influence[side]),
      () => ahead.influence.set(influenceId(field.id, side), newScore)
    );
    await wait(WAIT.score);
  });
  useFxEvent(
    FX_EVENTS.BEFORE_DECLARE_ATTACK_TARGET,
    async ({ attacker, target }) => {
      if (isOwn(attacker)) return;
      const from = game.placeOf(attacker);
      const to = game.placeOf(target);
      if (from && to) await spotlight.aim(from, to, 'attack');
    }
  );

  // --- cards
  /** what a card is about to do something to */
  const targetsOf = (cardId: string, until: string[]) => {
    const ids = new Set<string>();
    const changed = new Set<string>();
    for (const { eventName, event, changes } of client.value.fx.upcoming) {
      if (until.includes(eventName)) break;
      if (
        eventName === GAME_EVENTS.CARD_BEFORE_TAKE_DAMAGE ||
        eventName === GAME_EVENTS.CARD_BEFORE_DESTROY
      ) {
        if (event.source === cardId) ids.add(event.card);
      } else if (eventName === GAME_EVENTS.MINION_AFTER_HEAL) {
        ids.add(event.card.id);
      } else if (eventName === GAME_EVENTS.CARD_AFTER_MOVE) {
        ids.add(event.card);
      }
      Object.keys(changes?.minions ?? {}).forEach(id => changed.add(id));
    }
    return [...(ids.size ? ids : changed)]
      .filter(id => id !== cardId)
      .map(game.placeOf)
      .filter((id): id is string => !!id && !!spaceAt(battle.value, id));
  };

  // --- the effects of the spells and the secrets
  const findCard = (cardId: string) => {
    const place = game.placeOf(cardId);
    if (place) return spot(place);
    const secret = game.placeOfSecret(cardId);
    return secret && secretSpot(secret, secret.side);
  };
  const loadVfx = () => {
    for (const { sequence } of comingUp(GAME_EVENTS.VFX_PLAY_SEQUENCE, [])) {
      void vfx.load(sequence);
    }
  };
  useFxEvent(FX_EVENTS.VFX_PLAY_SEQUENCE, ({ sequence }) =>
    vfx.play(sequence, findCard)
  );
  // to try effects from the console, without a card that has them
  if (import.meta.env.DEV) {
    Object.assign(window, {
      playVfx: (sequence: VFXSequence) => vfx.play(sequence, findCard)
    });
  }

  /**
   * Nobody plays a Location: it comes to a battlefield by itself.
   * At the start of a turn, the one on the left takes the place of the one on the right, and a new one comes to the left.
   */
  const placeLocation = async (cardId: string, id: BattleField['id']) => {
    const place = (at: BattleField['id'], card: string | null) =>
      ahead.locations.set(at, card);
    const field = battle.value.fields.find(field => field.id === id);
    const from = game.fieldOfLocation(cardId);
    if (!field || from === id) return;
    details.close();
    if (field.locationId) await locations.leave(id, () => place(id, null));
    if (!from) return locations.enter(id, () => place(id, cardId));
    await locations.move(from, id, () => {
      place(from, null);
      place(id, cardId);
    });
  };
  useFxEvent(FX_EVENTS.CARD_BEFORE_PLAY, async ({ card }) => {
    loadVfx();
    if (card.kind === CARD_KINDS.LOCATION) {
      const isLeft = card.location === CARD_LOCATIONS.LEFT_BATTLEFIELD;
      return placeLocation(card.id, isLeft ? 'left' : 'right');
    }
    if (isOwn(card.id)) {
      game.kept.value = null;
      // a unit has already landed
      if (landing.value?.id === card.id) return;
      playSound('play-card');
      if (card.kind === CARD_KINDS.SPELL && card.sounds?.play) {
        playSound(card.sounds.play);
      }
      const cost = find.value.card(card.id)?.upfrontCost ?? 0;
      for (const id of selection.lastPicked()) {
        fx.flow('.mana-reserve.mine .mana', spot(id), {
          colors: SPARKS.gold,
          count: 6 + cost * 4
        });
      }
      return;
    }
    const isSecret = card.kind === CARD_KINDS.SECRET;
    await spotlight.show(
      {
        face: isSecret ? null : game.faceOf(card.id),
        side: sideOfCard(card.id)
      },
      isSecret ? [] : targetsOf(card.id, [GAME_EVENTS.CARD_AFTER_PLAY])
    );
    if (card.kind !== CARD_KINDS.SPELL) return;
    playSound('play-card');
    if (card.sounds?.play) playSound(card.sounds.play);
  });
  const land = async (cardId: string, spaceId: string, isPlayed: boolean) => {
    if (landing.value?.id === cardId) {
      // it's in the state of the game now
      landing.value = null;
      return;
    }
    const card = find.value.card(cardId);
    ahead.gone.delete(cardId);
    ahead.places.delete(cardId);
    impacts.showLanding(spaceId, card?.manaCost ?? 1);
    playSound('play-card');
    playSound(card?.sounds.play ?? 'play-card-2');
    await wait(isPlayed ? WAIT.landing : WAIT.token);
  };
  useFxEvent(FX_EVENTS.MINION_SUMMONED, ({ card, position, isPlayed }) =>
    land(card.id, position.id, isPlayed)
  );
  useFxEvent(FX_EVENTS.ARTIFACT_EQUIPED, ({ card, position }) =>
    land((card as { id: string }).id, position.id, true)
  );
  useFxEvent(FX_EVENTS.PRE_SECRET_TRIGGERED, async ({ card }) => {
    loadVfx();
    ahead.triggered.value = card.id;
    playSound('effect-triggered');
    await wait(WAIT.secret);
  });
  useFxEvent(FX_EVENTS.SECRET_TRIGGERED, async ({ card }) => {
    const place = game.placeOfSecret(card.id);
    const side = place?.side ?? sideOfCard(card.id);
    if (card.sounds?.play) playSound(card.sounds.play);
    const showing = spotlight.show(
      {
        face: game.faceOf(card.id),
        side,
        label: 'Secret',
        from: place ? secretSpot(place, side) : undefined
      },
      targetsOf(card.id, [
        GAME_EVENTS.CARD_DISPOSED,
        GAME_EVENTS.CARD_BEFORE_DEAL_COMBAT_DAMAGE
      ])
    );
    await nextTick();
    // it leaves its place to become the card
    ahead.gone.add(card.id);
    ahead.triggered.value = null;
    await showing;
  });
  useFxEvent(FX_EVENTS.ABILITY_BEFORE_USE, async ({ card }) => {
    const place = game.placeOf(card);
    if (!place) return;
    impacts.showImpact(place);
    playSound('effect-triggered');
    await wait(WAIT.ability);
  });
  useFxEvent(FX_EVENTS.CARD_EFFECT_TRIGGERED, async ({ card }) => {
    // it's shown when it's revealed
    if (game.isSecret(card)) return;
    const place = game.placeOf(card);
    playSound('effect-triggered');
    if (!place) return;
    impacts.showImpact(place);
    await wait(WAIT.trigger);
  });

  // --- mana
  useFxEvent(FX_EVENTS.PLAYER_AFTER_SET_MANA, ({ player, amount }) => {
    ahead.mana.set(player, amount);
  });
  useFxEvent(FX_EVENTS.PLAYER_AFTER_MANA_CHANGE, ({ player, amount }) => {
    const { mana } = battle.value.players[game.sideOf(player)];
    ahead.mana.set(player, Math.max(0, mana + amount));
  });

  // --- turns
  useFxEvent(FX_EVENTS.TURN_PASS, ({ player }) => {
    ahead.passed.value = player;
    playSound('pass');
  });
  useFxEvent(FX_EVENTS.TURN_END, () => {
    turns.isBetweenTurns.value = true;
  });
  useFxEvent(FX_EVENTS.BATTLEFIELD_SCORED, async ({ battledield, winner }) => {
    const fieldId = game.fieldOfBattlefield(battledield);
    if (!fieldId) return;
    turns.scoring.value = { fieldId, side: game.sideOf(winner.player) };
    playSound('score');
    await wait(SCORING);
    turns.scoring.value = null;
  });
  useFxEvent(
    FX_EVENTS.PLAYER_AFTER_GAIN_VICTORY_POINT,
    async ({ player, total }) => {
      ahead.points.set(player, total);
      await wait(WAIT.score);
    }
  );
  const goesFirst = (side: BattleSide) => {
    if (client.value.isSpectator) {
      return `${battle.value.players[side].name} goes first`;
    }
    return side === 'mine' ? 'You go first' : 'Your opponent goes first';
  };
  useFxEvent(FX_EVENTS.TURN_START, async ({ turnCount }) => {
    for (const { id } of battle.value.fields) {
      ahead.influence.set(influenceId(id, 'mine'), 0);
      ahead.influence.set(influenceId(id, 'theirs'), 0);
    }
    const [change] = comingUp(GAME_EVENTS.TURN_INITATIVE_CHANGE, []);
    const first =
      change?.newInitiativePlayer ?? state.value.turn.initiativePlayer;
    const turn = turnCount + 1;
    turns.banner.value = {
      title: turn === battle.value.maxTurns ? 'Final turn' : `Turn ${turn}`,
      detail: goesFirst(game.sideOf(first))
    };
    playSound('turn-start');
    await wait(BANNER);
    turns.banner.value = null;
  });
  useFxEvent(FX_EVENTS.TURN_INITATIVE_CHANGE, ({ newInitiativePlayer }) => {
    ahead.initiative.value = newInitiativePlayer;
  });
  const unsubscribe = [
    client.value.onUpdateCompleted(() => {
      shown = new WeakSet();
      turns.banner.value = null;
      turns.scoring.value = null;
      turns.isBetweenTurns.value = false;
    })
  ];
  onUnmounted(() => unsubscribe.forEach(stop => stop()));

  watch(
    () => battle.value.hasInitiative && !turns.isBetweenTurns.value,
    isMyMove => {
      if (isMyMove) playSound('pointdrop');
    }
  );

  // --- a unit that gets stronger, whatever does it
  const minionsOf = (of: Battle) =>
    new Map(
      spacesOf(of).flatMap(({ space }): [string, BattleMinion][] =>
        space.occupant?.kind === 'MINION' ? [[space.id, space.occupant]] : []
      )
    );
  watch(battle, (now, before) => {
    if (!client.value.isPlayingFx || client.value.fx.isSkipping) return;
    const old = new Map(
      [...minionsOf(before).values()].map(minion => [minion.id, minion])
    );
    for (const [spaceId, minion] of minionsOf(now)) {
      const was = old.get(minion.id);
      if (!was || was === minion) continue;
      const isRaised =
        minion.atk > was.atk ||
        minion.commandment > was.commandment ||
        minion.maxHp > was.maxHp;
      if (isRaised) impacts.showBoost(spaceId);
    }
  });
};
