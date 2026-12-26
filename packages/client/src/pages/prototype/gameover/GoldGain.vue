<script setup lang="ts">
import { GAME_REWARDS_LIMITS } from '@game/api/src/convex/currency/currency.constants';
import gold from '@/assets/icons/currency-gold.png';
import { useTweenedNumber } from '@/shared/composables/useTweenedNumber';
import type { GoldGain } from '../prototypeBattle';
import { centerOf, usePrototype, type Point } from '../usePrototype';

/** The gold of the game, line by line: the coins fly in from the one who earned them. */
const { gain, source } = defineProps<{ gain: GoldGain; source: () => Point }>();

const { wallet, fx, playSound } = usePrototype();

const rows = [
  { label: 'Victory', amount: gain.victory },
  { label: 'Participation', amount: gain.participation }
].filter(({ amount }) => amount);
const counted = ref(0);
const { value: total } = useTweenedNumber(() => counted.value, 500);
const landed = ref(0);

const coin = useTemplateRef('coin');
const timeouts: ReturnType<typeof setTimeout>[] = [];
const FIRST_MS = 450;
const ROW_MS = 380;
const FLIGHT_MS = 550;
onMounted(() => {
  rows.forEach(({ amount }, index) => {
    const start = FIRST_MS + index * ROW_MS;
    timeouts.push(
      setTimeout(() => {
        if (!coin.value) return;
        fx.value.flow({
          from: source(),
          to: centerOf(coin.value),
          colors: ['#fff3c4', '#ffd36b', '#f0a92e'],
          count: 14 + amount / 2
        });
        if (index === 0) playSound('sfx_gold_reward_2');
      }, start),
      setTimeout(() => {
        landed.value++;
        counted.value += amount;
      }, start + FLIGHT_MS)
    );
  });
});
onBeforeUnmount(() => timeouts.forEach(clearTimeout));
</script>

<template>
  <section class="gold">
    <h2>Gold</h2>
    <template v-if="gain.isCapped">
      <p class="capped">
        You reached today’s limit of rewarded games: this game gave no Gold.
      </p>
      <small>You have {{ wallet.gold.toLocaleString('en') }} Gold</small>
    </template>
    <template v-else>
      <p class="total">
        <span ref="coin" class="coin">
          <img :key="landed" :src="gold" alt="" />
        </span>
        <strong>+{{ total }}</strong>
      </p>
      <dl>
        <div
          v-for="({ label, amount }, index) in rows"
          :key="label"
          :class="{ 'is-counted': landed > index }"
        >
          <dt>{{ label }}</dt>
          <dd>+{{ amount }}</dd>
        </div>
      </dl>
      <small>
        {{ gain.rewardedToday }} of
        {{ GAME_REWARDS_LIMITS.DAILY_GAMES_CAP }} rewarded games today
      </small>
    </template>
  </section>
</template>

<style scoped lang="postcss">
.gold {
  display: grid;
  grid-template: auto 1fr auto / auto auto;
  justify-content: end;
  column-gap: 4rem;
}
h2 {
  grid-column: 1 / -1;
  font-size: 1.6rem;
  color: var(--soft);
}
.total {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  margin: 0;
  strong {
    min-width: 2.2em;
    font: 900 4.4rem/1 var(--display);
    font-variant-numeric: tabular-nums;
    color: #ffd36b;
  }
}
.coin {
  display: block;
  width: 4rem;
  height: 4rem;
  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    image-rendering: pixelated;
    animation: catch 0.4s var(--spring);
  }
}
@keyframes catch {
  from {
    scale: 1.7;
    filter: brightness(2.2);
  }
}
dl {
  align-self: center;
  display: grid;
  gap: 0.35rem;
  margin: 0;
  font-size: 1.3rem;
  > div {
    display: flex;
    justify-content: space-between;
    gap: 1.6rem;
    opacity: 0.45;
    transition: opacity 0.2s;
    &.is-counted {
      opacity: 1;
    }
  }
}
dt {
  color: var(--soft);
}
dd {
  margin: 0;
  font-weight: 900;
}
small {
  grid-column: 1 / -1;
  margin-top: 0.5rem;
  font-size: 1.1rem;
  color: var(--mute);
}
.capped {
  grid-column: 1 / -1;
  align-self: center;
  max-width: 24rem;
  margin: 0;
  font-size: 1.35rem;
  text-wrap: balance;
}

.is-compact {
  .total strong {
    font-size: 3.8rem;
  }
  .coin {
    width: 3.2rem;
    height: 3.2rem;
  }
  dl {
    font-size: 1.35rem;
  }
  small {
    font-size: 1.25rem;
  }
}
</style>
