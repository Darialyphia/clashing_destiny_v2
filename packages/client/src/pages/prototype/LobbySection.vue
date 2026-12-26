<script setup lang="ts">
import gsap from 'gsap';
import { assets } from '@/assets';
import CardBack from '@/card/components/CardBack.vue';
import PixelSprite from './PixelSprite.vue';
import { PLAYER, type Lobby } from './prototypeData';
import { isFull } from './prototypeLobbies';
import { centerOf, usePrototype } from './usePrototype';

const {
  scale,
  isCompact,
  isMotionReduced,
  deck,
  fx,
  shake,
  playSound,
  openProfile,
  social: { isFriend }
} = usePrototype();
const {
  lobbies,
  selected,
  select,
  joined,
  isOwner,
  isWatching,
  isReady,
  hasDeck,
  isCreating,
  startCreating,
  draft,
  create,
  join,
  leave,
  isAskingPassword,
  password,
  isPasswordWrong,
  visit
} = usePrototype().lobbies;
visit();

const groups = computed(() => {
  const others = lobbies.value.filter(lobby => lobby !== joined.value);
  const waiting = others.filter(({ status }) => status === 'waiting');
  return [
    {
      title: isOwner.value ? 'Your lobby' : 'You’re in this lobby',
      lobbies: joined.value ? [joined.value] : []
    },
    {
      title: 'Looking for a player',
      lobbies: waiting.filter(lobby => !isFull(lobby))
    },
    { title: 'Full, open to spectators', lobbies: waiting.filter(isFull) },
    {
      title: 'In game',
      lobbies: others.filter(({ status }) => status === 'ongoing')
    }
  ].filter(group => group.lobbies.length);
});

const avatarOf = (player: { avatar: string }) =>
  assets[`avatars/${player.avatar}`].path;
const isMe = (player?: { name: string }) => player?.name === PLAYER.name;
const canSit = computed(
  () =>
    !joined.value &&
    selected.value?.status === 'waiting' &&
    !isFull(selected.value)
);

const status = computed(() => {
  const lobby = selected.value;
  if (!lobby) return '';
  if (lobby.status === 'ongoing') return 'This game has already started';
  if (!joined.value) {
    return isFull(lobby) ? 'Both seats are taken: join as a spectator' : '';
  }
  if (!isWatching.value && deck.value.missing) {
    return `${deck.value.name} is unfinished: choose another deck`;
  }
  if (!isFull(lobby)) return 'Waiting for a second player';
  const undecided = lobby.players.find(player => !hasDeck(player));
  if (undecided) return `${undecided.name} is choosing a deck`;
  return isOwner.value
    ? 'Everyone is ready'
    : `Waiting for ${lobby.owner} to start the game`;
});

// --- everyone lands in their seat
const seats = useTemplateRef('seats');
const land = async (name: string) => {
  await nextTick();
  const figure = seats.value?.querySelector(`[data-player="${name}"]`);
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
  () => joined.value?.players.map(({ name }) => name).join(),
  (names, before) => {
    if (!names || !joined.value) return;
    const known = before?.split(',') ?? [];
    // on entering, only the player is new
    const arrived = joined.value.players.filter(player =>
      before === undefined ? isMe(player) : !known.includes(player.name)
    );
    arrived.forEach(({ name }) => land(name));
  }
);

// --- forms
const passwordInput = useTemplateRef('passwordInput');
watch(isAskingPassword, async isAsking => {
  if (!isAsking) return;
  await nextTick();
  passwordInput.value?.focus();
});
const passwordForm = useTemplateRef('passwordForm');
const nameInput = useTemplateRef('nameInput');
const openForm = async () => {
  startCreating();
  await nextTick();
  nameInput.value?.select();
};
const tryPassword = () => {
  if (join()) return;
  playSound('sfx_ui_error');
  if (isMotionReduced.value) return;
  gsap.fromTo(
    passwordForm.value,
    { x: 14 * scale.value },
    { x: 0, duration: 0.5, ease: 'elastic.out(1.4, 0.16)' }
  );
};
const labelOf = (lobby: Lobby) =>
  [
    lobby.name,
    `by ${lobby.owner}`,
    `${lobby.players.length} of 2 players`,
    lobby.password && 'needs a password'
  ]
    .filter(Boolean)
    .join(', ');
</script>

<template>
  <main class="lobby-section">
    <section class="list" aria-labelledby="lobbies-title">
      <header data-in="left">
        <h1 id="lobbies-title">Lobbies</h1>
        <button
          class="create px-cut"
          :disabled="!!joined"
          :aria-pressed="isCreating"
          @click="openForm"
        >
          <span class="i-mdi-plus" />
          Create a lobby
        </button>
      </header>

      <div class="groups scroll">
        <section
          v-for="(group, index) in groups"
          :key="group.title"
          data-in="left"
          :style="{ '--i': index * 2 + 1 }"
        >
          <h2>{{ group.title }}</h2>
          <TransitionGroup name="row" tag="ul">
            <li v-for="lobby in group.lobbies" :key="lobby.id">
              <button
                class="row"
                :aria-label="labelOf(lobby)"
                :aria-pressed="selected?.id === lobby.id"
                :disabled="!!joined && joined.id !== lobby.id"
                @click="select(lobby.id)"
              >
                <i class="px-frame px-cut" />
                <span class="faces">
                  <img
                    v-for="player in lobby.players"
                    :key="player.name"
                    :src="avatarOf(player)"
                    alt=""
                  />
                  <i v-if="!isFull(lobby)" />
                </span>
                <span class="about">
                  <strong>{{ lobby.name }}</strong>
                  <small>
                    {{ lobby.owner }}
                    <em v-if="isFriend(lobby.owner)">Friend</em>
                    <span v-if="lobby.spectators.length">
                      <span class="i-mdi-eye-outline" />
                      {{ lobby.spectators.length }}
                    </span>
                  </small>
                </span>
                <span v-if="lobby.password" class="lock i-mdi-lock" />
              </button>
            </li>
          </TransitionGroup>
        </section>
      </div>
    </section>

    <form
      v-if="isCreating"
      class="form create-form"
      data-in
      @submit.prevent="create()"
    >
      <i class="px-frame px-cut" />
      <h2>Create a lobby</h2>
      <label>
        Name
        <input ref="nameInput" v-model="draft.name" maxlength="40" required />
      </label>
      <label>
        Password
        <input
          v-model="draft.password"
          placeholder="Leave empty to let anyone in"
          autocomplete="off"
        />
      </label>
      <button class="submit px-cut" :disabled="!draft.name.trim()">
        Create
      </button>
    </form>

    <Transition v-else name="table" mode="out-in">
      <section
        v-if="selected"
        :key="selected.id"
        class="table"
        :aria-label="selected.name"
      >
        <header>
          <h2>{{ selected.name }}</h2>
          <div v-if="isOwner" class="options">
            <label>
              <input v-model="selected.hasTimers" type="checkbox" />
              Turn timers
            </label>
            <label
              title="Both players see each other’s hand and get the sandbox tools"
            >
              <input v-model="selected.isSandbox" type="checkbox" />
              Sandbox mode
            </label>
          </div>
          <ul v-else class="options">
            <li v-if="selected.isPrivate">
              <span class="i-mdi-account-multiple" />
              Only you two
            </li>
            <li v-if="selected.password">
              <span class="i-mdi-lock" />
              Password
            </li>
            <li v-if="!selected.hasTimers">
              <span class="i-mdi-timer-off" />
              No turn timers
            </li>
            <li v-if="selected.isSandbox">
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
            v-for="seat in 2"
            :key="seat"
            class="seat"
            :class="seat === 1 ? 'left' : 'right'"
          >
            <i class="ring" />
            <template v-if="selected.players[seat - 1]">
              <span
                v-if="isMe(selected.players[seat - 1])"
                :data-player="PLAYER.name"
                class="figure"
              >
                <PixelSprite
                  :id="deck.champion"
                  :key="deck.champion"
                  :size="isCompact ? 3.6 : 5"
                  :is-flipped="seat === 2"
                />
              </span>
              <span
                v-else
                :data-player="selected.players[seat - 1].name"
                class="figure guest"
              >
                <!-- what the others play stays face down -->
                <Transition name="deck">
                  <CardBack v-if="hasDeck(selected.players[seat - 1])" />
                </Transition>
                <img
                  :src="avatarOf(selected.players[seat - 1])"
                  alt=""
                  :class="{ 'is-alone': !hasDeck(selected.players[seat - 1]) }"
                />
              </span>
              <span class="nameplate">
                <strong>
                  <button
                    title="See the profile"
                    @click="openProfile(selected.players[seat - 1].name)"
                  >
                    {{ selected.players[seat - 1].name }}
                  </button>
                </strong>
                <small v-if="isMe(selected.players[seat - 1])">
                  {{ deck.name }}
                </small>
                <small v-else>
                  {{
                    hasDeck(selected.players[seat - 1])
                      ? 'Ready'
                      : 'Choosing a deck'
                  }}
                </small>
              </span>
            </template>
            <button v-else-if="canSit" class="vacant" @click="join()">
              <span class="figure">
                <PixelSprite
                  :id="deck.champion"
                  :key="deck.champion"
                  :size="isCompact ? 3.6 : 5"
                  is-flipped
                />
              </span>
              <span class="nameplate">
                <strong>Take this seat</strong>
                <small>with {{ deck.name }}</small>
              </span>
            </button>
            <span v-else class="nameplate"><small>Open seat</small></span>
          </div>
        </div>

        <form
          v-if="isAskingPassword"
          ref="passwordForm"
          class="form password-form"
          @submit.prevent="tryPassword"
        >
          <i class="px-frame px-cut" />
          <label>
            Password
            <input
              ref="passwordInput"
              v-model="password"
              type="password"
              autocomplete="off"
              :aria-invalid="isPasswordWrong"
              @input="isPasswordWrong = false"
            />
          </label>
          <button class="submit px-cut">Join</button>
          <p :class="{ 'is-wrong': isPasswordWrong }">
            {{
              isPasswordWrong
                ? 'Wrong password'
                : `In this prototype it is “${selected.password}”`
            }}
          </p>
        </form>

        <footer v-else>
          <p v-if="status" role="status" :class="{ 'is-ready': isReady }">
            {{ status }}
          </p>
          <p v-if="selected.spectators.length" class="spectators">
            <span class="i-mdi-eye-outline" />
            <span v-for="{ name, avatar } in selected.spectators" :key="name">
              <img :src="avatarOf({ avatar })" alt="" />
              {{ name }}
            </span>
          </p>
          <button v-if="isOwner" class="link" @click="leave()">
            Close the lobby
          </button>
        </footer>
      </section>
    </Transition>
  </main>
</template>

<style scoped lang="postcss">
.list {
  position: absolute;
  left: 3rem;
  top: 7.5rem;
  bottom: 2.75rem;
  width: 34rem;
  display: flex;
  flex-direction: column;
  > header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 1rem;
  }
}
h1 {
  font-size: 3.4rem;
}
.create {
  color: var(--cyan);
  background: rgb(from var(--raised) r g b / 0.9);
}
.submit {
  color: var(--ink);
  background: linear-gradient(#a5fbff, #38d3ea 50%, #1fb4d4 52%, #38d3ea);
}
.create,
.submit {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  height: 3.6rem;
  padding-inline: 1.4rem;
  font-size: 1.25rem;
  font-weight: 900;
  transition: scale 0.45s var(--spring);
  &:not(:disabled):hover {
    scale: 1.05;
  }
  &:active {
    scale: 0.95;
  }
  &:disabled {
    filter: saturate(0.2) brightness(0.55);
  }
}
.groups {
  min-height: 0;
  /* room for the selected row, which sticks out */
  margin-right: -1.5rem;
  padding-right: 1.5rem;
  h2 {
    padding: 0.9rem 0 0.5rem;
    font:
      700 1.15rem/1.2 'Lato',
      sans-serif;
    color: var(--gold);
    text-shadow: 0 0.12rem 0.4rem var(--ink);
  }
  ul {
    position: relative;
    display: grid;
    gap: 0.6rem;
    padding: 0;
    list-style: none;
  }
}
.row {
  --frame-line: rgb(from var(--line) r g b / 0.5);
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  gap: 1.1rem;
  width: 100%;
  height: 5.4rem;
  padding-inline: 1rem 1.3rem;
  transition: translate 0.5s var(--spring);
  &:not(:disabled):hover {
    --frame-line: linear-gradient(var(--gold), var(--bronze));
    translate: 0.4rem;
  }
  &[aria-pressed='true'] {
    --frame-line: linear-gradient(var(--cyan), var(--cyan-deep));
    --frame-fill: linear-gradient(
      90deg,
      color-mix(in srgb, var(--cyan) 22%, var(--surface)),
      var(--surface) 80%
    );
    translate: 1rem;
  }
  &:disabled {
    filter: brightness(0.6);
  }
}
.faces {
  flex: none;
  display: flex;
  gap: 0.4rem;
  img,
  i {
    width: 3.5rem;
    height: 3.5rem;
  }
  i {
    border: 0.16rem dashed var(--mute);
    background: rgb(from var(--ink) r g b / 0.5);
  }
}
.about {
  min-width: 0;
  flex: 1;
  strong {
    display: block;
    overflow: hidden;
    padding-bottom: 0.15rem;
    font: 700 1.5rem/1.1 var(--display);
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  small {
    display: flex;
    align-items: center;
    gap: 0.8rem;
    font-size: 1.05rem;
    color: var(--soft);
    > span {
      display: flex;
      align-items: center;
      gap: 0.3rem;
    }
  }
  em {
    font-style: normal;
    font-weight: 700;
    color: #ff9fcb;
  }
}
.lock {
  flex: none;
  font-size: 1.5rem;
  color: var(--gold);
}
.row-enter-active,
.row-move {
  transition:
    transform 0.6s var(--spring),
    translate 0.6s var(--spring),
    opacity 0.25s;
}
.row-enter-from {
  translate: -5rem 0;
  opacity: 0;
}

/* around the glowing pool: the same point as the .lobby layer in Scene.vue */
.table,
.create-form {
  position: absolute;
  left: 53%;
  top: 62%;
}
.table {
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
.link {
  padding: 0.4rem 0.6rem;
  font-size: 1.15rem;
}

.form {
  isolation: isolate;
  label {
    display: grid;
    gap: 0.4rem;
    font-size: 1.1rem;
    font-weight: 700;
    color: var(--gold);
  }
  input {
    width: 100%;
    height: 3.4rem;
    padding-inline: 1rem;
    border: 0;
    font: 400 1.25rem 'Lato';
    color: var(--bone);
    background: var(--sunk);
    box-shadow: inset 0 0 0 0.12rem var(--line);
    &::placeholder {
      color: var(--mute);
    }
    &[aria-invalid='true'] {
      box-shadow: inset 0 0 0 0.16rem #ff7a86;
    }
  }
}
.create-form {
  width: 32rem;
  /* the card of the form is centred between the heading and the bottom */
  margin: -17rem 0 0 -16rem;
  display: grid;
  gap: 1.4rem;
  padding: 2rem;
  h2 {
    font-size: 2.4rem;
  }
}
.table > .password-form {
  top: 8.4rem;
  width: 27rem;
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: end;
  gap: 0.8rem;
  padding: 1.3rem 1.5rem;
  .submit {
    height: 3.4rem;
  }
  p {
    grid-column: 1 / -1;
    font-size: 1.1rem;
    &.is-wrong {
      color: #ff9aa3;
      font-weight: 700;
    }
  }
}

.table-enter-active {
  transition:
    scale 0.5s var(--spring),
    opacity 0.15s;
}
.table-leave-active {
  transition: opacity 0.1s;
}
.table-enter-from {
  scale: 0.9;
  opacity: 0;
}
.table-leave-to {
  opacity: 0;
}

.is-compact {
  .list {
    top: 6.6rem;
    bottom: 1rem;
    width: 28rem;
  }
  h1 {
    font-size: 2.6rem;
  }
  .row {
    height: 4.7rem;
  }
  .table,
  .create-form {
    left: 53%;
  }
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
  .create-form {
    width: 27rem;
    margin: -20rem 0 0 -13rem;
    padding: 1.4rem;
    gap: 1rem;
  }
}
</style>
