<script setup lang="ts">
import { onKeyStroke } from '@vueuse/core';
import { sprites } from '@/assets';
import { useSoundEffect } from '@/shared/composables/useSoundEffect';
import type { MinionBlueprint } from '@game/engine/src/card/card-blueprint';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import { GAME_OVER_REASONS } from '@game/engine/src/game/game.enums';
import PixelSprite from '../PixelSprite.vue';
import { ENDINGS, type EndingId } from '../prototypeBattle';
import { PLAYER } from '../prototypeData';
import { findPlayer, gamesOf } from '../prototypePlayers';
import type { Side } from '../prototypeSetup';
import { centerOf, usePrototype } from '../usePrototype';
import GoldGain from './GoldGain.vue';
import Motes from './Motes.vue';
import OutcomeTitle from './OutcomeTitle.vue';
import RatingGain from './RatingGain.vue';
import ScoreTrack from './ScoreTrack.vue';
import ShatteringGlass from './ShatteringGlass.vue';
import { judge } from './outcome';

// The other end of "match found": the same two meet again while the score of the game is told turn by turn.
// The last point is the blow that ends it.

const {
  battle,
  endGame,
  playAgain,
  cancelSearch,
  watchGame,
  goTo,
  openProfile,
  social,
  fx,
  shake,
  playSound,
  isMotionReduced,
  isCompact
} = usePrototype();

// they are cleared when the player leaves: this screen keeps its own
const matchup = battle.matchup.value!;
const game = battle.finished.value!;
const { kind, fighters, isWatched } = matchup;
const { outcome, title, reason, hero, isNeutral } = judge(matchup, game);
const { winner, points } = game;
const isSurrender = game.reason === GAME_OVER_REASONS.SURRENDER;
const loser: Side | null = winner === null ? null : winner === 0 ? 1 : 0;
const SIDES = [0, 1] as const;

const STEPS = ['race', 'cracked', 'broken', 'revealed', 'settled'] as const;
const step = ref<(typeof STEPS)[number]>('race');
const isPast = (name: (typeof STEPS)[number]) =>
  STEPS.indexOf(step.value) >= STEPS.indexOf(name);
const isSkipped = ref(false);
/**
 * The first time an effect is drawn, the graphics card has to get ready for it, which can take long enough to
 * freeze the blow. Everything is drawn once before it starts, under a black screen.
 */
const isPreparing = ref(true);
const isShown = (name: (typeof STEPS)[number]) =>
  isPreparing.value || isPast(name);
const isVerdictKnown = computed(() => isShown('broken'));
const nextFrame = () =>
  new Promise<number>(resolve => requestAnimationFrame(resolve));
const prepare = async () => {
  const SMOOTH_MS = 34;
  const LONGEST_MS = 1500;
  main.value?.focus({ preventScroll: true });
  const start = await nextFrame();
  let previous = start;
  let smoothFrames = 0;
  while (smoothFrames < 4 && previous - start < LONGEST_MS) {
    const now = await nextFrame();
    smoothFrames = now - previous < SMOOTH_MS ? smoothFrames + 1 : 0;
    previous = now;
  }
  isPreparing.value = false;
};

// --- the score, turn by turn
/** the point that comes with the blow */
const isDecidedByPoint =
  !isSurrender &&
  (winner === null || points[points.length - 1]?.side === winner);
const told = ref(0);
const isRaceOver = computed(() => told.value === points.length);
const caption = computed(() => {
  if (isVerdictKnown.value) return `After ${game.count} turns`;
  return `Turn ${points[Math.max(0, told.value - 1)]?.turn ?? 1}`;
});
const tellPoint = () => {
  if (isRaceOver.value) return;
  told.value++;
  playSound('pointdrop');
};

// --- the two champions
type Place = {
  /** in percents of the screen's width */
  x: number;
  ms: number;
  ease: string;
  loop: string;
  isFlipped: boolean;
  isLaunched: boolean;
};
const EASE_OUT = 'cubic-bezier(0.2, 0.7, 0.3, 1)';
const stand = (side: Side): Place => ({
  x: side ? 67 : 33,
  ms: 0,
  ease: EASE_OUT,
  loop: 'run',
  isFlipped: !!side,
  isLaunched: false
});
const places = reactive([stand(0), stand(1)] as [Place, Place]);
const figures = useTemplateRef<InstanceType<typeof PixelSprite>[]>('figures');
const chests = useTemplateRef<HTMLElement[]>('chests');
// the tallest ones would hide the title
const sizeOf = (side: Side) => {
  const [largest, tallest] = isCompact.value ? [6, 260] : [9, 416];
  const height = figures.value?.[side]?.height;
  return height ? Math.min(largest, Math.floor(tallest / height)) : largest;
};
const accentOf = (side: Side) => fighters[side].deck.accent;
const soundsOf = (side: Side) =>
  (CARDS_DICTIONARY[fighters[side].deck.coverId] as MinionBlueprint).sounds;
const say = (sound: string | undefined) => sound && playSound(sound);
const chestOf = (side: Side) => centerOf(chests.value![side]);

/** resolves when the blow lands */
const strike = (side: Side) =>
  new Promise<void>(resolve => {
    say(soundsOf(side)?.attack);
    void figures.value?.[side].play('attack', resolve, {
      hitWithin: SWING_MS
    });
  });

// --- the glass: the half of the one who loses
const PANES = [
  [
    { x: 0, y: 0 },
    { x: 57, y: 0 },
    { x: 43, y: 100 },
    { x: 0, y: 100 }
  ],
  [
    { x: 57, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 43, y: 100 }
  ]
];
const glass = computed(() =>
  isPreparing.value
    ? 'cracked'
    : isPast('broken')
      ? 'broken'
      : step.value === 'cracked'
        ? 'cracked'
        : 'whole'
);

// --- how it goes. Skipping leaves the promises of what was going on unanswered
let timers: ReturnType<typeof setTimeout>[] = [];
const wait = (ms: number) =>
  new Promise<void>(resolve => {
    timers.push(setTimeout(resolve, ms));
  });
const clearTimers = () => {
  timers.forEach(clearTimeout);
  timers = [];
};
const move = (side: Side, x: number, ms: number, ease = EASE_OUT) =>
  Object.assign(places[side], { x, ms, ease });

const victorySound = useSoundEffect('sfx_victory_match');
const defeatSound = useSoundEffect('sfx_spell_drainmorale');
const drawSound = useSoundEffect('sfx_division_crest_reveal');
const outcomeSound = {
  victory: victorySound,
  defeat: defeatSound,
  draw: drawSound
}[outcome];

const RUN_MS = 750;
const DASH_MS = 240;
const SWING_MS = 400;
/** how far from the other one they stop to strike */
const REACH = 11;
const HITSTOP_MS = 130;

const main = useTemplateRef('main');
const settle = async () => {
  step.value = 'settled';
  await nextTick();
  main.value?.focus({ preventScroll: true });
};
const kneel = (side: Side) => {
  say(soundsOf(side)?.death);
  void figures.value?.[side].play('death', undefined, { isHeld: true });
};
const flourish = () => {
  const { animations } =
    sprites[`cards/minions/${fighters[hero].deck.champion}`];
  void figures.value?.[hero].play(animations.cast ? 'cast' : 'attack');
};
/** everyone goes where they stay, as if the camera turned to the one who matters */
const recenter = (ms: number) => {
  if (outcome === 'draw') {
    move(0, 25, ms);
    move(1, 75, ms);
    return;
  }
  move(hero, 50, ms);
  const other: Side = hero === 0 ? 1 : 0;
  // the winner of a game the player lost just walks away
  if (outcome !== 'defeat') return;
  places[other].loop = 'run';
  places[other].isFlipped = other === 0;
  move(
    other,
    other ? 125 : -25,
    Math.max(ms, 1100),
    'cubic-bezier(0.4, 0, 1, 1)'
  );
};

const crack = async () => {
  step.value = 'cracked';
  if (isDecidedByPoint) tellPoint();
  say(winner === null ? undefined : soundsOf(loser!)?.dealDamage);
  playSound('sfx_ui_explosion');
  await wait(HITSTOP_MS);
};
const shatter = () => {
  step.value = 'broken';
  shake(loser === null ? 2 : 3.2);
  playSound('sfx_screenshake');
  const spot = loser === null ? { x: 50, y: 55 } : origin;
  fx.value.burst({
    x: (spot.x / 100) * window.innerWidth,
    y: (spot.y / 100) * window.innerHeight,
    colors: ['#ffffff', '#ffffff', accentOf(0), accentOf(1)],
    count: 190,
    power: 2.9,
    lift: 0.2
  });
};

const fight = async () => {
  if (loser === null) {
    for (const side of SIDES) move(side, side ? 55 : 45, DASH_MS);
    void strike(1);
    await strike(0);
    await crack();
    shatter();
    return;
  }
  const attacker = winner!;
  if (isSurrender) {
    // nobody has to strike: one gives up, and their side falls apart
    if (loser === hero) kneel(loser);
    else {
      say(soundsOf(attacker)?.attack);
      void figures.value?.[attacker].play('attack');
    }
    await wait(520);
  } else {
    const from = places[loser].x;
    places[attacker].loop = 'run';
    move(attacker, from + (loser ? -REACH : REACH), DASH_MS, 'ease-in');
    await wait(DASH_MS * 0.5);
    await strike(attacker);
  }
  await crack();
  shatter();
  places[attacker].loop = 'breathing';
  if (loser === hero) {
    if (!isSurrender) kneel(loser);
  } else if (isSurrender) {
    // running for it
    places[loser].loop = 'run';
    places[loser].isFlipped = loser === 0;
    move(loser, loser ? 125 : -25, 650, 'ease-in');
  } else {
    say(soundsOf(loser)?.death);
    void figures.value?.[loser].play('hit', undefined, { isHeld: true });
    places[loser].isLaunched = true;
  }
};

/** where the glass is hit */
const origin = loser ? { x: 65, y: 52 } : { x: 35, y: 52 };

const reveal = async () => {
  recenter(isSkipped.value ? 260 : 460);
  step.value = 'revealed';
  outcomeSound.value?.play();
  if (outcome === 'victory') {
    await wait(280);
    shake(1.6);
    flourish();
    fx.value.burst({
      x: window.innerWidth / 2,
      y: window.innerHeight * 0.28,
      colors: ['#ffffff', '#ffe08a', '#ffc94d', accentOf(hero)],
      count: 150,
      power: 2.2,
      lift: 0.35
    });
  } else if (outcome === 'draw') {
    await wait(390);
    shake(1.2);
    fx.value.burst({
      x: window.innerWidth / 2,
      y: window.innerHeight * 0.28,
      colors: ['#ffffff', accentOf(0), accentOf(1)],
      count: 90,
      power: 1.6,
      lift: 0.2
    });
  }
};

const run = async () => {
  void wait(RUN_MS).then(() => {
    places[0].loop = 'breathing';
    places[1].loop = 'breathing';
  });
  await wait(320);
  const count = points.length - Number(isDecidedByPoint);
  const pause = Math.min(105, 900 / count);
  for (let i = 0; i < count; i++) {
    tellPoint();
    await wait(pause);
  }
  await wait(Math.max(120, RUN_MS + 80 - 320 - count * pause));
  await fight();
  await wait(outcome === 'defeat' ? 420 : 200);
  await reveal();
  await wait(outcome === 'defeat' ? 750 : 380);
  void settle();
};

const skip = () => {
  if (isPreparing.value || isSkipped.value || step.value === 'settled') return;
  isSkipped.value = true;
  clearTimers();
  told.value = points.length;
  places[0].loop = 'breathing';
  places[1].loop = 'breathing';
  if (!isPast('broken') && loser !== null) {
    if (loser === hero) kneel(loser);
    else places[loser].isLaunched = true;
  }
  const isTitleShown = isPast('revealed');
  step.value = 'settled';
  if (isTitleShown) {
    recenter(200);
    return void settle();
  }
  // the title still lands, right away
  outcomeSound.value?.play();
  recenter(isMotionReduced.value ? 0 : 260);
  if (outcome === 'victory' && !isMotionReduced.value) flourish();
  if (!isMotionReduced.value) shake(1.6);
  void settle();
};

let isGone = false;
onMounted(async () => {
  if (isMotionReduced.value) {
    isPreparing.value = false;
    skip();
    return;
  }
  await prepare();
  if (!isGone) void run();
});
onBeforeUnmount(() => {
  isGone = true;
  clearTimers();
  outcomeSound.value?.stop();
});
onKeyStroke([' ', 'Enter'], event => {
  if (step.value === 'settled' || event.repeat) return;
  event.preventDefault();
  skip();
});
onKeyStroke('Escape', () => {
  if (step.value === 'settled') cancelSearch();
  else skip();
});

// --- what comes after
/** a beaten champion gets back up for another game */
let isUp = false;
const getUp = () => {
  if (outcome !== 'defeat' || isUp || !figures.value) return;
  isUp = true;
  void figures.value[hero].play('death', undefined, { isReversed: true });
};
const again = async () => {
  if (outcome === 'defeat' && !isUp && !isMotionReduced.value) {
    getUp();
    await wait(420);
  }
  playAgain();
};
const leave = () => cancelSearch();
const goHome = () => {
  cancelSearch();
  goTo('home');
};
const watchReplay = () => {
  const [left, right] = fighters;
  cancelSearch();
  watchGame(left.name, right.name, [left.deck.faction, right.deck.faction]);
};
const mainAction = {
  matchmaking: { label: 'Play again', run: again },
  solo: { label: 'Play again', run: again },
  sandbox: { label: 'Play again', run: again },
  watch: { label: 'Watch again', run: again },
  replay: { label: 'Watch again', run: again },
  lobby: { label: 'Back to lobbies', run: leave }
}[kind];
const otherActions = [
  ...(kind === 'matchmaking' || kind === 'lobby'
    ? [{ label: 'Watch the replay', run: watchReplay }]
    : []),
  ...(kind === 'solo' || kind === 'sandbox' || kind === 'watch'
    ? [{ label: 'Change decks', run: leave }]
    : []),
  kind === 'replay'
    ? { label: 'Close', run: leave }
    : { label: 'Back to home', run: goHome }
];

const opponent = isWatched ? undefined : findPlayer(fighters[1].name);
const relation = computed(() => opponent && social.relationWith(opponent.name));
const seeOpponent = () => {
  cancelSearch();
  openProfile(opponent!.name);
};

const LAST_GAMES = 10;
const me = findPlayer(PLAYER.name)!;
// a draw is not rated: it doesn't move
const rating =
  kind === 'matchmaking'
    ? (game.mmr ?? { before: me.mmr, after: me.mmr })
    : null;
const [lastGame, ...earlierGames] = gamesOf(me);
const ratedGames = [
  { ...lastGame, mmr: rating },
  ...earlierGames.filter(({ mmr }) => mmr)
]
  .slice(0, LAST_GAMES)
  .reverse();

let isStriking = false;
const showOff = async () => {
  if (isStriking || outcome !== 'victory') return;
  isStriking = true;
  await strike(hero);
  say(soundsOf(hero)?.dealDamage);
  shake(0.8);
  const { x, y } = chestOf(hero);
  fx.value.burst({
    x: x + (hero ? -1 : 1) * window.innerWidth * 0.06,
    y,
    colors: ['#ffffff', '#ffd36b', accentOf(hero)],
    count: 46
  });
  isStriking = false;
};

// --- the prototype has no board: the ending is picked here
const endings = ENDINGS.filter(
  ({ id }) => id !== 'capped' || kind === 'matchmaking'
).map(({ id, label }) => {
  if (!isNeutral) return { id, label };
  const [left, right] = fighters.map(({ name }) => name);
  const labels: Partial<Record<EndingId, string>> = {
    victory: `${left} wins`,
    defeat: `${right} wins`,
    'they-surrender': `${right} surrenders`,
    'i-surrender': `${left} surrenders`
  };
  return { id, label: labels[id] ?? label };
});
</script>

<template>
  <div
    class="game-over"
    :class="[
      `is-${outcome}`,
      `at-${step}`,
      {
        'is-known': isVerdictKnown,
        'is-preparing': isPreparing,
        'is-skipped': isSkipped,
        'is-hero-right': hero === 1
      }
    ]"
    role="dialog"
    aria-modal="true"
    :aria-label="`${title}. ${reason}`"
    :style="{
      '--left': accentOf(0),
      '--right': accentOf(1),
      '--hero': accentOf(hero)
    }"
    @click="skip"
  >
    <div class="backdrop">
      <template v-if="outcome === 'draw'">
        <i class="art is-left is-half" />
        <i class="art is-right is-half" />
      </template>
      <i v-else class="art is-whole" :class="winner ? 'is-right' : 'is-left'" />
    </div>
    <i class="mood" />
    <i v-if="outcome === 'victory' && isVerdictKnown" class="rays" />
    <ShatteringGlass
      v-if="loser !== null && !isMotionReduced"
      class="loser-half"
      :class="loser ? 'from-right' : 'from-left'"
      :pane="PANES[loser]"
      :origin="origin"
      :state="glass"
    >
      <i class="art" :class="loser ? 'is-right' : 'is-left'" />
    </ShatteringGlass>
    <i class="cut" />

    <OutcomeTitle
      v-if="isShown('revealed')"
      class="title"
      :text="title"
      :outcome="outcome"
    />

    <div class="ground" :class="{ 'is-up': isShown('revealed') }">
      <div class="ledge">
        <i class="top" />
        <div class="front" />
      </div>

      <div
        v-for="side in SIDES"
        :key="side"
        class="fighter"
        :class="side ? 'from-right' : 'from-left'"
        :style="{
          transform: `translateX(${places[side].x}vw)`,
          transitionDuration: `${places[side].ms}ms`,
          transitionTimingFunction: places[side].ease
        }"
      >
        <div class="body" :class="{ 'is-launched': places[side].isLaunched }">
          <PixelSprite
            :id="fighters[side].deck.champion"
            ref="figures"
            :size="sizeOf(side)"
            :is-flipped="places[side].isFlipped"
            :is-paused="step === 'cracked'"
            :loop="places[side].loop"
          />
          <span ref="chests" class="chest" />
        </div>
      </div>
    </div>
    <Motes
      v-if="outcome !== 'draw' && isVerdictKnown"
      :kind="outcome === 'victory' ? 'sparks' : 'ash'"
    />
    <button
      v-if="outcome === 'victory' && step === 'settled'"
      class="show-off"
      :aria-label="`${fighters[hero].name}’s champion: see it strike`"
      @click="showOff"
    />

    <ScoreTrack
      class="score"
      :players="
        fighters.map(({ name, deck }) => ({ name, accent: deck.accent }))
      "
      :points="isPreparing ? points : points.slice(0, told)"
      :caption="caption"
      :is-decisive="isDecidedByPoint"
      :winner="isVerdictKnown ? winner : undefined"
    >
      <template #opponent>
        <span v-if="opponent && step === 'settled'" class="opponent">
          <button class="btn px-cut" @click="seeOpponent">Profile</button>
          <button
            v-if="relation === 'none' || relation === 'requesting'"
            class="btn px-cut"
            @click="social.addFriend(opponent.name)"
          >
            {{ relation === 'none' ? 'Add friend' : 'Accept friend request' }}
          </button>
          <span v-else-if="relation === 'requested'" role="status">
            Friend request sent
          </span>
        </span>
      </template>
    </ScoreTrack>

    <div v-if="isShown('settled')" class="results">
      <RatingGain
        v-if="rating"
        class="panel is-start"
        :mmr="rating"
        :games="ratedGames"
      />
      <div class="center">
        <p class="reason">{{ reason }}</p>
        <button
          ref="main"
          class="again play-face px-cut"
          @pointerenter="getUp"
          @click="mainAction.run"
        >
          {{ mainAction.label }}
        </button>
        <div class="others">
          <button
            v-for="action in otherActions"
            :key="action.label"
            class="link"
            @click="action.run"
          >
            {{ action.label }}
          </button>
        </div>
      </div>
      <GoldGain
        v-if="game.gold"
        class="panel is-end"
        :gain="game.gold"
        :source="() => chestOf(hero)"
      />
    </div>

    <details v-if="step === 'settled'" class="endings">
      <summary>Prototype: see another ending</summary>
      <ul>
        <li v-for="{ id, label } in endings" :key="id">
          <button
            class="btn px-cut"
            :class="{ 'is-main': battle.endingId.value === id }"
            @click="endGame(id)"
          >
            {{ label }}
          </button>
        </li>
      </ul>
    </details>

    <i v-if="isPreparing || step === 'cracked'" class="negative" />
    <i v-if="isVerdictKnown && !isSkipped" class="flash" />
    <i v-if="isPreparing" class="cover" />
  </div>
</template>

<style scoped lang="postcss">
.game-over {
  /* what the champions stand on */
  --floor: 20rem;
  --metal: #a9794b;
  position: absolute;
  inset: 0;
  z-index: 60;
  overflow: hidden;
  background: var(--ink);
  user-select: none;
  &.is-known.is-victory {
    --metal: #ffc94d;
  }
  &.is-known.is-defeat {
    --metal: #7d839c;
  }
  &.is-known.is-draw {
    --metal: #c4925c;
  }
}
.backdrop,
.art,
.mood,
.cut,
.cover,
.negative,
.flash {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

/* a black screen, but one that what is behind it is still drawn for */
.cover {
  background: var(--ink);
  opacity: 0.99;
}
.is-preparing :deep(*) {
  /* held in the middle of their movement: what moves is not drawn like what stands still */
  animation-play-state: paused !important;
  animation-delay: -0.1s !important;
}

/* --- the two halves, the same as when they met */
.art {
  /* wide enough to hide the black edges of the images */
  background-size: max(112vw, 112dvh * 16 / 9) auto;
  background-position: center;
  background-blend-mode: hard-light, normal;
  &.is-left {
    background-image:
      linear-gradient(
        90deg,
        color-mix(in srgb, var(--left) 60%, var(--ink)),
        rgb(from var(--ink) r g b / 0.7)
      ),
      url('@/assets/backgrounds/ranked.jpg');
  }
  &.is-right {
    background-image:
      linear-gradient(
        -90deg,
        color-mix(in srgb, var(--right) 60%, var(--ink)),
        rgb(from var(--ink) r g b / 0.7)
      ),
      url('@/assets/backgrounds/lobbies.jpg');
  }
  &.is-half.is-left {
    clip-path: polygon(0 0, 57% 0, 43% 100%, 0 100%);
    animation: from-left 0.4s cubic-bezier(0.2, 1, 0.3, 1);
  }
  &.is-half.is-right {
    clip-path: polygon(57% 0, 100% 0, 100% 100%, 43% 100%);
    animation: from-right 0.4s cubic-bezier(0.2, 1, 0.3, 1);
  }
  &.is-whole.is-left {
    animation: from-left 0.4s cubic-bezier(0.2, 1, 0.3, 1);
  }
  &.is-whole.is-right {
    animation: from-right 0.4s cubic-bezier(0.2, 1, 0.3, 1);
  }
}
.loser-half {
  &.from-left {
    animation: from-left 0.4s cubic-bezier(0.2, 1, 0.3, 1);
  }
  &.from-right {
    animation: from-right 0.4s cubic-bezier(0.2, 1, 0.3, 1);
  }
}
@keyframes from-left {
  from {
    transform: translateX(-60%);
  }
}
@keyframes from-right {
  from {
    transform: translateX(60%);
  }
}
.cut {
  background: var(--ink);
  clip-path: polygon(56.85% 0, 57.25% 0, 43.25% 100%, 42.85% 100%);
  animation: appear 0.1s 0.25s backwards;
  .is-known & {
    opacity: 0;
  }
  .is-known.is-draw & {
    opacity: 1;
    background: white;
    transition: background 1s;
  }
}
@keyframes appear {
  from {
    opacity: 0;
  }
}

/* --- the light of the place, once it is over */
.backdrop {
  .is-known & {
    transition: filter 0.6s;
  }
  .is-known.is-defeat & {
    filter: grayscale(0.85) brightness(0.55);
  }
  .is-known.is-victory & {
    filter: sepia(0.6) saturate(1.35) brightness(0.66);
  }
  .is-known.is-draw & {
    filter: brightness(0.6);
  }
}
.mood {
  opacity: 0;
  .is-known & {
    opacity: 1;
    transition: opacity 0.5s;
  }
  .is-victory & {
    background: radial-gradient(
      60vw 78vh at 50% 46%,
      color-mix(in srgb, #ffb95c 80%, transparent),
      color-mix(in srgb, var(--hero) 48%, transparent) 38%,
      transparent
    );
  }
  .is-defeat & {
    background: linear-gradient(
      rgb(from var(--ink) r g b / 0.85),
      transparent 45%,
      rgb(from var(--ink) r g b / 0.6)
    );
  }
}
.rays {
  position: absolute;
  left: 50%;
  top: 46%;
  width: 150vmax;
  height: 150vmax;
  margin: -75vmax;
  pointer-events: none;
  background: repeating-conic-gradient(
    #fff3c4 0deg 6deg,
    transparent 6deg 15deg,
    #ffd98a 15deg 18deg,
    transparent 18deg 30deg
  );
  mask: radial-gradient(closest-side, #0000 9%, #0009 24%, #0000 78%);
  opacity: 0.34;
  animation:
    turn 90s linear infinite,
    spread 0.7s cubic-bezier(0.1, 0.8, 0.3, 1);
}
@keyframes turn {
  to {
    rotate: 360deg;
  }
}
@keyframes spread {
  from {
    scale: 0.1;
    opacity: 1;
  }
}

/* --- it rises once there is something to show on it, and lifts the champion */
.ground {
  position: absolute;
  inset: 0;
  transform: translateY(7.5rem);
  &.is-up {
    transform: none;
    transition: transform 0.55s cubic-bezier(0.3, 1.35, 0.5, 1);
  }
}

/* --- the wall they fight on: its top, a lip of metal, its front */
.ledge {
  position: absolute;
  /* some more of it, for when it bounces */
  inset: auto 0 -4rem;
  height: calc(var(--floor) + 4rem);
  display: flex;
  flex-direction: column;
  animation: rise 0.5s 0.08s cubic-bezier(0.2, 1.1, 0.4, 1) backwards;
}
@keyframes rise {
  from {
    transform: translateY(110%);
  }
}
.top {
  flex: none;
  height: 2.2rem;
  border-top: 0.25rem solid var(--ink);
  background:
    radial-gradient(
      34rem 100% at 50% 60%,
      color-mix(in srgb, var(--metal) 60%, transparent),
      transparent
    ),
    linear-gradient(
      color-mix(in srgb, var(--metal) 24%, var(--ink)),
      color-mix(in srgb, var(--metal) 46%, var(--ink))
    );
}
.front {
  position: relative;
  flex: 1;
  background: linear-gradient(
    color-mix(in srgb, var(--metal) 26%, var(--surface)),
    var(--surface) 55%
  );
  &::before {
    content: '';
    position: absolute;
    inset: 0 0 auto;
    height: 0.75rem;
    background: linear-gradient(
      color-mix(in srgb, var(--metal) 45%, white) 0.25rem,
      var(--metal) 0.25rem 0.5rem,
      color-mix(in srgb, var(--metal) 50%, var(--ink)) 0.5rem
    );
  }
}

/* --- the champions */
.fighter {
  position: absolute;
  left: 0;
  bottom: calc(var(--floor) - 1.2rem);
  transition: transform;
  &.from-left {
    animation: run-left 0.75s cubic-bezier(0.25, 0.6, 0.5, 1);
  }
  &.from-right {
    animation: run-right 0.75s cubic-bezier(0.25, 0.6, 0.5, 1);
  }
  .is-skipped & {
    animation: none;
  }
}
@keyframes run-left {
  from {
    transform: translateX(-20vw);
  }
}
@keyframes run-right {
  from {
    transform: translateX(120vw);
  }
}
.chest {
  position: absolute;
  bottom: 12rem;
}
/* thrown out of the screen with their half of it */
.body.is-launched {
  --away: 1;
  animation: launch 0.75s cubic-bezier(0.15, 0.6, 0.5, 1) forwards;
  .from-left & {
    --away: -1;
  }
  .is-skipped & {
    visibility: hidden;
  }
}
@keyframes launch {
  45% {
    opacity: 1;
  }
  to {
    transform: translate(calc(var(--away) * 52vw), -34vh)
      rotate(calc(var(--away) * 160deg)) scale(0.75);
    opacity: 0;
  }
}
.show-off {
  position: absolute;
  left: 50%;
  bottom: var(--floor);
  width: 24rem;
  height: 24rem;
  translate: -50%;
}

.title {
  position: absolute;
  inset: 10.2rem 0 auto;
  pointer-events: none;
}
.score {
  position: absolute;
  inset: 0 0 auto;
}
.opponent {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 1rem;
  font-weight: 700;
  animation: proto-in 0.5s var(--spring) backwards;
  --from: 3rem 0;
}

/* --- what the game gave, on the front of the wall */
.results {
  position: absolute;
  inset: auto 0 0;
  height: calc(var(--floor) - 2.95rem);
  display: grid;
  grid-template-columns: 1fr 34rem 1fr;
  gap: 4rem;
  padding: 1.4rem 4rem 1.5rem;
}
.center {
  grid-area: 1 / 2;
  display: grid;
  align-content: space-between;
  justify-items: center;
  text-align: center;
  animation: proto-in 0.5s var(--spring) backwards;
  --from: 0 3rem;
}
.reason {
  margin: 0;
  font-size: 1.35rem;
  font-weight: 700;
  text-wrap: balance;
}
.again {
  padding: 1.1rem 3.6rem 1.35rem;
  font: 800 2.9rem/1 var(--display);
  transition: scale 0.45s var(--spring);
  &:hover {
    scale: 1.07;
  }
  &:active {
    scale: 0.95;
  }
  &:focus-visible {
    outline-offset: -0.5rem;
    outline-color: white;
  }
}
.others {
  display: flex;
  gap: 2.4rem;
  font-size: 1.2rem;
  font-weight: 700;
  .link {
    padding: 0.2rem 0;
  }
}
.panel {
  grid-row: 1;
  min-width: 0;
  animation: proto-in 0.55s 0.12s var(--spring) backwards;
  &.is-start {
    grid-column: 1;
    --from: -8rem 0;
  }
  &.is-end {
    grid-column: 3;
    --from: 8rem 0;
  }
}

.endings {
  position: absolute;
  left: 2rem;
  top: 11.5rem;
  font-size: 1rem;
  summary {
    width: max-content;
    padding: 0.5rem 0.9rem;
    font-weight: 700;
    color: var(--soft);
    background: rgb(from var(--ink) r g b / 0.7);
    cursor: pointer;
  }
  ul {
    display: grid;
    justify-items: start;
    gap: 0.4rem;
    margin: 0.5rem 0 0;
    padding: 0;
    list-style: none;
  }
}

/* --- the blow */
.negative {
  background: white;
  mix-blend-mode: difference;
}
.flash {
  background: white;
  opacity: 0;
  animation: flash 0.32s cubic-bezier(0, 0.6, 0.3, 1);
}
@keyframes flash {
  from {
    opacity: 0.95;
  }
}

.is-compact .game-over {
  --floor: 18rem;
  .title {
    --title: 12.5rem;
    top: 8rem;
  }
  .results {
    grid-template-columns: 1fr 31rem 1fr;
    gap: 2.4rem;
    padding: 1rem 2.4rem 1rem;
  }
  .reason,
  .others {
    font-size: 1.35rem;
  }
  .others {
    gap: 1.8rem;
  }
  .again {
    padding: 0.9rem 3.2rem 1.1rem;
    font-size: 2.7rem;
  }
  .show-off {
    height: 17rem;
  }
  .endings,
  .opponent {
    font-size: 1.25rem;
  }
  .endings {
    top: 9rem;
    ul {
      grid-template-columns: auto auto;
    }
  }
}
</style>
