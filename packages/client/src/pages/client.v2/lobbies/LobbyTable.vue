<script setup lang="ts">
import gsap from 'gsap';
import { MAX_PLAYERS_PER_LOBBY, type LobbyDetails } from '@game/api';
import { useMe } from '@/auth/composables/useMe';
import CardBack from '@/card/components/CardBack.vue';
import { avatarOf } from '@/client-v2/avatars';
import PixelSprite from '@/client-v2/components/PixelSprite.vue';
import { usePlay } from '@/client-v2/composables/usePlay';
import { centerOf, useStage } from '@/client-v2/composables/useStage';
import { isFull, isWaiting, useLobbies, type LobbyPlayer } from './useLobbies';

/** The two seats of a lobby, who is in them and what they wait for. */
const { lobby } = defineProps<{ lobby: LobbyDetails }>();

const { scale, isCompact, isMotionReduced, fx, shake, playSound } = useStage();
const { data: me } = useMe();
const { deck, queue } = usePlay();
const {
  isJoined,
  isOwner,
  owner,
  isWatching,
  isReady,
  canEnter,
  join,
  isJoining,
  leave,
  setWatching,
  setOptions,
  isAskingPassword,
  password,
  isPasswordWrong
} = useLobbies();

const isMe = (player?: LobbyPlayer) => player?.userId === me.value?.id;
const canSit = computed(
  () =>
    isWaiting(lobby) && !isFull(lobby) && (canEnter.value || isWatching.value)
);
const sit = () => {
  if (isWatching.value) void setWatching(false);
  else void join();
};
const vacantTitle = computed(() =>
  isWatching.value ? 'Play instead' : 'Take this seat'
);

const status = computed(() => {
  if (!isWaiting(lobby)) {
    return isJoined.value
      ? 'The game is starting'
      : 'This game has already started';
  }
  if (!isJoined.value) {
    if (queue.value) return 'Leave the queue to enter a lobby';
    return isFull(lobby) ? 'Both seats are taken: join as a spectator' : '';
  }
  if (!isWatching.value && !deck.value) return 'You need a deck to play';
  if (!isWatching.value && deck.value?.problem) {
    return `${deck.value.name} is unfinished: choose another deck`;
  }
  if (!isFull(lobby)) return 'Waiting for a second player';
  const undecided = lobby.players.find(({ deckId }) => !deckId);
  if (undecided) {
    return isMe(undecided)
      ? 'Bringing your deck'
      : `${undecided.username} is choosing a deck`;
  }
  return isOwner.value
    ? 'Everyone is ready'
    : `Waiting for ${owner.value?.username ?? 'the owner'} to start the game`;
});

// --- everyone lands in their seat
const seats = useTemplateRef('seats');
const land = async (userId: string) => {
  await nextTick();
  const figure = seats.value?.querySelector(`[data-player="${userId}"]`);
  if (!figure || isMotionReduced.value) return;
  const ground = centerOf(figure.closest('.seat')!);
  gsap
    .timeline()
    .fromTo(
      figure,
      { y: -620 * scale.value, scaleX: 0.8, scaleY: 1.25 },
      { y: 0, duration: 0.34, ease: 'power2.in' }
    )
    .call(() => {
      fx.value.burst({
        ...ground,
        colors: ['#ffffff', '#45e6f5', '#1ba7d0'],
        count: 60,
        power: 1.3,
        lift: 0.7
      });
      shake(0.9);
      playSound('sfx_unit_deploy');
    })
    .fromTo(
      figure,
      { scaleX: 1.25, scaleY: 0.7 },
      { scaleX: 1, scaleY: 1, duration: 0.7, ease: 'elastic.out(1.1, 0.4)' }
    )
    .set(figure, { clearProps: 'transform' });
};
watch(
  () => lobby.players.map(({ userId }) => userId),
  (ids, before) =>
    ids.filter(id => !before.includes(id)).forEach(id => land(id))
);
// a new lobby is shown with its owner in it
onMounted(() => {
  if (isJoined.value && lobby.players.some(isMe)) land(me.value!.id);
});

// --- a protected lobby
const passwordInput = useTemplateRef('passwordInput');
const passwordForm = useTemplateRef('passwordForm');
watch(isAskingPassword, async isAsking => {
  if (!isAsking) return;
  await nextTick();
  passwordInput.value?.focus();
});
const tryPassword = async () => {
  if (await join()) return;
  playSound('sfx_ui_error');
  if (isMotionReduced.value) return;
  gsap.fromTo(
    passwordForm.value,
    { x: 14 * scale.value },
    { x: 0, duration: 0.5, ease: 'elastic.out(1.4, 0.16)' }
  );
};
</script>

<template>
  <section class="table" :aria-label="lobby.name">
    <header>
      <h2>{{ lobby.name }}</h2>
      <div v-if="isOwner" class="options">
        <label>
          <input
            type="checkbox"
            :checked="!lobby.options.disableTurnTimers"
            @change="
              setOptions({
                disableTurnTimers: !lobby.options.disableTurnTimers
              })
            "
          />
          Turn timers
        </label>
        <label
          title="Both players see each other’s hand and get the sandbox tools"
        >
          <input
            type="checkbox"
            :checked="lobby.options.teachingMode"
            @change="setOptions({ teachingMode: !lobby.options.teachingMode })"
          />
          Sandbox mode
        </label>
      </div>
      <ul v-else class="options">
        <li v-if="lobby.isPrivate">
          <span class="i-mdi-account-multiple" />
          Only you two
        </li>
        <li v-if="lobby.needsPassword">
          <span class="i-mdi-lock" />
          Password
        </li>
        <li v-if="lobby.options.disableTurnTimers">
          <span class="i-mdi-timer-off" />
          No turn timers
        </li>
        <li v-if="lobby.options.teachingMode">
          <span class="i-mdi-shovel" />
          Sandbox mode
        </li>
      </ul>
    </header>

    <div
      ref="seats"
      class="seats"
      :style="{ '--pixel-scale': (isCompact ? 1.1 : 1.5) * scale }"
    >
      <strong class="versus">VS</strong>
      <div
        v-for="(player, index) in Array.from(
          { length: MAX_PLAYERS_PER_LOBBY },
          (_, seat): LobbyPlayer | undefined => lobby.players[seat]
        )"
        :key="index"
        class="seat"
        :class="index === 0 ? 'left' : 'right'"
      >
        <i class="ring" />
        <template v-if="player">
          <span
            v-if="isMe(player) && deck"
            :data-player="player.userId"
            class="figure"
          >
            <PixelSprite
              :id="deck.champion"
              :key="deck.champion"
              :size="isCompact ? 3.6 : 5"
              :is-flipped="index === 1"
            />
          </span>
          <span v-else :data-player="player.userId" class="figure guest">
            <!-- what the others play stays face down -->
            <Transition name="deck">
              <CardBack v-if="player.deckId" />
            </Transition>
            <img
              :src="avatarOf(player.username)"
              alt=""
              :class="{ 'is-alone': !player.deckId }"
            />
          </span>
          <span class="nameplate">
            <strong>
              <RouterLink
                v-if="player.slug"
                title="See the profile"
                :to="{
                  name: 'ClientV2Profile',
                  params: { slug: player.slug }
                }"
              >
                {{ player.username }}
              </RouterLink>
              <template v-else>{{ player.username }}</template>
            </strong>
            <small v-if="isMe(player)">{{ deck?.name ?? 'No deck' }}</small>
            <small v-else>
              {{ player.deckId ? 'Ready' : 'Choosing a deck' }}
            </small>
          </span>
        </template>
        <button
          v-else-if="canSit"
          class="vacant"
          :disabled="isJoining"
          @click="sit"
        >
          <span v-if="deck" class="figure">
            <PixelSprite
              :id="deck.champion"
              :key="deck.champion"
              :size="isCompact ? 3.6 : 5"
              :is-flipped="index === 1"
            />
          </span>
          <span class="nameplate">
            <strong>{{ vacantTitle }}</strong>
            <small v-if="deck">with {{ deck.name }}</small>
          </span>
        </button>
        <span v-else class="nameplate"><small>Open seat</small></span>
      </div>
    </div>

    <form
      v-if="isAskingPassword"
      ref="passwordForm"
      class="password-form"
      @submit.prevent="tryPassword"
    >
      <i class="px-frame px-cut" />
      <label>
        Password
        <input
          ref="passwordInput"
          v-model="password"
          class="field"
          type="password"
          autocomplete="off"
          :aria-invalid="isPasswordWrong"
          @input="isPasswordWrong = false"
        />
      </label>
      <button class="btn is-main px-cut" :disabled="!password || isJoining">
        Join
      </button>
      <p v-if="isPasswordWrong" role="alert">Wrong password</p>
    </form>

    <footer v-else>
      <p v-if="status" role="status" :class="{ 'is-ready': isReady }">
        {{ status }}
      </p>
      <p v-if="lobby.spectators.length" class="spectators">
        <span class="i-mdi-eye-outline" />
        <span v-for="{ id, username } in lobby.spectators" :key="id">
          <img :src="avatarOf(username)" alt="" />
          {{ username }}
        </span>
      </p>
      <div v-if="isJoined && isWaiting(lobby)" class="more">
        <button
          v-if="!isWatching && !lobby.isPrivate"
          class="link"
          @click="setWatching(true)"
        >
          Watch instead
        </button>
        <button v-if="isOwner" class="link" @click="leave">
          Close the lobby
        </button>
      </div>
      <!-- during the game, Play leads to it -->
      <div v-else-if="isWatching && !isOwner" class="more">
        <button class="link" @click="leave">Leave the lobby</button>
      </div>
    </footer>
  </section>
</template>

<style scoped lang="postcss">
/* around the glowing pool: the same point as the .lobby layer in ClientScene.vue */
.table {
  position: absolute;
  left: 53%;
  top: 62%;
  width: 0;
  height: 0;
  > :is(header, footer, form) {
    position: absolute;
    left: 0;
    width: 44rem;
    translate: -50%;
  }
  > header {
    bottom: 22rem;
    display: grid;
    justify-items: center;
    gap: 1rem;
    text-align: center;
    h2 {
      font-size: 3.2rem;
      text-shadow: 0 0.2rem 1rem var(--ink);
    }
  }
}
.options {
  display: flex;
  gap: 0.6rem;
  padding: 0;
  list-style: none;
  li,
  label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.45rem 0.9rem;
    font-size: 1.1rem;
    background: rgb(from var(--ink) r g b / 0.7);
  }
  label {
    cursor: pointer;
    &:hover {
      background: var(--raised);
    }
  }
  input {
    width: 1.2rem;
    height: 1.2rem;
    accent-color: var(--cyan);
  }
}

.versus {
  position: absolute;
  top: -6rem;
  width: max-content;
  translate: -50% -50%;
  font: 900 4rem/1 var(--display);
  color: var(--gold);
  text-shadow:
    0 0.25rem 0 var(--ink),
    0 0 1.6rem var(--ink);
}
.seat {
  position: absolute;
  width: 0;
  height: 0;
  &.left {
    left: -13rem;
  }
  &.right {
    left: 13rem;
  }
}
.ring {
  position: absolute;
  width: 17rem;
  height: 5rem;
  translate: -50% -50%;
  border-radius: 50%;
  border: 0.2rem solid #45e6f5b3;
  background: radial-gradient(closest-side, #45e6f566, #45e6f514);
  box-shadow: 0 0 2rem #45e6f573;
  animation: ring 2.6s ease-in-out infinite alternate;
}
@keyframes ring {
  from {
    opacity: 0.6;
    scale: 0.95;
  }
}
.figure {
  position: absolute;
  transform-origin: 50% 100%;
}
.guest {
  bottom: 0;
  width: 16rem;
  height: 19rem;
  margin-left: -8rem;
  > * {
    position: absolute;
    left: 50%;
    translate: -50%;
  }
  .card-back {
    bottom: 0.5rem;
    filter: drop-shadow(0 0 1.2rem #45e6f573);
    animation: float 3.6s ease-in-out infinite;
  }
  img {
    bottom: 1.2rem;
    width: 7rem;
    height: 7rem;
    transition: scale 0.5s var(--spring);
    transform-origin: 50% 100%;
    &.is-alone {
      scale: 1.5;
    }
  }
}
@keyframes float {
  50% {
    transform: translateY(-0.6rem);
  }
}
.deck-enter-active {
  transition:
    scale 0.6s var(--spring),
    rotate 0.6s var(--spring),
    opacity 0.15s;
}
.deck-enter-from {
  scale: 0.3;
  rotate: -40deg;
  opacity: 0;
}
.nameplate {
  position: absolute;
  top: 3.2rem;
  left: 0;
  width: 18rem;
  translate: -50%;
  text-align: center;
  text-shadow: 0 0.12rem 0.5rem var(--ink);
  strong {
    display: block;
    font: 700 1.9rem/1.1 var(--display);
  }
  small {
    font-size: 1.15rem;
    color: var(--soft);
  }
}
/* the player's champion, waiting to be sent in */
.vacant {
  position: absolute;
  left: -9rem;
  top: -17rem;
  width: 18rem;
  height: 23.5rem;
  .figure {
    left: 9rem;
    top: 17rem;
    filter: brightness(0.12) drop-shadow(0 0 0.15rem var(--cyan))
      drop-shadow(0 0 0.8rem var(--cyan));
    transition: scale 0.5s var(--spring);
  }
  .nameplate {
    left: 9rem;
    top: 20.2rem;
    strong {
      color: var(--cyan);
    }
  }
  &:is(:hover, :focus-visible) .figure {
    filter: drop-shadow(0 0 0.8rem var(--cyan));
    scale: 1.06;
  }
}

.table > footer {
  top: 9rem;
  display: grid;
  justify-items: center;
  gap: 0.7rem;
  text-align: center;
  font-size: 1.25rem;
  text-shadow: 0 0.12rem 0.5rem var(--ink);
  [role='status'] {
    padding: 0.5rem 1.1rem;
    font-size: 1.35rem;
    background: rgb(from var(--ink) r g b / 0.78);
  }
  .is-ready {
    color: var(--cyan);
    font-weight: 700;
  }
}
.spectators {
  display: flex;
  align-items: center;
  gap: 1rem;
  font-size: 1.1rem;
  span {
    display: flex;
    align-items: center;
    gap: 0.45rem;
  }
  img {
    width: 2.2rem;
    height: 2.2rem;
  }
}
.more {
  display: flex;
  gap: 1rem;
  font-size: 1.15rem;
  .link {
    padding: 0.4rem 0.6rem;
  }
}

.table > .password-form {
  top: 8.4rem;
  isolation: isolate;
  width: 27rem;
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: end;
  gap: 0.8rem;
  padding: 1.3rem 1.5rem;
  font-size: 1.25rem;
  label {
    display: grid;
    gap: 0.4rem;
    font-size: 1.1rem;
    font-weight: 700;
    color: var(--gold);
  }
  .field {
    font-size: 1.25rem;
    font-weight: 400;
  }
  p {
    grid-column: 1 / -1;
    font-size: 1.1rem;
    font-weight: 700;
    color: #ff9aa3;
  }
}

.is-compact {
  .table > header {
    bottom: 15.5rem;
    gap: 0.6rem;
    h2 {
      font-size: 2.4rem;
    }
  }
  .seat {
    &.left {
      left: -9.5rem;
    }
    &.right {
      left: 9.5rem;
    }
  }
  .ring {
    width: 13rem;
    height: 3.6rem;
  }
  .guest img {
    width: 5.4rem;
    height: 5.4rem;
  }
  .nameplate {
    top: 2.2rem;
    width: 15rem;
    strong {
      font-size: 1.6rem;
    }
  }
  .vacant {
    height: 22rem;
    .nameplate {
      top: 19.2rem;
    }
  }
  .table > footer {
    top: 7rem;
    width: 26rem;
    gap: 0.2rem;
  }
  .table > .password-form {
    top: 6.4rem;
    width: 24rem;
    padding: 0.9rem 1.1rem;
  }
}
</style>
