<script setup lang="ts">
import { assets } from '@/assets';
import { FRIENDS } from './prototypeData';
import { usePrototype } from './usePrototype';

const { isFriendsOpen, toast } = usePrototype();
</script>

<template>
  <Transition name="drawer">
    <aside v-if="isFriendsOpen" class="friends" aria-label="Friends">
      <i class="px-frame px-cut" />
      <h2>Friends</h2>
      <ul>
        <li
          v-for="friend in FRIENDS"
          :key="friend.name"
          :class="{ 'is-offline': !friend.isOnline }"
        >
          <img :src="assets[`avatars/${friend.avatar}`].path" alt="" />
          <span>
            <strong>{{ friend.name }}</strong>
            <small>{{ friend.status }}</small>
          </span>
          <button
            v-if="friend.isOnline"
            @click="toast(`Challenge sent to ${friend.name}`)"
          >
            Challenge
          </button>
        </li>
      </ul>
    </aside>
  </Transition>
</template>

<style scoped lang="postcss">
.friends {
  position: absolute;
  z-index: 31;
  top: 6.25rem;
  right: 3rem;
  width: 25rem;
  padding: 1.75rem;
  isolation: isolate;
  filter: drop-shadow(0 1.5rem 2rem rgb(from var(--ink) r g b / 0.7));
}
h2 {
  font-size: 2rem;
  margin-bottom: 1rem;
}
ul {
  display: grid;
  gap: 0.75rem;
  padding: 0;
  list-style: none;
}
li {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  img {
    width: 3.4rem;
  }
  span {
    flex: 1;
  }
  strong {
    display: block;
    font-size: 1.15rem;
  }
  small {
    font-size: 0.95rem;
    color: #7fe3ab;
  }
  &.is-offline {
    img {
      filter: grayscale(1) brightness(0.6);
    }
    strong,
    small {
      color: var(--mute);
    }
  }
}
button {
  padding: 0.5rem 0.75rem;
  font-weight: 700;
  color: var(--cyan);
  &:hover {
    color: var(--ink);
    background: var(--cyan);
  }
}
.drawer-enter-active {
  transition:
    opacity 0.15s,
    translate 0.5s var(--spring);
}
.drawer-leave-active {
  transition:
    opacity 0.12s,
    translate 0.15s ease-in;
}
.drawer-enter-from,
.drawer-leave-to {
  opacity: 0;
  translate: 0 -1.5rem;
}
</style>
