<script setup lang="ts">
import AimArrows from './AimArrows.vue';
import BoardSideFloor from './BoardSideFloor.vue';
import BattleLights from './BattleLights.vue';
import BattleParticles from './BattleParticles.vue';
import BattleVfx from './BattleVfx.vue';
import BoardSpace from './BoardSpace.vue';
import CardDetails from './CardDetails.vue';
import ChoiceWindow from './ChoiceWindow.vue';
import FieldEffects from './FieldEffects.vue';
import GroundCanvas from './GroundCanvas.vue';
import GroundMotes from './GroundMotes.vue';
import HandFan from './HandFan.vue';
import { secretId, type Battle, type BattleSide } from './battle';
import LocationSeal from './LocationSeal.vue';
import LogPanel from './LogPanel.vue';
import { MOODS, type BoardSkin } from './looks';
import ManaReserve from './ManaReserve.vue';
import OpponentHand from './OpponentHand.vue';
import PileWindow from './PileWindow.vue';
import PlayerPlate from './PlayerPlate.vue';
import RecentActions from './RecentActions.vue';
import ScoringStar from './ScoringStar.vue';
import SecretMark from './SecretMark.vue';
import SideButtons from './SideButtons.vue';
import Spotlight from './Spotlight.vue';
import TargetPrompt from './TargetPrompt.vue';
import TurnBanner from './TurnBanner.vue';
import TurnColumn from './TurnColumn.vue';
import { CARD_KINDS } from '@game/engine/src/card/card.enums';
import { isDefined } from '@game/shared';
import { useScreenShakeTarget } from '@/game/composables/useScreenShake';
import { makeDissolve } from './dissolve';
import { useBattleStage } from './useBattleStage';
import { useCardDetails } from './useCardDetails';
import { BOARD, useCardPlay } from './useCardPlay';
import { useHiddenParts } from './useHiddenParts';
import { useTargeting } from './useTargeting';
import { useUnitOrders } from './useUnitOrders';
import WaitingCard from './WaitingCard.vue';

/**
 * Each player has a half of the table, and the battlefields are set between the two.
 * It only shows the game: what the player does goes through the services that its parent provides.
 */
const { battle, skins } = defineProps<{
  battle: Battle;
  skins: Record<BattleSide, BoardSkin>;
}>();
const emit = defineEmits<{ menu: [] }>();
defineSlots<{
  /** instead of the button that ends the player's action */
  turn?: () => any;
  /** over everything else */
  over?: () => any;
}>();

const SIDES = ['theirs', 'mine'] as const;
const { isPhone } = useBattleStage();
// what happens shakes the ground and what is on it, but not what the player holds
useScreenShakeTarget(useTemplateRef<HTMLElement>('world'));
const dissolve = makeDissolve();
const details = useCardDetails();
const targeting = useTargeting();
const { aimedCost, dropState, dragged } = useCardPlay();
const { held } = useUnitOrders();
const isSettingSecret = computed(
  () => dragged.value?.face.kind === CARD_KINDS.SECRET
);
/** what the player is about to pay */
const cost = computed(
  () => aimedCost.value || targeting.current.value?.cost || 0
);
/** what has to be kept for the secrets that are set */
const owed = computed(() =>
  battle.fields.reduce((sum, { secret }) => sum + (secret.mine?.owed ?? 0), 0)
);
// they would be in the way
watch([dragged, held], ([card, minion]) => {
  if (card || minion) details.close();
});
const size = computed(() =>
  isPhone.value
    ? {
        card: 0.74,
        secret: 0.37,
        seal: 0.62,
        pixel: 1.5,
        hand: {
          scale: 1.05,
          width: 524,
          visible: 160,
          lowered: 13,
          dragScale: 0.62,
          readScale: 1.7,
          // clear of the finger, that is on the hand
          readAt: 71,
          isTuckable: true
        },
        theirHand: { scale: 0.34, width: 76, visible: 50, angle: 6 }
      }
    : {
        card: 1.68,
        secret: 0.86,
        seal: 1.4,
        pixel: 3,
        hand: {
          scale: 1.6,
          width: 1240,
          visible: 244,
          lowered: 120,
          dragScale: 1.05,
          readScale: 2.55,
          readAt: 6,
          isTuckable: false
        },
        theirHand: { scale: 0.9, width: 800, visible: 32 }
      }
);
/** in the first missions of the tutorial */
const isSingle = computed(() => battle.fields.length === 1);
const mine = computed(() => battle.players.mine);
const theirs = computed(() => battle.players.theirs);
const isTheirHandShown = computed(
  () => !!theirs.value.shownHand?.some(isDefined)
);
const hidden = useHiddenParts();
/** the ground of the player who can't act is in the dark, but nothing that is on it */
const isDark = (side: BattleSide) =>
  !hidden.value.has('initiative') && (side === 'mine') !== battle.hasInitiative;
</script>

<template>
  <div
    class="layout-table"
    :class="{ 'is-single': isSingle }"
    :style="{
      '--card': size.card,
      '--dissolve': dissolve.mask,
      '--embers': dissolve.embers
    }"
  >
    <div ref="world" class="world">
      <BoardSideFloor
        class="half is-theirs"
        side="theirs"
        :skin="skins.theirs"
        :is-active="!isDark('theirs')"
        :pixel="size.pixel"
      />
      <BoardSideFloor
        class="half is-mine"
        side="mine"
        :skin="skins.mine"
        :is-active="!isDark('mine')"
        :pixel="size.pixel"
      />
      <i class="seam" />

      <OpponentHand
        class="their-hand"
        :count="theirs.handSize"
        :shown="theirs.shownHand"
        v-bind="size.theirHand"
        :width="isTheirHandShown && isPhone ? 122 : size.theirHand.width"
        :class="{ 'is-revealed': isTheirHandShown }"
      />

      <div id="board" class="board">
        <div class="rank">
          <BoardSpace
            v-for="space in theirs.base"
            :key="space.id"
            :space="space"
            :scale="size.card"
          />
        </div>
        <div class="fields">
          <div class="funds part" :class="{ 'is-hidden': hidden.has('funds') }">
            <ManaReserve
              v-for="player in [theirs, mine]"
              :key="player.id"
              :player="player"
              :cost="player.side === 'mine' ? cost : 0"
              :owed="player.side === 'mine' ? owed : 0"
            />
          </div>
          <TurnColumn v-if="!isPhone" class="middle" :battle="battle">
            <template v-if="$slots.turn" #turn><slot name="turn" /></template>
          </TurnColumn>
          <section
            v-for="field in battle.fields"
            :key="field.id"
            class="field"
            :class="[
              `is-${field.id}`,
              targeting.stateOf(field.id) ?? dropState(field.id)
            ]"
            :data-drop="field.id"
            :style="{ '--glow': MOODS[field.mood].glow }"
            :aria-label="field.location.name"
          >
            <div class="land px-cut">
              <!-- it changes with the Location -->
              <Transition name="ground">
                <div :key="field.mood" class="mood">
                  <GroundCanvas
                    :ground="MOODS[field.mood].ground"
                    :pixel="size.pixel"
                    :seed="field.id === 'left' ? 4 : 11"
                  />
                  <GroundMotes
                    :motes="MOODS[field.mood].motes"
                    :pixel="size.pixel"
                  />
                </div>
              </Transition>
              <FieldEffects :effects="field.effects" :pixel="size.pixel" />
              <i
                v-for="side in SIDES"
                :key="side"
                class="dusk"
                :class="[side, { 'is-on': isDark(side) }]"
              />
            </div>
            <div v-for="side in SIDES" :key="side" class="rank" :class="side">
              <SecretMark
                class="secret"
                :data-secret="secretId(field, side)"
                :side="side"
                :secret="field.secret[side]"
                :scale="size.secret"
                :drop-state="
                  side === 'mine' && isSettingSecret
                    ? dropState(field.id)
                    : null
                "
              />
              <BoardSpace
                v-for="space in field.spaces[side]"
                :key="space.id"
                :space="space"
                :scale="size.card"
                :is-mine="side === 'mine'"
              />
            </div>
            <LocationSeal
              class="location"
              :field="field"
              :scale="size.seal"
              :player-ids="{ mine: mine.id, theirs: theirs.id }"
            />
          </section>
        </div>
        <div class="rank">
          <BoardSpace
            v-for="space in mine.base"
            :key="space.id"
            :space="space"
            :scale="size.card"
            is-mine
          />
        </div>
        <BattleVfx :scale="size.card" />
      </div>
      <BattleLights :scale="size.card" />
    </div>

    <aside class="rail is-left">
      <PlayerPlate
        v-for="player in [theirs, mine]"
        :key="player.id"
        class="part"
        :class="{ 'is-hidden': hidden.has('plates') }"
        :player="player"
        :skin="skins[player.side]"
        :shape="isPhone ? 'column' : 'row'"
        :has-passed="battle.passed === player.side"
      />
    </aside>
    <aside class="rail is-right">
      <div class="corner">
        <SideButtons @menu="emit('menu')" />
        <RecentActions
          v-if="!hidden.has('log')"
          :count="isPhone ? 3 : 6"
          :size="isPhone ? 25 : 60"
        />
      </div>
      <TurnColumn v-if="isPhone" :battle="battle">
        <template v-if="$slots.turn" #turn><slot name="turn" /></template>
      </TurnColumn>
    </aside>

    <!-- for a card that isn't aimed at anything -->
    <div class="everywhere" :class="dropState(BOARD)" :data-drop="BOARD">
      <b v-if="dropState(BOARD)" class="outlined">Release to cast</b>
    </div>
    <AimArrows />
    <WaitingCard />
    <HandFan :player="mine" v-bind="size.hand" />
    <TargetPrompt />
    <Spotlight />
    <ScoringStar
      :fields="battle.fields"
      :points="{
        mine: battle.players.mine.victoryPoints,
        theirs: battle.players.theirs.victoryPoints
      }"
    />
    <BattleParticles />
    <LogPanel />
    <PileWindow :players="battle.players" />
    <ChoiceWindow />
    <TurnBanner />
    <CardDetails />
    <slot name="over" />
  </div>
</template>

<style scoped lang="postcss">
/* for the light of a battlefield to change little by little */
@property --land-glow {
  syntax: '<color>';
  inherits: true;
  initial-value: transparent;
}

.layout-table {
  isolation: isolate;
  --gap: calc(var(--u) * 14);
  /* between a base and the battlefields */
  --base-gap: calc(var(--u) * 30);
  --pad: calc(var(--u) * 14);
  /* between the two rows of a battlefield: its location is there, clear of the units */
  --seam-height: calc(var(--u) * 142);
  --top: calc(var(--u) * 40);
  --rail: calc(var(--u) * 300);
  --edge: calc(var(--u) * 24);
  --seam-at: calc(
    var(--top) + var(--u) * var(--card) * 81 * 2 + var(--base-gap) +
      var(--pad) + var(--seam-height) / 2
  );
  position: absolute;
  inset: 0;
  .is-phone > & {
    --gap: calc(var(--u) * 4);
    --base-gap: calc(var(--u) * 16);
    --pad: calc(var(--u) * 3);
    --seam-height: calc(var(--u) * 74);
    /* the hand is out of the way: the board is right in the middle */
    --seam-at: 50%;
    --rail: calc(var(--u) * 86);
    --edge: calc(var(--u) * 5);
  }
}

.world {
  position: absolute;
  inset: 0;
  isolation: isolate;
}

/* --- the two halves: larger than the stage, for its edges to stay hidden when it shakes */
.half {
  --out: calc(var(--u) * -14);
  inset-inline: var(--out);
  &.is-theirs {
    top: var(--out);
    height: calc(var(--seam-at) - var(--out));
    --shade:
      radial-gradient(ellipse 66% 135% at 50% 100%, #0000 45%, #0d0a11b3),
      linear-gradient(#0d0a118c, #0000 55%);
    --light: radial-gradient(
      ellipse 70% 90% at 50% 0%,
      rgb(from var(--glow) r g b / 0.4),
      #0000
    );
  }
  &.is-mine {
    top: var(--seam-at);
    bottom: var(--out);
    --shade:
      radial-gradient(ellipse 62% 105% at 50% 10%, #0000 40%, #0d0a11cc),
      linear-gradient(#0d0a1126 40%, #0d0a11d9);
    --light: radial-gradient(
      ellipse 75% 70% at 50% 100%,
      rgb(from var(--glow) r g b / 0.34),
      #0000
    );
  }
}
.seam {
  position: absolute;
  inset-inline: 0;
  top: var(--seam-at);
  height: calc(var(--step) * 1.2);
  translate: 0 -50%;
  background: linear-gradient(var(--gold), var(--bronze) 60%, #4d3324);
  box-shadow: 0 0 calc(var(--u) * 12) #0d0a11;
}

/* --- the board */
.board {
  position: absolute;
  top: var(--top);
  left: 50%;
  translate: -50% 0;
  display: grid;
  justify-items: center;
  gap: var(--base-gap);
  .is-phone & {
    top: 50%;
    translate: -50% -50%;
  }
}
.rank {
  position: relative;
  display: flex;
  align-items: center;
  gap: calc(var(--gap) * 0.9);
}
.fields {
  position: relative;
  display: flex;
  gap: var(--gap);
  .is-phone & {
    gap: calc(var(--gap) * 1.6);
  }
}
.field {
  position: relative;
  display: grid;
  gap: var(--seam-height);
  padding: var(--pad) calc(var(--pad) * 1.4);
  /* secrets are on the outer side of both */
  &.is-right {
    order: 2;
    .secret {
      order: 1;
    }
  }
}
/* the style of the form fields has the same name, and would cover the ground */
.fields > .field {
  background: none;
  box-shadow: none;
}
/* what each player can spend, on their side of the line between the two halves */
.funds {
  position: absolute;
  right: calc(100% + var(--u) * 12);
  inset-block: 0;
  display: grid;
  grid-template-rows: 1fr 1fr;
  gap: calc(var(--u) * 24);
  .mana-reserve {
    --size: 0.74;
    align-self: start;
    &.theirs {
      align-self: end;
    }
  }
  .is-phone & {
    right: calc(100% + var(--u) * 9);
    gap: calc(var(--u) * 8);
    .mana-reserve {
      --size: 0.42;
    }
  }
}
.middle {
  order: 1;
  --star: 54;
  gap: calc(var(--u) * 34);
  /* the battlefield stays in the middle, with what players can spend on its other side */
  .is-single & {
    position: absolute;
    left: calc(100% + var(--u) * 28);
    inset-block: 0;
  }
}
.land {
  position: absolute;
  /* under the effects that are behind the units */
  z-index: -1;
  inset: 0;
  --step: calc(var(--u) * 6);
  --land-glow: var(--glow);
  transition: --land-glow 0.6s;
  background: var(--ink);
  .is-phone & {
    --step: calc(var(--u) * 3);
  }
  .dusk.theirs {
    bottom: 50%;
  }
  .dusk.mine {
    top: 50%;
  }
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(
      ellipse 60% 60% at 50% 50%,
      rgb(from var(--land-glow) r g b / 0.22),
      #0d0a1180
    );
    box-shadow:
      inset 0 0 0 calc(var(--step) * 0.6) var(--bronze),
      inset 0 0 0 calc(var(--step) * 1.1) #0d0a1199;
  }
}
.mood {
  position: absolute;
  inset: 0;
}
/* the new ground appears over the last one, that stays under it until then */
.ground-enter-active {
  transition: opacity 0.6s;
}
.ground-leave-active {
  transition: visibility 0.6s;
}
.ground-enter-from {
  opacity: 0;
}
.ground-leave-to {
  visibility: hidden;
}
/* a secret can be set there */
.field.possible .land::after {
  box-shadow:
    inset 0 0 0 calc(var(--step) * 0.6) #7df3ff,
    inset 0 0 calc(var(--u) * 26) #7df3ff80;
}
.field.aimed .land::after {
  box-shadow:
    inset 0 0 0 calc(var(--step) * 0.9) #ffe08a,
    inset 0 0 calc(var(--u) * 44) #ffc65ccc;
}
.location {
  position: absolute;
  inset-inline: 0;
  top: 50%;
  translate: 0 -50%;
  z-index: 2;
  pointer-events: none;
  &:deep(button) {
    pointer-events: auto;
  }
}

.everywhere {
  position: absolute;
  inset: 0 16% 24%;
  display: grid;
  place-items: center;
  pointer-events: none;
  font-size: calc(var(--u) * 34);
  opacity: 0;
  transition: opacity 0.2s;
  background: radial-gradient(closest-side, #ffc65c4d, #ffc65c00);
  &.possible {
    opacity: 0.6;
  }
  &.aimed {
    opacity: 1;
  }
  .is-phone & {
    inset: 0 12% 20%;
    font-size: calc(var(--u) * 18);
  }
}

/* --- around it */
.rail {
  position: absolute;
  /* under the buttons of a window without a title bar */
  inset-block: max(var(--edge), var(--window-bar-height) * 1.2) var(--edge);
  width: var(--rail);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  /* it's wider than what it holds, and over the edges of the battlefields */
  pointer-events: none;
  > * {
    pointer-events: auto;
  }
  &.is-left {
    left: calc(var(--safe-left) + var(--edge));
    align-items: start;
  }
  &.is-right {
    right: calc(var(--safe-right) + var(--edge));
    align-items: end;
  }
  .is-phone & {
    align-items: center;
  }
  .corner {
    display: grid;
    justify-items: end;
    gap: calc(var(--u) * 26);
    .recent-actions {
      flex-direction: column;
      gap: calc(var(--u) * 18);
    }
  }
  .is-phone & {
    .corner {
      gap: calc(var(--u) * 9);
      .recent-actions {
        flex-direction: row;
        gap: calc(var(--u) * 6);
      }
    }
    .plate {
      --avatar: 58;
      --name: 11;
      --count: 11;
    }
    .side-buttons {
      --size: 0.62;
    }
    /* across the line between the two halves, like on larger screens */
    .turn-column {
      position: absolute;
      top: 50%;
      translate: 0 -50%;
      --star: 20;
      gap: calc(var(--u) * 9);
      /* it's wider than the rail */
      &.is-wide {
        right: 0;
      }
    }
    .turn-column:deep(.turn) {
      --size: 0.4;
      --w: 204;
      --h: 128;
      --text: 62;
    }
  }
}
.their-hand {
  /* from behind their portrait, as mine is in the opposite corner */
  .is-phone & {
    left: calc(var(--safe-left) + var(--u) * 111);
    &.is-revealed {
      left: calc(var(--safe-left) + var(--u) * 134);
    }
  }
}
</style>
