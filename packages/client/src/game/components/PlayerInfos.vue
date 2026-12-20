<script setup lang="ts">
import { assets } from '@/assets';
import UiSimpleTooltip from '@/ui/components/UiSimpleTooltip.vue';
import { useSettingsStore } from '@/shared/composables/useSettings';
import type { PlayerViewModel } from '@game/engine/src/client/view-models/player.model';
import { useGameUi, useMyPlayer } from '../composables/useGameClient';
import { useKeybordShortcutLabel } from '../composables/useGameKeyboardControls';
import type { InspectedPile } from '../composables/useInspectedPile';

const { player, avatar = 'argeon' } = defineProps<{
  player: PlayerViewModel;
  avatar?: string;
}>();

const emit = defineEmits<{ inspectPile: [pile: InspectedPile['pile']] }>();

const ui = useGameUi();
const { settings } = useSettingsStore();
const getShortcutLabel = useKeybordShortcutLabel();

const myPlayer = useMyPlayer();
const isMine = computed(() => player.equals(myPlayer.value));
const side = computed(() => (isMine.value ? 'top' : 'bottom'));

const piles = computed(() => [
  {
    id: 'discardPile' as const,
    domId: ui.value.DOMSelectors.discardPile(player.id).id,
    icon: assets['ui/discard-pile'].css,
    label: 'Discard pile',
    count: player.discardPile.length,
    control: isMine.value
      ? settings.bindings.toggleDiscardPile.control
      : settings.bindings.toggleOpponentDiscardPile.control
  },
  {
    id: 'banishPile' as const,
    domId: ui.value.DOMSelectors.banishPile(player.id).id,
    icon: assets['ui/banish-pile'].css,
    label: 'Banish pile',
    count: player.banishPile.length,
    control: isMine.value
      ? settings.bindings.toggleBanishPile.control
      : settings.bindings.toggleOpponentBanishPile.control
  }
]);

const counters = computed(() => [
  {
    id: 'deck',
    icon: assets['ui/deck'].css,
    label: 'Cards left in deck',
    count: player.remainingCardsInMainDeck
  },
  {
    id: 'hand',
    icon: assets['ui/hand'].css,
    label: 'Cards in hand',
    count: player.handSize
  }
]);
</script>

<template>
  <section class="player-infos" :aria-label="player.name">
    <img class="avatar" :src="assets[`avatars/${avatar}`].path" alt="" />

    <div class="details">
      <p class="name" :title="player.name">{{ player.name }}</p>

      <div class="counters">
        <UiSimpleTooltip
          v-for="pile in piles"
          :key="pile.id"
          :side="side"
          :side-offset="8"
        >
          <template #trigger>
            <button
              :id="pile.domId"
              class="counter"
              :aria-label="`${pile.label}: ${pile.count}`"
              @click="emit('inspectPile', pile.id)"
            >
              <span class="icon" :style="{ '--icon': pile.icon }" />
              {{ pile.count }}
            </button>
          </template>
          {{ pile.label }} ({{ getShortcutLabel(pile.control) }})
        </UiSimpleTooltip>

        <UiSimpleTooltip
          v-for="counter in counters"
          :key="counter.id"
          :side="side"
          :side-offset="8"
        >
          <template #trigger>
            <div
              class="counter"
              role="img"
              :aria-label="`${counter.label}: ${counter.count}`"
            >
              <span class="icon" :style="{ '--icon': counter.icon }" />
              {{ counter.count }}
            </div>
          </template>
          {{ counter.label }}
        </UiSimpleTooltip>
      </div>
    </div>
  </section>
</template>

<style scoped lang="postcss">
.player-infos {
  --avatar-size: 94px;
  --icon-scale: 2;
  display: flex;
  align-items: center;
  gap: var(--size-2);

  @media (max-width: 1600px), (max-height: 920px) {
    --avatar-size: 64px;
    --icon-scale: 1.5;
  }
}

.avatar {
  width: var(--avatar-size);
  aspect-ratio: 1;
  flex-shrink: 0;
  image-rendering: pixelated;
  filter: drop-shadow(0 3px 6px black);
}

.details {
  display: grid;
  gap: var(--size-1);
  min-width: 0;
}

.name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  /* the stroke would be cut by the overflow otherwise */
  padding-inline: 2px;
  max-width: 14rem;
  font-size: calc(var(--icon-scale) * 11px);
  line-height: 1.3;
  font-weight: var(--font-weight-7);
  color: #f8eabb;
  -webkit-text-stroke: 4px black;
  paint-order: stroke fill;
}

.counters {
  display: flex;
  gap: var(--size-1);
}

.counter {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px 2px 4px;
  /* two digits fit, so that the counters don't move around as cards do */
  min-width: calc(var(--icon-scale) * 32px);
  background: hsl(20 30% 8% / 0.75);
  border: solid 1px #73473a;
  color: #f8eabb;
  font-size: calc(var(--icon-scale) * 9px);
  font-weight: var(--font-weight-7);
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

button.counter {
  border-color: #d9a441;
  &:hover,
  &:focus-visible {
    background: hsl(20 30% 20% / 0.9);
    filter: brightness(1.2);
  }
}

.icon {
  width: calc(var(--icon-scale) * 16px);
  height: calc(var(--icon-scale) * 15px);
  background: var(--icon) no-repeat center / 100% 100%;
  image-rendering: pixelated;
}
</style>
