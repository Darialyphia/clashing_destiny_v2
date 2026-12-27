<script setup lang="ts">
import type { LobbyId } from '@game/api';
import { avatarOf } from '@/client-v2/avatars';
import { useFriends } from '@/friend/composables/useFriends';
import { isWaiting, useLobbies } from './useLobbies';

const {
  lobbies,
  listError,
  lobby: selected,
  select,
  joinedId,
  isOwner,
  owner,
  canEnter,
  isCreating
} = useLobbies();

type Row = {
  id: LobbyId;
  name: string;
  owner: string;
  isFriend: boolean;
  playerCount: number;
  needsPassword: boolean;
  isOpen: boolean;
};
const SEATS = 2;

const { data: friends } = useFriends();
const rows = computed<Row[]>(() =>
  (lobbies.value ?? []).map(lobby => ({
    ...lobby,
    owner: lobby.ownerName,
    isFriend: !!friends.value?.some(({ id }) => id === lobby.ownerId),
    isOpen: isWaiting(lobby)
  }))
);
// a private one isn't in the list
const joined = computed<Row | undefined>(() => {
  if (!joinedId.value) return undefined;
  const row = rows.value.find(({ id }) => id === joinedId.value);
  if (row || selected.value?.id !== joinedId.value) return row;
  return {
    ...selected.value,
    owner: owner.value?.username ?? '',
    isFriend: !isOwner.value,
    playerCount: selected.value.players.length,
    isOpen: true
  };
});
const groups = computed(() => {
  const others = rows.value.filter(({ id }) => id !== joinedId.value);
  const open = others.filter(({ isOpen }) => isOpen);
  return [
    {
      title: isOwner.value ? 'Your lobby' : 'You’re in this lobby',
      rows: joined.value ? [joined.value] : []
    },
    {
      title: 'Looking for a player',
      rows: open.filter(({ playerCount }) => playerCount < SEATS)
    },
    {
      title: 'Full, open to spectators',
      rows: open.filter(({ playerCount }) => playerCount >= SEATS)
    },
    { title: 'In game', rows: others.filter(({ isOpen }) => !isOpen) }
  ].filter(group => group.rows.length);
});

const labelOf = (row: Row) =>
  [
    row.name,
    `by ${row.owner}`,
    `${row.playerCount} of ${SEATS} players`,
    row.needsPassword && 'needs a password'
  ]
    .filter(Boolean)
    .join(', ');
</script>

<template>
  <section class="list" aria-labelledby="lobbies-title">
    <header data-in="left">
      <h1 id="lobbies-title">Lobbies</h1>
      <button
        class="create px-cut"
        :disabled="!canEnter"
        :aria-pressed="isCreating"
        @click="isCreating = true"
      >
        <span class="i-mdi-plus" />
        Create a lobby
      </button>
    </header>

    <p v-if="listError" class="state">
      The lobbies couldn’t be loaded. Try again in a moment.
    </p>
    <p v-else-if="!lobbies" class="state">Loading…</p>
    <div v-else class="groups scroll">
      <section
        v-for="(group, index) in groups"
        :key="group.title"
        data-in="left"
        :style="{ '--i': index * 2 + 1 }"
      >
        <h2>{{ group.title }}</h2>
        <TransitionGroup name="row" tag="ul">
          <li v-for="row in group.rows" :key="row.id">
            <button
              class="row"
              :aria-label="labelOf(row)"
              :aria-pressed="selected?.id === row.id"
              :disabled="!!joinedId && joinedId !== row.id"
              @click="select(row.id)"
            >
              <i class="px-frame px-cut" />
              <span class="faces">
                <img :src="avatarOf(row.owner)" alt="" />
                <!-- the list doesn't say who the other player is -->
                <i :class="{ 'is-taken': row.playerCount >= SEATS }">
                  <span v-if="row.playerCount >= SEATS" class="i-mdi-account" />
                </i>
              </span>
              <span class="about">
                <strong>{{ row.name }}</strong>
                <small>
                  {{ row.owner }}
                  <em v-if="row.isFriend">Friend</em>
                </small>
              </span>
              <span v-if="row.needsPassword" class="lock i-mdi-lock" />
            </button>
          </li>
        </TransitionGroup>
      </section>
    </div>
  </section>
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
.create {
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
    &.is-taken {
      display: grid;
      place-items: center;
      font-size: 2rem;
      color: var(--soft);
      border: 0;
      background: var(--raised);
    }
  }
}
.state {
  font-size: 1.2rem;
  color: var(--soft);
  text-shadow: 0 0.12rem 0.4rem var(--ink);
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
}
</style>
