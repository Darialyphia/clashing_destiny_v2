<script setup lang="ts">
import gsap from 'gsap';
import { GIFT_STATES } from '@game/api';
import { assets } from '@/assets';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import CardBack from '@/card/components/CardBack.vue';
import { centerOf, useStage } from '@/client-v2/composables/useStage';
import { CURRENCIES, findWallet } from '@/client-v2/currencies';
import { useClaimGift, useGifts } from '@/player/composables/useGifts';
import { useDayjs } from '@/shared/composables/useDayjs';
import { useToast } from '@/ui/composables/useToast';
import { getErrorMessage } from '@/utils/formatters';
import {
  paperOf,
  rankOf,
  rewardsOf,
  sparksOf,
  summaryOf,
  type Gift
} from './gift-contents';

definePage({
  name: 'ClientV2Gifts'
});

const { scale, isCompact, isMotionReduced, fx, shake, playSound } = useStage();
const { add: addToast } = useToast();
const dayjs = useDayjs();

const { data: gifts, error } = useGifts();
const { mutate: claim, error: claimError } = useClaimGift();
const inState = (state: Gift['state']) =>
  gifts.value?.filter(gift => gift.state === state) ?? [];
const openedGifts = computed(() => inState(GIFT_STATES.CLAIMED));

// --- opening: the lids fly off, then everything that was inside is shown at once
const opening = shallowRef<Gift[]>([]);
const isRevealed = ref(false);
/** the presents under the tree: they stay there until the end of the opening */
const presents = shallowRef<Gift[]>([]);
watchEffect(() => {
  if (!opening.value.length) presents.value = inState(GIFT_STATES.ISSUED);
});

const MAX_SHOWN = 12;
/** the best ones first: a gift can hold hundreds of cards */
const rewards = computed(() =>
  opening.value
    .flatMap(gift => rewardsOf(gift).map(reward => ({ gift, reward })))
    .sort((a, b) => rankOf(b.reward) - rankOf(a.reward))
);
const shown = computed(() => rewards.value.slice(0, MAX_SHOWN));
const hiddenCount = computed(() =>
  rewards.value
    .slice(MAX_SHOWN)
    .reduce(
      (sum, { reward }) => sum + (reward.kind === 'deck' ? 1 : reward.amount),
      0
    )
);
const row = useTemplateRef('row');
const rewardList = useTemplateRef('rewardList');
const collectButton = useTemplateRef('collectButton');
const rewardItems = () => [...rewardList.value!.querySelectorAll('.reward')];
const boxOf = (gift: Gift) =>
  row.value?.querySelector<HTMLElement>(`[data-gift="${gift.id}"] .box`);

let timeline: gsap.core.Timeline | undefined;
onBeforeUnmount(() => timeline?.kill());

const open = async (chosen: Gift[]) => {
  if (opening.value.length || !chosen.length) return;
  opening.value = [...chosen];
  const origins = new Map(
    chosen.map(gift => [gift, centerOf(boxOf(gift)!)] as const)
  );
  if (!isMotionReduced.value) await burstOpen(chosen);
  isRevealed.value = true;
  await nextTick();
  collectButton.value?.focus({ preventScroll: true });
  if (!isMotionReduced.value) flyOut(origins);
};

const burstOpen = async (chosen: Gift[]) => {
  timeline = gsap.timeline();
  chosen.forEach((gift, index) => {
    const box = boxOf(gift)!;
    const lid = box.querySelector('.lid');
    const at = index * 0.24;
    const side = index % 2 ? -1 : 1;
    timeline!
      .call(() => playSound('whoosh2'), [], at)
      .to(box, { rotate: 5 * side, duration: 0.05, repeat: 9, yoyo: true }, at)
      .to(
        box,
        { scaleX: 1.14, scaleY: 0.78, duration: 0.14, ease: 'power2.in' },
        at + 0.46
      )
      .call(
        () => {
          box.classList.add('is-open');
          fx.value.burst({
            ...centerOf(box),
            colors: paperOf(gift).sparks,
            count: 80,
            power: 1.7,
            lift: 0.6
          });
          shake(1);
          playSound('sfx_loot_crate_explode');
        },
        [],
        at + 0.6
      )
      .to(
        box,
        { scaleX: 1, scaleY: 1, duration: 0.7, ease: 'elastic.out(1.2, 0.4)' },
        at + 0.6
      )
      .to(
        lid,
        {
          y: -560 * scale.value,
          x: 130 * side * scale.value,
          rotate: 260 * side,
          duration: 0.75,
          ease: 'power2.out'
        },
        at + 0.6
      )
      .to(lid, { opacity: 0, duration: 0.25 }, at + 1.05);
  });
  await timeline;
};

const flyOut = (origins: Map<Gift, { x: number; y: number }>) => {
  timeline = gsap.timeline();
  rewardItems().forEach((el, index) => {
    const { gift, reward } = shown.value[index];
    const to = centerOf(el);
    const from = origins.get(gift)!;
    timeline!
      .from(
        el,
        {
          x: from.x - to.x,
          y: from.y - to.y,
          scale: 0.05,
          rotate: index % 2 ? 25 : -25,
          duration: 0.6,
          ease: 'back.out(1.3)',
          clearProps: 'all'
        },
        index * 0.13
      )
      .call(
        () => {
          fx.value.burst({ ...to, colors: sparksOf(reward), count: 34 });
          playSound(`sfx_loot_crate_card_reward_reveal_${index % 5}`);
        },
        [],
        index * 0.13 + 0.38
      );
  });
};

/** The gifts are the player's once collected: leaving before that keeps them under the tree. */
const claimAll = async (chosen: Gift[]) => {
  let failures = 0;
  for (const gift of chosen) {
    if (!(await claim({ giftId: gift.id }))) failures++;
  }
  return failures;
};
/** a present that couldn't be collected gets its lid back */
const attempt = ref(0);
const isCollecting = ref(false);

const collect = async () => {
  if (!isRevealed.value || isCollecting.value) return;
  isCollecting.value = true;
  timeline?.progress(1);
  const claims = claimAll(opening.value);
  playSound('sfx_loot_crate_reward_disappear');
  if (!isMotionReduced.value) await flyAway();
  const failures = await claims;
  if (failures) {
    addToast({
      title: `${failures === 1 ? 'A gift' : `${failures} gifts`} couldn’t be collected`,
      description: claimError.value
        ? getErrorMessage(claimError.value)
        : undefined,
      variant: 'error'
    });
    attempt.value++;
  } else {
    const decks = rewards.value.flatMap(({ reward }) =>
      reward.kind === 'deck' ? [reward.name] : []
    );
    if (decks.length) {
      addToast({
        title:
          decks.length === 1
            ? `${decks[0]} is in your decks`
            : `${decks.length} new decks are in your collection`,
        variant: 'success'
      });
    }
  }
  isRevealed.value = false;
  opening.value = [];
  isCollecting.value = false;
};

/** the currencies go to their counter, the rest to the collection */
const flyAway = async () => {
  const tabElement = document.querySelector('[data-tab="ClientV2Collection"]');
  const tab = centerOf(tabElement!);
  timeline = gsap.timeline();
  rewardItems().forEach((el, index) => {
    const { reward } = shown.value[index];
    const from = centerOf(el);
    const at = index * 0.06;
    if (reward.kind === 'currency') {
      fx.value.flow({
        from,
        to: centerOf(findWallet(reward.currency)!),
        colors: sparksOf(reward),
        count: 50
      });
      timeline!.to(el, { scale: 0, duration: 0.35, ease: 'back.in(2)' }, at);
      return;
    }
    timeline!.to(
      el,
      {
        x: tab.x - from.x,
        y: tab.y - from.y,
        scale: 0.06,
        duration: 0.45,
        ease: 'power2.in'
      },
      at
    );
  });
  await timeline;
  fx.value.burst({ ...tab, colors: ['#45e6f5', '#ffffff'], count: 16 });
};

const cardScale = computed(() => {
  if (shown.value.length > 6) return 1;
  if (shown.value.length > 3) return 1.5;
  return isCompact.value ? 1.7 : 2.4;
});
</script>

<template>
  <main class="gifts-section" :class="{ 'is-revealed': isRevealed }">
    <header data-in="left">
      <h1>Gifts</h1>
      <button
        v-if="presents.length > 1"
        class="key px-cut"
        :disabled="opening.length > 0"
        @click="open(presents)"
      >
        Open all {{ presents.length }}
      </button>
    </header>

    <ul
      v-if="presents.length"
      ref="row"
      :key="attempt"
      class="row"
      :class="{ 'is-opening': opening.length }"
    >
      <li
        v-for="(gift, index) in presents"
        :key="gift.id"
        :style="{ '--i': index }"
      >
        <button
          class="present"
          :data-gift="gift.id"
          :aria-label="`Open ${gift.name}: ${summaryOf(gift)}`"
          :disabled="opening.length > 0"
          @click="open([gift])"
        >
          <span class="fall">
            <span class="hop">
              <span class="box">
                <i class="ground" />
                <img :src="paperOf(gift).box" alt="" />
                <i class="light" />
                <img :src="paperOf(gift).lid" alt="" class="lid" />
              </span>
            </span>
          </span>
          <span class="tag" data-in>
            <strong>{{ gift.name }}</strong>
            <span>{{ summaryOf(gift) }}</span>
            <small>{{ dayjs(gift.receivedAt).fromNow() }}</small>
          </span>
        </button>
      </li>
    </ul>
    <p v-else-if="error" class="empty" data-in>
      <strong>Your gifts couldn’t be loaded</strong>
      Try again in a moment.
    </p>
    <p v-else-if="gifts" class="empty" data-in>
      <strong>No gifts to open</strong>
      New ones will wait for you under the tree.
    </p>

    <section
      v-if="openedGifts.length"
      class="opened"
      data-in="right"
      aria-labelledby="opened-title"
    >
      <i class="px-frame px-cut" />
      <h2 id="opened-title">Opened gifts</h2>
      <TransitionGroup name="opened" tag="ul" class="scroll">
        <li v-for="gift in openedGifts" :key="gift.id">
          <img :src="paperOf(gift).box" alt="" />
          <span>
            <strong>{{ gift.name }}</strong>
            {{ summaryOf(gift) }}
          </span>
        </li>
      </TransitionGroup>
    </section>

    <Transition name="reveal">
      <div
        v-if="isRevealed"
        class="reveal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reveal-title"
        @keydown.esc.stop="collect"
      >
        <i class="rays" />
        <h2 id="reveal-title">
          {{
            opening.length > 1
              ? `${opening.length} gifts opened`
              : opening[0].name
          }}
        </h2>
        <p v-if="opening.length === 1 && opening[0].description">
          {{ opening[0].description }}
        </p>
        <ul
          ref="rewardList"
          class="rewards"
          :class="{ 'is-crowded': shown.length > 6 }"
          :style="{ '--pixel-scale': cardScale * scale }"
        >
          <li v-for="({ reward }, index) in shown" :key="index" class="reward">
            <template v-if="reward.kind === 'card'">
              <BlueprintCard
                v-bind="{ 'is-foil': reward.isFoil }"
                :blueprint="reward.card"
              />
              <strong v-if="reward.amount > 1" class="count">
                ×{{ reward.amount }}
              </strong>
            </template>
            <div v-else-if="reward.kind === 'deck'" class="deck">
              <CardBack />
              <CardBack />
              <BlueprintCard :blueprint="reward.cover" />
              <strong>{{ reward.name }}</strong>
            </div>
            <div v-else class="currency">
              <img
                :src="assets[CURRENCIES[reward.currency].icon].path"
                alt=""
              />
              <strong>{{ reward.amount }}</strong>
              {{ CURRENCIES[reward.currency].name }}
            </div>
          </li>
          <li v-if="hiddenCount" class="others">
            +{{ hiddenCount }} more cards
          </li>
        </ul>
        <button
          ref="collectButton"
          class="key px-cut"
          :disabled="isCollecting"
          @click="collect"
        >
          Collect
        </button>
      </div>
    </Transition>
  </main>
</template>

<style scoped lang="postcss">
/* over the Play button, under the top bar, where the currencies go */
.gifts-section.is-revealed {
  z-index: 25;
}
header {
  position: absolute;
  left: 3rem;
  top: 7.5rem;
  display: flex;
  align-items: center;
  gap: 2rem;
}
h1 {
  font-size: 3.4rem;
}
.key {
  height: 4.2rem;
  padding-inline: 1.8rem;
  font-size: 1.4rem;
  font-weight: 900;
  color: #2b1a05;
  background: linear-gradient(#ffeeb5, #eebb52 50%, #d6993a 52%, #e4ab49);
  transition: scale 0.45s var(--spring);
  &:not(:disabled):hover {
    scale: 1.06;
  }
  &:active {
    scale: 0.95;
  }
}

/* on the ground under the tree: see the camera of this page in ClientScene.vue */
.row {
  position: absolute;
  left: 2rem;
  /* the opened gifts */
  right: 31rem;
  top: calc(74dvh - 17rem);
  display: flex;
  justify-content: center;
  padding: 0;
  list-style: none;
  > li {
    flex: 0 1 20rem;
    min-width: 0;
  }
}
.fall {
  display: block;
  transform-origin: 50% 95%;
  animation: present-in 0.7s cubic-bezier(0.5, 0, 0.9, 0.6) backwards;
  animation-delay: calc(var(--i) * 110ms + 120ms);
}
/* they fall from the tree and land heavily */
@keyframes present-in {
  0% {
    translate: 0 -46rem;
  }
  55% {
    translate: 0;
    scale: 1;
    animation-timing-function: ease-out;
  }
  68% {
    scale: 1.14 0.8;
    animation-timing-function: ease-in-out;
  }
  84% {
    scale: 0.96 1.06;
  }
}
.present {
  display: grid;
  justify-items: center;
  width: 100%;
}
.hop {
  display: block;
  animation: hop 5.2s calc(var(--i) * 0.9s + 1.6s) infinite;
  .present:hover &,
  .is-opening & {
    animation: none;
  }
}
@keyframes hop {
  0%,
  10%,
  100% {
    transform: none;
  }
  2% {
    transform: scale(1.07, 0.9);
  }
  5% {
    transform: translateY(-1.6rem) rotate(-3deg);
  }
  8% {
    transform: scale(1.06, 0.93);
  }
}
.box {
  position: relative;
  display: block;
  width: 18rem;
  aspect-ratio: 1;
  transform-origin: 50% 95%;
  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    image-rendering: pixelated;
  }
}
.ground {
  position: absolute;
  left: 4%;
  right: 4%;
  bottom: -1%;
  height: 13%;
  border-radius: 50%;
  background: var(--ink);
  opacity: 0.5;
  filter: blur(0.4rem);
}
/* what comes out of the box when its lid is lifted */
.light {
  position: absolute;
  left: 9%;
  right: 9%;
  bottom: 56%;
  height: 62%;
  clip-path: polygon(0 0, 100% 0, 88% 100%, 12% 100%);
  background: linear-gradient(0deg, #fff6cf, #ffe28a99 30%, #ffe28a00);
  opacity: 0;
  scale: 1 0.2;
  transform-origin: 50% 100%;
  transition:
    opacity 0.2s,
    scale 0.5s var(--spring);
}
.lid {
  transform-origin: 90% 50%;
  transition:
    translate 0.5s var(--spring),
    rotate 0.5s var(--spring);
}
.present:is(:hover, :focus-visible) {
  .light {
    opacity: 0.9;
    scale: 1 0.55;
  }
  .lid {
    translate: 0 -9%;
    rotate: 7deg;
  }
}
.present .box.is-open .light {
  opacity: 1;
  scale: 1;
}
.tag {
  display: grid;
  justify-items: center;
  gap: 0.2rem;
  max-width: 18rem;
  margin-top: 0.8rem;
  animation-delay: calc(var(--i) * 110ms + 500ms);
  padding: 0.7rem 1rem 0.8rem;
  text-align: center;
  font-size: 1.1rem;
  line-height: 1.3;
  color: var(--soft);
  background: rgb(from var(--ink) r g b / 0.78);
  strong {
    font: 700 1.6rem/1.05 var(--display);
    color: var(--bone);
  }
  small {
    font-size: 1rem;
    color: var(--mute);
  }
  .is-opening & {
    opacity: 0;
    transition: opacity 0.2s;
  }
}
.empty {
  position: absolute;
  /* at the foot of the tree */
  left: 45%;
  top: 60dvh;
  width: max-content;
  margin-left: -13rem;
  padding: 1rem 1.6rem 1.2rem;
  text-align: center;
  font-size: 1.25rem;
  background: rgb(from var(--ink) r g b / 0.78);
  strong {
    display: block;
    font: 700 2.4rem/1.2 var(--display);
  }
}

.opened {
  --frame-line: linear-gradient(#f0d29a99, #a9794b99);
  position: absolute;
  right: 3rem;
  top: 7.5rem;
  width: 27rem;
  max-height: calc(100dvh - 7.5rem - 14.5rem);
  isolation: isolate;
  display: flex;
  flex-direction: column;
  h2 {
    padding: 1.2rem 1.5rem 0.7rem;
    font-size: 1.9rem;
  }
  ul {
    position: relative;
    min-height: 0;
    margin: 0 0.4rem 0.9rem;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    padding: 0.4rem 1.1rem;
    font-size: 1.05rem;
    line-height: 1.3;
    color: var(--soft);
  }
  img {
    flex: none;
    width: 4rem;
    /* the space of the missing lid */
    height: 2.8rem;
    object-fit: cover;
    object-position: 0 100%;
    image-rendering: pixelated;
  }
  strong {
    display: block;
    font-size: 1.15rem;
    color: var(--bone);
  }
}
.opened-enter-active,
.opened-move {
  transition:
    translate 0.6s var(--spring),
    transform 0.6s var(--spring),
    opacity 0.2s;
}
.opened-enter-from {
  translate: 4rem 0;
  opacity: 0;
}

.reveal {
  position: absolute;
  inset: 0;
  z-index: 25;
  overflow: hidden;
  display: grid;
  align-content: center;
  justify-items: center;
  padding: 6rem 3rem 2rem;
  text-align: center;
  background: radial-gradient(
    rgb(from var(--surface) r g b / 0.85),
    rgb(from var(--ink) r g b / 0.95) 75%
  );
  h2 {
    font-size: 3.4rem;
  }
  p {
    margin-top: 0.6rem;
    font-size: 1.3rem;
    color: var(--soft);
  }
  .key {
    min-width: 15rem;
    text-align: center;
  }
}
.rays {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 90rem;
  height: 90rem;
  margin: -45rem;
  background: repeating-conic-gradient(#ffe28a2e 0 9deg, #ffe28a00 9deg 24deg);
  mask: radial-gradient(closest-side, #000, #0000);
  animation: turn 40s linear infinite;
}
@keyframes turn {
  to {
    rotate: 1turn;
  }
}
.rewards {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 2rem;
  padding: 0;
  margin-block: 2.8rem;
  list-style: none;
  > li {
    position: relative;
  }
}
.rewards.is-crowded {
  max-width: 90rem;
  gap: 1.4rem;
}
.others {
  padding-inline: 1rem;
  font: 700 2rem/1 var(--display);
  color: var(--gold);
}
.count {
  position: absolute;
  right: -0.6rem;
  bottom: -0.8rem;
  z-index: 1;
  padding: 0.3rem 0.8rem;
  font: 900 1.9rem/1 var(--display);
  color: var(--ink);
  background: var(--gold);
}
.currency {
  display: grid;
  justify-items: center;
  min-width: 13rem;
  font-size: 1.3rem;
  color: var(--gold);
  img {
    height: 9rem;
    image-rendering: pixelated;
    filter: drop-shadow(0 0 1.6rem #ffe28a80);
    animation: bob 3s ease-in-out infinite;
  }
  strong {
    margin-top: 0.8rem;
    font: 900 4rem/1 var(--display);
    color: var(--bone);
  }
}
@keyframes bob {
  50% {
    transform: translateY(-0.7rem);
  }
}
.deck {
  position: relative;
  margin-inline: 2.5rem;
  .card-back {
    position: absolute;
    top: 0;
    transform-origin: 50% 90%;
    rotate: -9deg;
    + .card-back {
      rotate: 9deg;
    }
  }
  strong {
    position: absolute;
    left: 50%;
    bottom: -1.4rem;
    width: max-content;
    translate: -50%;
    z-index: 1;
    padding: 0.5rem 1.1rem 0.6rem;
    font: 700 1.6rem/1 var(--display);
    color: var(--ink);
    background: var(--gold);
  }
}
.reveal-enter-active,
.reveal-leave-active {
  transition: opacity 0.25s;
}
.reveal-enter-from,
.reveal-leave-to {
  opacity: 0;
}

.is-compact {
  header {
    top: 6.6rem;
  }
  h1 {
    font-size: 2.6rem;
  }
  .row {
    top: calc(74dvh - 13rem);
  }
  .box {
    width: 13rem;
  }
  .tag {
    margin-top: 0.2rem;
    padding: 0.5rem 0.7rem;
  }
  .reveal h2 {
    font-size: 2.6rem;
  }
  .rewards {
    gap: 1.2rem;
    margin-block: 1.4rem;
  }
}
</style>
