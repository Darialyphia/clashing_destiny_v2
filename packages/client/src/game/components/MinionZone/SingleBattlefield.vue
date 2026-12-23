<script setup lang="ts">
import {
  useGameUi,
  useMyPlayer,
  useOpponentPlayer
} from '@/game/composables/useGameClient';
import BoardSpace from '../BoardSpace/index.vue';
import BoardCard from '../BoardCard/index.vue';
import ScoreColumn from '../ScoreColumn.vue';
import Battlefield from '../Battlefield.vue';
import BattlefieldTremorFX from '../BattlefieldTremorFX.vue';
import InitiativeShade from '../InitiativeShade.vue';
import ReserveZone from '../ReserveZone.vue';

const ui = useGameUi();
const myPlayer = useMyPlayer();
const opponent = useOpponentPlayer();
</script>

<template>
  <div
    class="minions-zone"
    :id="ui.DOMSelectors.boardInner.id"
    :class="{ 'has-reserve': ui.displayedElements.reserveZone }"
  >
    <BattlefieldTremorFX
      class="ground"
      :battlefield="myPlayer.leftBattlefield"
    />
    <InitiativeShade />

    <div class="left-location">
      <Battlefield :battlefield="myPlayer.leftBattlefield" />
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
    </div>
    <div class="my-base zone">
      <BoardSpace
        v-for="space in myPlayer.base"
        :key="space.id"
        :cell-id="space.id"
      />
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
  </div>
</template>

<style scoped lang="postcss">
.minions-zone {
  width: calc(2 * 674px);
  height: 548px;
  background: url(@/assets/ui/board-tutorial-no-supply.png);
  &.has-reserve {
    background-image: url(@/assets/ui/board-tutorial.png);
  }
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

.ground {
  top: 114px;
  left: 448px;
}

.left-location {
  position: absolute;
  top: 228px;
  left: 655px;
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
  padding-inline: 432px;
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
  padding-inline: 432px;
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

.middle-side {
  position: absolute;
  top: 270px;
  left: 200px;
  height: 320px;
  translate: -50% -50%;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: var(--size-2);
  width: 212px;
}

.my-reserve-zone {
  position: absolute;
  bottom: 10px;
  left: -40px;
}
.opponent-reserve-zone {
  position: absolute;
  top: 25px;
  left: -40px;
}

.secret-zone {
  width: var(--card-small-v3-width);
  height: var(--card-small-v3-height);
}
</style>
