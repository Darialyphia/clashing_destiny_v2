<script setup lang="ts">
import BattleCard from './BattleCard.vue';
import { useAbilities } from './useAbilities';
import { useBattleStage } from './useBattleStage';
import { useCardDetails } from './useCardDetails';
import { useTargeting } from './useTargeting';

/**
 * A card of the board, at a size it can be read at: next to it, or from the left on a phone, clear of the finger.
 * On a phone, that is also where its abilities are used.
 */
const { unit, isPhone, width, height } = useBattleStage();
const { shown, near, isKept, close } = useCardDetails();
const { abilitiesOf, use } = useAbilities();
const targeting = useTargeting();

const abilities = computed(() => {
  const spaceId = shown.value?.isUsable && shown.value.spaceId;
  if (!spaceId || !isKept.value || targeting.current.value) return [];
  return abilitiesOf(spaceId);
});
const useNow = (abilityId: string) => {
  const spaceId = shown.value?.spaceId;
  close();
  if (spaceId) use(spaceId, abilityId);
};

const CARD = { width: 127, height: 184 };
const scale = computed(() => (isPhone.value ? 1.75 : 2.3));
/** In units. */
const GAP = 16;
const MARGIN = 10;

const place = computed(() => {
  if (isPhone.value || !near.value) return {};
  const { left, right, center } = near.value;
  const size = {
    width: CARD.width * scale.value * unit.value,
    height: CARD.height * scale.value * unit.value
  };
  const gap = GAP * unit.value;
  const margin = MARGIN * unit.value;
  const hasRoom = right + gap + size.width + margin < width.value;
  const lowest = height.value - size.height - margin;
  return {
    left: `${hasRoom ? right + gap : left - gap - size.width}px`,
    top: `${Math.max(margin, Math.min(center.y - size.height / 2, lowest))}px`,
    '--from': hasRoom ? '-6%' : '6%'
  };
});
</script>

<template>
  <Transition :name="isPhone ? 'panel' : 'beside'">
    <aside
      v-if="shown"
      :key="shown.spaceId ?? shown.face.name"
      class="details"
      :class="isPhone ? 'is-panel' : 'is-beside'"
      :style="place"
      data-details
      aria-live="polite"
    >
      <BattleCard
        :face="shown.face"
        :style="{ '--pixel-scale': scale * unit }"
      />
      <ul v-if="abilities.length">
        <li v-for="ability in abilities" :key="ability.id">
          <button
            class="use"
            :disabled="!!ability.whyNot"
            @click="useNow(ability.id)"
          >
            <i class="rim px-cut" />
            <span class="face px-cut play-face">
              <strong>{{ ability.label }}</strong>
              <b class="outlined cost">{{ ability.manaCost }}</b>
            </span>
          </button>
          <small v-if="ability.whyNot" class="outlined">
            {{ ability.whyNot }}
          </small>
        </li>
      </ul>
    </aside>
  </Transition>
</template>

<style scoped lang="postcss">
.details {
  position: absolute;
  z-index: 40;
  filter: drop-shadow(0 calc(var(--u) * 6) calc(var(--u) * 14) #0d0a11);
}
.is-beside {
  pointer-events: none;
}
.is-panel {
  left: calc(var(--safe-left) + var(--u) * 8);
  top: 50%;
  translate: 0 -50%;
  touch-action: none;
}
ul {
  position: absolute;
  left: calc(100% + var(--u) * 14);
  top: 50%;
  translate: 0 -50%;
  display: grid;
  gap: calc(var(--u) * 14);
}
li {
  display: grid;
  gap: calc(var(--u) * 5);
}
.use {
  position: relative;
  width: calc(var(--u) * 176);
  height: calc(var(--u) * 54);
  .rim {
    position: absolute;
    inset: 0;
    background: linear-gradient(#fff1c9, var(--gold) 30%, var(--bronze));
  }
  .face {
    position: absolute;
    inset: calc(var(--u) * 2.5);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: calc(var(--u) * 8);
    padding-inline: calc(var(--u) * 10);
  }
  strong {
    text-align: center;
    font: 800 calc(var(--u) * 19) / 1 var(--display);
    color: white;
  }
  &:active {
    scale: 0.95;
  }
  &:disabled {
    filter: grayscale(0.9) brightness(0.65);
    scale: none;
  }
}
.cost {
  display: grid;
  place-items: center;
  width: calc(var(--u) * 32);
  aspect-ratio: 1;
  background: url('@/assets/ui/card/v3/mana-cost.png') center / 100% 100%;
  font:
    900 calc(var(--u) * 17) / 1 'Lato',
    sans-serif;
  color: #fff8e4;
}
small {
  text-align: center;
  font: 600 calc(var(--u) * 13) / 1.2 var(--display);
  color: #ffd9c2;
}

.beside-enter-active {
  transition:
    opacity 0.12s ease,
    transform 0.18s var(--ease-out-3);
}
.beside-leave-active {
  transition: opacity 0.08s ease;
}
.beside-enter-from {
  opacity: 0;
  transform: translateX(var(--from)) scale(0.94);
}
.beside-leave-to {
  opacity: 0;
}

.panel-enter-active {
  transition: transform 0.22s var(--ease-out-3);
}
.panel-leave-active {
  transition: transform 0.16s ease-in;
  pointer-events: none;
}
.panel-enter-from,
.panel-leave-to {
  /* all of it, and its shadow, past the edge of the screen */
  transform: translateX(calc(-100% - var(--safe-left) - var(--u) * 30));
}
@media (prefers-reduced-motion: reduce) {
  .details {
    transition-property: opacity !important;
    transform: none !important;
  }
  .panel-enter-from,
  .panel-leave-to {
    opacity: 0;
  }
}
</style>
