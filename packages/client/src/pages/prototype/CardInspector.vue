<script setup lang="ts">
import gsap from 'gsap';
import { onKeyStroke } from '@vueuse/core';
import type {
  CardBlueprint,
  MinionBlueprint
} from '@game/engine/src/card/card-blueprint';
import { RARITIES } from '@game/engine/src/card/card.enums';
import {
  FOIL_EFFECTS,
  type FoilEffectId
} from '@game/engine/src/card/foil-effects';
import { assets } from '@/assets';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import PixelSprite from './PixelSprite.vue';
import {
  craftCost,
  disenchantReward,
  foilUpgradeCost,
  maxCopies,
  minionSprite,
  RARITY_COLORS
} from './prototypeCollection';
import { foilOfferId } from './prototypeData';
import { centerOf, usePrototype } from './usePrototype';

const { card, isFoil } = defineProps<{
  card: CardBlueprint;
  isFoil: boolean;
}>();
const emit = defineEmits<{ close: [] }>();

const {
  scale,
  isCompact,
  fx,
  shake,
  playSound,
  wallet,
  collection,
  openOffer,
  isMotionReduced
} = usePrototype();

onKeyStroke('Escape', e => {
  e.stopImmediatePropagation();
  emit('close');
});

// --- the regular card, or its foil with one of the effects
const foilId = ref<FoilEffectId | null>(isFoil ? 'crystal' : null);
const isFoilCopy = computed(() => foilId.value !== null);
const cardEl = useTemplateRef('cardEl');
const setFoil = (id: FoilEffectId | null) => {
  if (foilId.value === id) return;
  foilId.value = id;
  playSound(id ? 'sfx_loot_crate_card_reward_reveal_1' : 'move-card');
  if (!id || !cardEl.value) return;
  fx.value.burst({
    ...centerOf(cardEl.value),
    colors: ['#ffffff', '#9ff5ff', '#ffd0f0', '#ffe9a8'],
    count: 50,
    power: 1.5
  });
};

// --- crafting
const owned = computed(() => collection.ownedCopies(card, isFoilCopy.value));
const spare = computed(() => collection.spareCopies(card, isFoilCopy.value));
const extras = computed(() =>
  Math.min(spare.value, owned.value - maxCopies(card))
);
const cost = computed(() => craftCost(card, isFoilCopy.value));
const reward = computed(() => disenchantReward(card, isFoilCopy.value));
const upgradeCost = foilUpgradeCost(card);
/** what is in the way, in the order the player would hit it */
const note = computed(() => {
  if (wallet.shards < cost.value) {
    return `${cost.value - wallet.shards} shards short of crafting it`;
  }
  if (owned.value > 0 && spare.value <= 0) {
    return `${collection.deckUsing(card, isFoilCopy.value).name} uses ${owned.value > 1 ? 'these copies' : 'this copy'}`;
  }
  return '';
});

const SHARD_COLORS = ['#ffffff', '#8df0ff', '#4aa8ff'];
const REVEALS: Record<string, number> = {
  [RARITIES.COMMON]: 1,
  [RARITIES.RARE]: 2,
  [RARITIES.EPIC]: 3,
  [RARITIES.LEGENDARY]: 4
};
const isBusy = ref(false);
const shardsEl = () => document.querySelector('#proto-shards')!;

/** the shards pour into the card until it pops */
const forge = async (make: () => boolean, onMade?: () => void) => {
  if (isBusy.value) return;
  const from = centerOf(shardsEl());
  const to = centerOf(cardEl.value!);
  if (!make()) {
    playSound('sfx_ui_error');
    gsap.fromTo(
      shardsEl(),
      { x: -6 },
      { x: 0, duration: 0.5, ease: 'elastic.out(1.6, 0.15)', clearProps: 'x' }
    );
    return;
  }
  isBusy.value = true;
  const rank = REVEALS[card.rarity] ?? 1;
  fx.value.flow({ from, to, colors: SHARD_COLORS, count: 18 + rank * 12 });
  playSound('sfx_loot_crate_currency_reward_reveal_0');
  if (!isMotionReduced.value) {
    await gsap.timeline().to(cardEl.value, {
      scale: 1.07,
      filter: 'brightness(2.6)',
      duration: 0.8,
      ease: 'power3.in'
    });
  }
  onMade?.();
  playSound(`sfx_loot_crate_card_reward_reveal_${rank}`);
  shake(0.4 + rank * 0.4);
  fx.value.burst({
    ...to,
    colors: RARITY_COLORS[card.rarity],
    count: 40 + rank * 35,
    power: 1.2 + rank * 0.3
  });
  gsap.fromTo(
    cardEl.value,
    { scale: 1.18 },
    {
      scale: 1,
      filter: 'brightness(1)',
      duration: 0.9,
      ease: 'elastic.out(1, 0.45)',
      clearProps: 'scale,filter,transform'
    }
  );
  isBusy.value = false;
};
// the card stays grey until the shards have reached it
const isPending = ref(false);
const craft = () => {
  const wasMissing = owned.value === 0;
  void forge(
    () => {
      const isCrafted = collection.craft(card, isFoilCopy.value);
      isPending.value = isCrafted && wasMissing;
      return isCrafted;
    },
    () => {
      isPending.value = false;
    }
  );
};
const upgrade = () =>
  void forge(
    () => collection.upgradeToFoil(card),
    () => {
      foilId.value = 'crystal';
    }
  );
const disenchant = (count: number) => {
  if (isBusy.value) return;
  collection.disenchant(card, isFoilCopy.value, count);
  const from = centerOf(cardEl.value!);
  playSound('sfx_loot_crate_reward_disappear');
  fx.value.burst({ ...from, colors: SHARD_COLORS, count: 50, power: 1.2 });
  fx.value.flow({
    from,
    to: centerOf(shardsEl()),
    colors: SHARD_COLORS,
    count: 26
  });
  if (isMotionReduced.value) return;
  gsap.fromTo(
    cardEl.value,
    { scale: 0.92, filter: 'brightness(2)' },
    {
      scale: 1,
      filter: 'brightness(1)',
      duration: 0.5,
      ease: 'back.out(2)',
      clearProps: 'scale,filter,transform'
    }
  );
};

// --- the minion, live
const spriteName = computed(() => minionSprite(card));
const sprite = useTemplateRef<InstanceType<typeof PixelSprite>>('sprite');
const performer = useTemplateRef('performer');
const strike = () => {
  const { sounds } = card as MinionBlueprint;
  if (sounds?.attack) playSound(sounds.attack);
  void sprite.value?.play('attack', () => {
    if (sounds?.dealDamage) playSound(sounds.dealDamage);
    shake(0.6);
    fx.value.burst({
      ...centerOf(performer.value!),
      colors: ['#ffffff', '#ffd36b', '#ff8a5c']
    });
  });
};
</script>

<template>
  <div
    class="inspector"
    role="dialog"
    aria-modal="true"
    :aria-label="card.name"
    @click.self="emit('close')"
  >
    <div class="card-entrance">
      <div
        ref="cardEl"
        class="card"
        :class="{ 'is-missing': owned === 0 || isPending }"
        :style="{ '--pixel-scale': (isCompact ? 3.2 : 4) * scale }"
      >
        <BlueprintCard
          :blueprint="card"
          :foil-effect-id="foilId"
          v-bind="{ 'is-foil': isFoilCopy }"
        />
      </div>
    </div>

    <div class="details">
      <button
        v-if="spriteName"
        ref="performer"
        class="performer"
        :aria-label="`Make ${card.name} attack`"
        @click="strike"
      >
        <PixelSprite :id="spriteName" ref="sprite" :size="4" />
      </button>
      <h2>{{ card.name }}</h2>
      <div class="versions" role="group" aria-label="Version">
        <button :aria-pressed="!foilId" @click="setFoil(null)">Regular</button>
        <button
          v-for="foil in FOIL_EFFECTS"
          :key="foil.id"
          :aria-pressed="foilId === foil.id"
          @click="setFoil(foil.id)"
        >
          {{ foil.id === 'crystal' ? 'Foil' : foil.name }}
        </button>
      </div>
      <p v-if="foilId && !collection.foils.has(foilId)" class="effect-note">
        Your foil cards can have this effect once you own it.
        <button @click="openOffer(foilOfferId(foilId))">
          See it in the shop
        </button>
      </p>

      <section class="crafting" aria-label="Crafting">
        <p class="owned">
          <strong>{{ owned }}</strong>
          {{ isFoilCopy ? 'foil' : 'regular' }}
          {{ owned === 1 ? 'copy' : 'copies' }} owned
        </p>
        <button
          class="craft px-cut"
          :class="{ 'is-short': wallet.shards < cost }"
          :disabled="isBusy"
          @click="craft"
        >
          Craft
          <img :src="assets['icons/currency-shard'].path" alt="shards" />
          {{ cost }}
        </button>
        <div class="others">
          <button :disabled="isBusy || spare <= 0" @click="disenchant(1)">
            Disenchant
            <img :src="assets['icons/currency-shard'].path" alt="shards" />
            +{{ reward }}
          </button>
          <button
            v-if="extras > 1"
            :disabled="isBusy"
            @click="disenchant(extras)"
          >
            Disenchant {{ extras }} extras
            <img :src="assets['icons/currency-shard'].path" alt="shards" />
            +{{ reward * extras }}
          </button>
          <button
            v-if="!isFoilCopy && collection.canUpgradeToFoil(card)"
            :disabled="isBusy"
            :class="{ 'is-short': wallet.shards < upgradeCost }"
            @click="upgrade"
          >
            Turn one into a foil
            <img :src="assets['icons/currency-shard'].path" alt="shards" />
            {{ upgradeCost }}
          </button>
        </div>
        <p class="note" role="status">{{ note }}</p>
      </section>
      <button class="close" @click="emit('close')">Close</button>
    </div>
  </div>
</template>

<style scoped lang="postcss">
.inspector {
  position: absolute;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5rem;
  padding: 5rem 8rem 0 0;
  background: radial-gradient(
    rgb(from var(--raised) r g b / 0.9),
    rgb(from var(--ink) r g b / 0.97) 75%
  );
}
.card-entrance {
  animation: pull-out 0.7s var(--spring);
}
@keyframes pull-out {
  from {
    transform: translateY(8rem) rotate(-9deg) scale(0.4);
  }
}
.card.is-missing > :deep(*) {
  filter: grayscale(0.75) brightness(0.6);
}
.details {
  width: 29rem;
  animation: proto-in 0.7s var(--spring) backwards 0.12s;
  --from: 5rem 0;
}
.performer {
  position: relative;
  display: block;
  width: 16rem;
  height: 15.5rem;
  margin-bottom: 1.6rem;
  > * {
    left: 50%;
    bottom: 1rem;
  }
  &:hover {
    filter: brightness(1.15);
  }
}
h2 {
  font-size: 3.4rem;
  margin-bottom: 1.2rem;
}
.versions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  button {
    padding: 0.55rem 1rem;
    font-size: 1.1rem;
    font-weight: 700;
    background: #ffffff17;
    transition: scale 0.4s var(--spring);
    &:hover {
      background: #ffffff2e;
      scale: 1.05;
    }
    &:active {
      scale: 0.95;
    }
    &[aria-pressed='true'] {
      color: var(--ink);
      background: var(--cyan);
    }
  }
}
.effect-note {
  margin-top: 0.8rem;
  font-size: 1.1rem;
  color: var(--soft);
  button {
    color: var(--cyan);
    text-decoration: underline;
    text-underline-offset: 0.25em;
    &:hover {
      color: white;
    }
  }
}

.crafting {
  margin-top: 1.6rem;
  padding-top: 1.3rem;
  border-top: 0.1rem solid #ffffff2e;
  img {
    height: 1.6rem;
  }
}
.owned {
  font-size: 1.25rem;
  color: var(--soft);
  strong {
    font-size: 1.7rem;
    color: var(--bone);
    font-variant-numeric: tabular-nums;
  }
}
.craft {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.7rem;
  width: 100%;
  height: 4.4rem;
  margin-block: 0.8rem;
  font: 800 2.1rem/1 var(--display);
  text-shadow: 0 0.15rem 0 #06385499;
  background: linear-gradient(
    #a5fbff,
    #38d3ea 12%,
    #1498c4 52%,
    #0d6f9c 54%,
    #1287b2
  );
  transition:
    scale 0.45s var(--spring),
    filter 0.2s;
  img {
    height: 2.3rem;
  }
  &:not(:disabled):hover {
    scale: 1.03;
  }
  &:active {
    scale: 0.97;
  }
  &.is-short {
    filter: saturate(0.25) brightness(0.7);
  }
}
.others {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  button {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.6rem 1rem;
    font-size: 1.1rem;
    font-weight: 700;
    background: #ffffff17;
    &:not(:disabled):hover {
      background: #ffffff2e;
    }
    &:disabled,
    &.is-short {
      opacity: 0.45;
    }
  }
}
.note {
  min-height: 1.5rem;
  margin-top: 0.7rem;
  font-size: 1.1rem;
  color: #ffc58a;
}
.close {
  margin-top: 0.6rem;
  font-size: 1.15rem;
  text-decoration: underline;
  text-underline-offset: 0.3em;
}

.is-compact .inspector {
  .performer {
    display: none;
  }
  h2 {
    font-size: 2.6rem;
  }
}
</style>
