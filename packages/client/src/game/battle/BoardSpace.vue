<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { sprites } from '@/assets';
import SmallCard from '@/card/components/SmallCard.vue';
import BoardCardKeywordFX from '../components/BoardCard/BoardCardKeywordFX.vue';
import AbilityGem from './AbilityGem.vue';
import { faceOnBoard, type BattleSpace, type CardFace } from './battle';
import { DISSOLVE_FRAMES, DISSOLVE_MARGIN } from './dissolve';
import FxSprite from './FxSprite.vue';
import ReasonBubble from './ReasonBubble.vue';
import StatChip from './StatChip.vue';
import { useAbilities } from './useAbilities';
import { useBattleFx } from './useBattleFx';
import { useBattleStage } from './useBattleStage';
import { useDetailsOf } from './useCardDetails';
import { useCardPlay } from './useCardPlay';
import { useImpacts } from './useImpacts';
import { useSpotlight } from './useSpotlight';
import { useTargeting } from './useTargeting';
import { useUnitMotion } from './useUnitMotion';
import { useUnitOrders } from './useUnitOrders';

/** A space of the board and the minion or the artifact on it. */
const {
  space,
  scale,
  isMine = false
} = defineProps<{
  space: BattleSpace;
  scale: number;
  /** what is on it is the player's, who can use it */
  isMine?: boolean;
}>();

const { unit: px, isPhone } = useBattleStage();
const occupant = computed(() => space.occupant);
const details = useDetailsOf(
  computed(
    () =>
      occupant.value && {
        face: faceOnBoard(occupant.value),
        spaceId: space.id,
        modifiers: occupant.value.modifiers,
        isUsable: isPhone.value && abilities.value.length > 0
      }
  )
);

const { abilitiesOf, use, refusal: abilityRefusal } = useAbilities();
const abilities = computed(() => (isMine ? abilitiesOf(space.id) : []));
const play = useCardPlay();
const orders = useUnitOrders();
const { isMoving } = useUnitMotion();
const targeting = useTargeting();
const { arrows: shownArrows } = useSpotlight();
/** what the opponent does, with it or to it */
const isActor = computed(() => shownArrows.value?.from === space.id);
const isHit = computed(
  () =>
    shownArrows.value?.color === 'attack' &&
    shownArrows.value.to.includes(space.id)
);
const targetState = computed(() => targeting.stateOf(space.id));
const isAsking = computed(() => targeting.current.value?.sourceId === space.id);
const order = computed(() => orders.orderAt(space.id));
const isAimed = computed(() => orders.isAimed(space.id));
const dropState = computed(() => {
  if (targetState.value) return targetState.value;
  if (order.value === 'move') return isAimed.value ? 'aimed' : 'possible';
  return play.dropState(space.id);
});
const onPointerDown = (event: PointerEvent) => {
  if (isMine && !targeting.current.value) orders.onPointerDown(event, space);
};
/** With the keyboard: a pointer picks targets by itself. */
const onClick = (event: MouseEvent) => {
  if (!event.detail && targeting.pick(space.id)) event.stopPropagation();
};
const refusal = computed(
  () =>
    [abilityRefusal.value, orders.refusal.value].find(
      reason => reason?.id === space.id
    ) ?? null
);
const isAside = computed(() => {
  if (!occupant.value || dropState.value || isAsking.value) return false;
  return play.isAimingAtUnits.value || !!targeting.current.value;
});
const keywords = computed(() => occupant.value?.keywords);
/** so that cards with the same keyword don't move as one */
const keywordPhase = Math.random();
/** its numbers are drawn apart from it */
const smallCardOf = ({ id, face }: { id: string; face: CardFace }) => ({
  id,
  kind: face.kind,
  art: face.art
});
const { impactOn, poseOf, endPose } = useImpacts();
const impact = computed(() => impactOn(space.id));
const pose = computed(() => occupant.value && poseOf(occupant.value.id));
const onPoseEnd = () => {
  if (occupant.value && pose.value) endPose(occupant.value.id);
};

// --- what a unit goes through
const fx = useBattleFx();
const unitElement = useTemplateRef<HTMLElement>('unit');
const EFFECTS = {
  attack: { sheet: 'fx/collision', animation: 'collisionsparks', size: 1.4 },
  heal: { sheet: 'fx/fx_heal', animation: 'default', size: 1.5 }
};
const effect = computed(() => {
  if (impact.value?.kind === 'heal') return EFFECTS.heal;
  // one clash per attack: on the unit it's aimed at
  return impact.value?.push ? EFFECTS.attack : null;
});
const recoil = (damage: number, push?: { x: number; y: number }) => {
  const far = (6 + Math.min(damage, 6) * 2.2) * scale * px.value;
  const [x, y] = push ? [push.x * far, push.y * far] : [far * 0.5, 0];
  const turn = push ? push.x * 7 : 3;
  fx.animate(
    unitElement.value,
    // from wherever it is: it may have stepped up to strike back
    [
      {
        transform: `translate(${x}px, ${y}px) rotate(${turn}deg)`,
        offset: 0.18
      },
      {
        transform: `translate(${-x * 0.3}px, ${-y * 0.3}px) rotate(${-turn * 0.5}deg)`,
        offset: 0.5
      },
      { transform: 'none' }
    ],
    { duration: 420, easing: 'ease-out' }
  );
};
watch(
  impact,
  now => {
    if (!now) return;
    if (now.damage !== undefined) {
      fx.animate(
        unitElement.value,
        [
          { filter: 'brightness(2.1) saturate(0.7)' },
          { filter: 'brightness(1.7) saturate(0.8)', offset: 0.35 },
          { filter: 'brightness(1) saturate(1)' }
        ],
        { duration: 260 }
      );
      // the one who strikes is already on its way back
      if (now.push || now.kind === 'spell') recoil(now.damage, now.push);
    } else if (now.kind === 'heal' || now.kind === 'boost') {
      fx.animate(
        unitElement.value,
        [
          { transform: 'none', filter: 'brightness(1)' },
          {
            transform: 'translateY(-9%) scale(1.09)',
            filter: 'brightness(1.7)',
            offset: 0.35
          },
          { transform: 'none', filter: 'brightness(1)' }
        ],
        { duration: 460, easing: 'ease-out' }
      );
    }
  },
  { flush: 'post' }
);
</script>

<template>
  <div
    :id="`board-space-${space.id}`"
    class="space"
    :class="[
      dropState,
      {
        // not before the end of what exhausts it
        'is-exhausted': occupant?.isExhausted && pose !== 'attack',
        'is-aside': isAside,
        'is-held':
          isAsking || isActor || orders.held.value?.spaceId === space.id,
        'is-foe': order === 'attack' || isHit,
        'is-struck': (order === 'attack' && isAimed) || isHit
      }
    ]"
    :style="{
      '--s': `${scale * px}px`,
      '--margin-x': DISSOLVE_MARGIN.x,
      '--margin-top': DISSOLVE_MARGIN.top,
      '--margin-bottom': DISSOLVE_MARGIN.bottom,
      '--frames': DISSOLVE_FRAMES
    }"
    :data-drop="space.id"
    v-on="details"
  >
    <i class="mark" />
    <Transition :name="isMoving ? 'moved' : 'unit'">
      <button
        v-if="occupant"
        :id="occupant.id"
        :key="occupant.id"
        ref="unit"
        class="unit"
        :class="{
          'is-refused': refusal,
          'is-stealthed': keywords?.stealth,
          'is-ephemeral': keywords?.ephemeral,
          'is-stunned': keywords?.stunned,
          'has-abilities': abilities.length
        }"
        :aria-label="occupant.face.name"
        @pointerdown="onPointerDown"
        @dragstart.prevent
        @contextmenu.prevent
        @click="onClick"
      >
        <BoardCardKeywordFX
          v-if="keywords"
          :style="{ '--pixel-scale': scale * px }"
          :keywords="keywords"
          layer="back"
          :phase="keywordPhase"
        />
        <SmallCard
          :style="{ '--pixel-scale': scale * px }"
          :card="smallCardOf(occupant)"
          :is-foil="occupant.face.isFoil"
          :card-skin-id="occupant.face.skinId"
          :is-foil-dormant="occupant.isExhausted"
          :sprite="sprites[occupant.face.art.sprite] ?? null"
          :sprite-scale="1.5"
          :animation-sequence="pose ? [pose] : undefined"
          :repeat-animation="!pose"
          @art-sequence-end="onPoseEnd"
        >
          <template v-if="keywords" #behind-art>
            <BoardCardKeywordFX
              :keywords="keywords"
              layer="behind-art"
              :phase="keywordPhase"
            />
          </template>
        </SmallCard>
        <BoardCardKeywordFX
          v-if="keywords"
          :style="{ '--pixel-scale': scale * px }"
          :keywords="keywords"
          layer="front"
          :phase="keywordPhase"
        />
        <StatChip
          v-if="occupant.kind === 'ARTIFACT'"
          stat="durability"
          :value="occupant.durability"
          :base="occupant.baseDurability"
          :scale="scale * 1.15"
        />
        <template v-else>
          <StatChip
            stat="commandment"
            :value="occupant.commandment"
            :base="occupant.baseCommandment"
            :scale="scale * 1.15"
          />
          <StatChip
            stat="atk"
            :value="occupant.atk"
            :base="occupant.baseAtk"
            :scale="scale * 1.15"
          />
          <StatChip
            stat="hp"
            :value="occupant.hp"
            :base="
              occupant.hp > occupant.baseMaxHp
                ? occupant.baseMaxHp
                : Math.max(occupant.maxHp, occupant.baseMaxHp)
            "
            :scale="scale * 1.15"
          />
          <span v-if="occupant.hasMovedThisTurn" class="moved">
            <Icon icon="mdi:shoe-print" />
          </span>
        </template>
      </button>
    </Transition>
    <div v-if="abilities.length" class="abilities">
      <AbilityGem
        v-for="ability in abilities"
        :key="ability.id"
        :ability="ability"
        :scale="scale"
        @use="use(space.id, ability.id)"
      />
    </div>
    <template v-if="impact">
      <i
        v-if="impact.damage === undefined && impact.kind !== 'spell'"
        :key="`ring-${impact.key}`"
        class="ring"
        :class="impact.kind"
      />
      <i
        v-if="impact.kind === 'spell'"
        :key="`glow-${impact.key}`"
        class="glow"
      />
      <FxSprite
        v-if="effect"
        :key="`effect-${impact.key}`"
        class="effect"
        :sheet="effect.sheet"
        :animation="effect.animation"
        :pixel="effect.size * scale * px"
      />
      <b
        v-if="impact.damage !== undefined || impact.heal"
        :key="`number-${impact.key}`"
        class="number"
        :class="{ 'is-heal': impact.heal }"
        :style="{
          '--weight': Math.min(1.35, 0.9 + (impact.damage ?? 0) * 0.06)
        }"
      >
        {{ impact.heal ? `+${impact.heal}` : impact.damage && -impact.damage }}
      </b>
    </template>
    <ReasonBubble v-if="isMine" class="reason" :refusal="refusal" />
  </div>
</template>

<style scoped lang="postcss">
.space {
  position: relative;
  flex: none;
  width: calc(var(--s) * 97);
  height: calc(var(--s) * 81);
}
.unit {
  position: absolute;
  inset: 0;
  padding: 0;
  transition:
    scale 0.18s var(--spring),
    rotate 0.3s var(--ease-2),
    translate 0.3s var(--ease-2),
    filter 0.3s;
  &:hover {
    z-index: 901;
    translate: 0 calc(var(--s) * -3);
    filter: brightness(1.12);
  }
  /* a finger on it drags it or reads it, and never moves the page */
  touch-action: none;
  user-select: none;
  -webkit-touch-callout: none;
  &.is-refused {
    animation: refuse 0.32s ease;
  }
}
@keyframes refuse {
  20%,
  60% {
    transform: translateX(-4%);
  }
  40%,
  80% {
    transform: translateX(4%);
  }
}
.reason {
  z-index: 905;
  bottom: calc(100% + var(--s) * 6);
}

.mark {
  position: absolute;
  inset: 0;
  background: url('@/assets/ui/board-small-card-slot.png') center / 100% 100%
    no-repeat;
  opacity: 0.55;
}
.small-card {
  filter: drop-shadow(0 calc(var(--s) * 4) calc(var(--s) * 3) #0d0a1199);
  transition: rotate 0.35s var(--spring);
  &:deep(.art) {
    transition: filter 0.35s ease;
  }
  .is-stealthed &:deep(.art) {
    opacity: 0.8;
  }
  .is-ephemeral &:deep(.art) {
    opacity: 0.6;
  }
  .is-stunned &:deep(.art) {
    filter: saturate(55%) brightness(65%);
  }
  .is-exhausted & {
    rotate: 4deg;
    &:deep(.art) {
      filter: grayscale(85%) brightness(50%);
    }
  }
}
.unit > .keyword-fx {
  transition: rotate 0.35s var(--spring);
  .is-exhausted & {
    rotate: 4deg;
  }
}
/* the abilities are in the same corner */
.has-abilities > .keyword-fx:deep(.emblems) {
  top: calc(var(--s) * 24);
}

/* --- while a card or a unit is dragged */
.possible > .mark {
  background-image: url('@/assets/ui/board-small-card-slot-targetable.png');
  image-rendering: pixelated;
  opacity: 1;
  filter: drop-shadow(0 0 calc(var(--s) * 7) #7df3ff);
}
.aimed > .mark,
.picked > .mark {
  background-image: url('@/assets/ui/board-small-card-slot-targetable.png');
  image-rendering: pixelated;
  opacity: 1;
  scale: 1.1;
  filter: drop-shadow(0 0 calc(var(--s) * 9) #ffd873) brightness(1.3);
}
.possible > .unit {
  filter: drop-shadow(0 0 calc(var(--s) * 2) #7df3ff)
    drop-shadow(0 0 calc(var(--s) * 6) #7df3ff);
}
.aimed > .unit,
.picked > .unit {
  scale: 1.1;
  z-index: 901;
  filter: drop-shadow(0 0 calc(var(--s) * 2) #ffe9ad)
    drop-shadow(0 0 calc(var(--s) * 9) #ffc65c);
}
.is-aside > .unit {
  filter: brightness(0.5) saturate(0.6);
}
/* the unit that is dragged stays in its place: an arrow goes from it to the pointer */
.is-held > .unit {
  z-index: 901;
  translate: 0 calc(var(--s) * -8);
  scale: 1.07;
  filter: drop-shadow(0 0 calc(var(--s) * 2) #a9c8ff)
    drop-shadow(0 0 calc(var(--s) * 10) #3f86ff)
    drop-shadow(0 calc(var(--s) * 9) calc(var(--s) * 5) #0d0a11b3);
}
.is-foe > .mark {
  background-image: url('@/assets/ui/board-small-card-slot-in-aoe.png');
  image-rendering: pixelated;
  opacity: 1;
}
.is-foe > .unit {
  translate: 0 calc(var(--s) * -8);
  filter: drop-shadow(0 0 calc(var(--s) * 2) #ff8a8a)
    drop-shadow(0 0 calc(var(--s) * 9) #ff2f2f)
    drop-shadow(0 calc(var(--s) * 9) calc(var(--s) * 5) #0d0a11b3);
}
.is-struck > .unit {
  z-index: 901;
  scale: 1.12;
  filter: drop-shadow(0 0 calc(var(--s) * 3) #ffc4c4)
    drop-shadow(0 0 calc(var(--s) * 15) #ff2f2f) brightness(1.15);
}

/* --- when it gets a card */
/* the unit is already on its way to its other space */
.moved-leave-active {
  display: none;
}
/* it falls on the board: what it does there is in useImpacts, that knows when it touches it */
.unit-enter-active {
  z-index: 903;
  animation: land 0.46s;
}
@keyframes land {
  from {
    opacity: 0;
    transform: translateY(-42%) scale(1.65);
    animation-timing-function: cubic-bezier(0.6, 0, 0.9, 0.5);
  }
  20% {
    opacity: 1;
  }
  37% {
    transform: scale(1.12, 0.84);
    animation-timing-function: ease-out;
  }
  62% {
    transform: translateY(-5%) scale(0.98, 1.05);
    animation-timing-function: ease-in-out;
  }
  to {
    transform: none;
  }
}
/* it burns away. The box is larger, for the art that comes out of the card to burn with it */
.unit-leave-active {
  pointer-events: none;
  inset: calc(var(--s) * var(--margin-top) * -1)
    calc(var(--s) * var(--margin-x) * -1)
    calc(var(--s) * var(--margin-bottom) * -1);
  padding: calc(var(--s) * var(--margin-top)) calc(var(--s) * var(--margin-x))
    calc(var(--s) * var(--margin-bottom));
  mask-image: var(--dissolve);
  mask-size: calc(100% * var(--frames)) 100%;
  mask-repeat: no-repeat;
  animation: dissolve 0.72s steps(calc(var(--frames) - 1)) forwards;
  .chip,
  .moved,
  > .keyword-fx {
    display: none;
  }
  &::after {
    content: '';
    position: absolute;
    z-index: 904;
    inset: 0;
    background: var(--embers) 0 0 / calc(100% * var(--frames)) 100% no-repeat;
    animation: embers 0.72s steps(calc(var(--frames) - 1)) forwards;
  }
}
@keyframes dissolve {
  from {
    mask-position: 0 0;
  }
  to {
    mask-position: 100% 0;
  }
}
@keyframes embers {
  from {
    background-position: 0 0;
  }
  to {
    background-position: 100% 0;
  }
}
.ring {
  position: absolute;
  inset: calc(var(--s) * -6);
  border: calc(var(--s) * 4) solid var(--ring, #ffe9ad);
  pointer-events: none;
  opacity: 0;
  animation: ring 0.42s var(--ease-out-3);
  &.heal {
    --ring: #9dff9b;
  }
  &.boost {
    --ring: #a5f3ff;
  }
}
@keyframes ring {
  from {
    opacity: 0.95;
    transform: scale(0.85);
  }
  to {
    opacity: 0;
    transform: scale(1.4);
  }
}
.effect {
  z-index: 904;
}
/* the heat of a spell that hits */
.glow {
  position: absolute;
  z-index: 903;
  inset: calc(var(--s) * -34);
  background: radial-gradient(
    closest-side,
    #ffb45ccc,
    #ff5a1f80 42%,
    #ff2a0000
  );
  mix-blend-mode: screen;
  pointer-events: none;
  opacity: 0;
  animation: glow 0.5s ease-out;
}
@keyframes glow {
  from {
    opacity: 1;
    transform: scale(0.6);
  }
  to {
    opacity: 0;
  }
}
.number {
  position: absolute;
  z-index: 905;
  inset: 0;
  display: grid;
  place-items: center;
  /* only dark enough behind it for the art not to get in the way */
  background: radial-gradient(closest-side, #0d0a11b8, #0d0a1100 78%);
  font:
    900 calc(var(--s) * 38 * var(--weight)) / 1 'Lato',
    sans-serif;
  letter-spacing: -0.03em;
  color: #ee5245;
  -webkit-text-stroke: calc(var(--s) * 5) #17080b;
  paint-order: stroke fill;
  pointer-events: none;
  opacity: 0;
  animation: number 0.95s;
  &.is-heal {
    color: #a8f5a2;
    -webkit-text-stroke-color: #08170d;
  }
}
@keyframes number {
  from {
    opacity: 0;
    transform: scale(1.35);
    animation-timing-function: cubic-bezier(0.2, 0.8, 0.3, 1);
  }
  14%,
  62% {
    opacity: 1;
    transform: none;
    animation-timing-function: ease-in;
  }
  to {
    opacity: 0;
    transform: translateY(-16%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .unit-enter-active,
  .unit-leave-active,
  .ring,
  .glow {
    animation: none;
  }
}

/* --- numbers: over every unit, not only over their own */
.chip {
  position: absolute;
  z-index: 900;
}
.atk {
  left: 0;
  bottom: 0;
}
.hp {
  right: 0;
  bottom: 0;
}
.durability {
  right: 0;
  bottom: 0;
}
.commandment {
  right: 0;
  top: 0;
}
.abilities {
  position: absolute;
  z-index: 902;
  left: calc(var(--s) * -3);
  top: calc(var(--s) * -3);
  display: flex;
  gap: calc(var(--s) * 2);
  /* the gaps are still the card */
  pointer-events: none;
}
.moved {
  position: absolute;
  z-index: 900;
  left: 50%;
  bottom: calc(var(--s) * 1);
  translate: -50% 0;
  display: grid;
  place-items: center;
  width: calc(var(--s) * 19);
  aspect-ratio: 1;
  border-radius: 50%;
  font-size: calc(var(--s) * 13);
  color: #ffb3bd;
  background: #2c0d18e6;
  box-shadow: 0 0 0 calc(var(--s) * 1.2) #c8485e;
}
</style>
