<script setup lang="ts">
import {
  useGameUi,
  useMyPlayer,
  useOpponentPlayer
} from '@/game/composables/useGameClient';
import BoardSpace from '../BoardSpace/index.vue';
import BoardCard from '../BoardCard/index.vue';
import ScoreColumn from '../ScoreColumn.vue';
import type { PlayerClockState } from '@/game/composables/useGameSocket';
import Battlefield from '../Battlefield.vue';
import BattlefieldTremorFX from '../BattlefieldTremorFX.vue';
import InitiativeShade from '../InitiativeShade.vue';
import ReserveZone from '../ReserveZone.vue';

const { clocks } = defineProps<{
  clocks?: Record<string, PlayerClockState>;
}>();

const ui = useGameUi();
const myPlayer = useMyPlayer();
const opponent = useOpponentPlayer();
</script>

<template>
  <div class="minions-zone" :id="ui.DOMSelectors.boardInner.id">
    <BattlefieldTremorFX
      class="left-ground"
      :battlefield="myPlayer.leftBattlefield"
    />
    <BattlefieldTremorFX
      class="right-ground"
      :battlefield="myPlayer.rightBattlefield"
    />
    <InitiativeShade />

    <div class="left-location">
      <Battlefield :battlefield="myPlayer.leftBattlefield" />
    </div>
    <div class="right-location">
      <Battlefield :battlefield="myPlayer.rightBattlefield" />
    </div>

    <div class="opponent-base zone">
      <BoardSpace
        v-for="space in opponent.base"
        :key="space.id"
        :cell-id="space.id"
      />
    </div>
    <div class="opponent-battlefields">
      <div class="zone">
        <div class="secret-zone">
          <BoardCard
            v-if="opponent.leftBattlefield.secretCard"
            :card="opponent.leftBattlefield.secretCard"
          />
        </div>
        <BoardSpace
          v-for="space in opponent.leftBattlefield.spaces"
          :key="space.id"
          :cell-id="space.id"
        />
      </div>
      <div class="zone">
        <BoardSpace
          v-for="space in opponent.rightBattlefield.spaces"
          :key="space.id"
          :cell-id="space.id"
        />
        <div class="secret-zone">
          <BoardCard
            v-if="opponent.rightBattlefield.secretCard"
            :card="opponent.rightBattlefield.secretCard"
          />
        </div>
      </div>
    </div>
    <div class="my-battlefields">
      <div class="zone">
        <div class="secret-zone">
          <BoardCard
            v-if="myPlayer.leftBattlefield.secretCard"
            :card="myPlayer.leftBattlefield.secretCard"
          />
        </div>
        <BoardSpace
          v-for="space in myPlayer.leftBattlefield.spaces"
          :key="space.id"
          :cell-id="space.id"
        />
      </div>
      <div class="zone">
        <BoardSpace
          v-for="space in myPlayer.rightBattlefield.spaces"
          :key="space.id"
          :cell-id="space.id"
        />
        <div class="secret-zone">
          <BoardCard
            v-if="myPlayer.rightBattlefield.secretCard"
            :card="myPlayer.rightBattlefield.secretCard"
          />
        </div>
      </div>
    </div>
    <div class="my-base zone">
      <BoardSpace
        v-for="space in myPlayer.base"
        :key="space.id"
        :cell-id="space.id"
      />
    </div>
    <div class="right-side">
      <div class="flex gap-2">
        <div
          v-for="(clock, userId) of clocks"
          :key="userId"
          class="player-clocks"
          :class="{ penalized: clock.isPenalized }"
        >
          <div
            class="action-clock"
            :class="{
              active: clock.isActive,
              warning: clock.remaining < 15
            }"
            :style="{ '--max': clock.max, '--remaining': clock.remaining }"
            :data-count="clock.remaining"
            :data-label="clock.isPenalized ? 'hurry' : ''"
          ></div>
        </div>
      </div>
    </div>

    <div class="middle-side">
      <ScoreColumn />
    </div>

    <div class="my-reserve-zone">
      <ReserveZone :player="myPlayer" />
    </div>

    <div class="opponent-reserve-zone">
      <ReserveZone :player="opponent" />
    </div>
    <!--
    <PlayerLevel class="my-level" :player="myPlayer" />
    <PlayerLevel class="opponent-level" :player="opponent" /> -->
  </div>
</template>

<style scoped lang="postcss">
.minions-zone {
  width: 1348px;
  height: 548px;
  background: url(@/assets/ui/board-v2.png);
  background-size: cover;
  margin-inline: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  position: absolute;
  top: 52%;
  left: 50%;
  translate: -50% calc(-50% - 40px);
  transform-style: preserve-3d;
  .zone {
    transform-style: preserve-3d;
    height: 100px;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  @screen lt-lg {
    scale: 0.5;
    transform-origin: center;
  }
}

.left-ground {
  top: 114px;
  left: 98px;
}

.right-ground {
  top: 114px;
  left: 794px;
}

.left-location {
  position: absolute;
  top: 228px;
  left: 325px;
}

.right-location {
  position: absolute;
  top: 228px;
  right: 320px;
}

.action-clock {
  --color: #ffb270;
  aspect-ratio: 1;
  border: 2px solid #985e25;
  border-radius: 50%;
  position: relative;
  height: 80px;
  aspect-ratio: 1;
  --colored-angle: calc(360deg * (var(--remaining) / var(--max)));
  --transparent-angle: calc(360deg - var(--colored-angle));
  background: conic-gradient(
    transparent 0deg,
    transparent var(--transparent-angle),
    var(--color) calc(360deg * (var(--remaining) / var(--max))),
    var(--color) 360deg
  );

  &:not(.active) {
    opacity: 0.25;
  }
  &::before {
    content: attr(data-count);
    position: absolute;
    top: 50%;
    left: 50%;
    width: 75%;
    transform: translate(-50%, -50%);
    aspect-ratio: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: var(--font-size-5);
    color: var(--color);
    font-weight: var(--font-weight-5);
    background-color: black;
    border-radius: var(--radius-round);
  }

  &::after {
    content: attr(data-label);
    position: absolute;
    bottom: -0.5rem;
    left: 50%;
    transform: translateX(-50%);
    font-size: var(--font-size-00);
    font-weight: var(--font-weight-7);
    color: white;
    text-transform: uppercase;
    letter-spacing: 0.1ch;
    -webkit-text-stroke: 4px black;
    paint-order: stroke fill;
  }

  &.active.warning::after {
    animation: warning-pulse 1s infinite;
  }
}

.opponent-base {
  position: absolute;
  top: 10px;
  width: calc(
    var(--card-small-v3-width) * 6 + var(--size-4) * 5 - var(--size-3) * 2
  );
  left: 50%;
  translate: -50% 0;
}

.opponent-battlefields {
  position: absolute;
  top: 115px;
  display: flex;
  padding-inline: 102px;
  justify-content: space-between;
  width: 100%;

  .zone {
    width: 450px;
    padding-inline: 10px;
    position: relative;
    display: flex;
    justify-content: center;
    gap: var(--size-2);
  }
}

.my-battlefields {
  position: absolute;
  top: 325px;
  display: flex;
  padding-inline: 102px;
  justify-content: space-between;
  width: 100%;
  .zone {
    width: 450px;
    padding-inline: 10px;
    position: relative;
    display: flex;
    justify-content: center;
    gap: var(--size-2);
  }
}

.my-base {
  position: absolute;
  top: 430px;
  width: calc(
    var(--card-small-v3-width) * 6 + var(--size-4) * 5 - var(--size-3) * 2
  );
  left: 50%;
  translate: -50% 0;
}

.right-side {
  position: absolute;
  right: 0px;
  top: 150px;
}

.middle-side {
  position: absolute;
  top: 270px;
  left: 50%;
  height: 320px;
  translate: -50% -50%;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: var(--size-2);
  width: 212px;
}

/* under / above the reserve zones */
.my-level {
  position: absolute;
  bottom: -80px;
  left: -65px;
}
.opponent-level {
  position: absolute;
  top: -70px;
  left: -65px;
}

.my-reserve-zone {
  position: absolute;
  bottom: 10px;
  left: -40px;
}
.opponent-reserve-zone {
  position: absolute;
  top: 15px;
  left: -40px;
}

.secret-zone {
  width: var(--card-small-v3-width);
  height: var(--card-small-v3-height);
}
</style>
