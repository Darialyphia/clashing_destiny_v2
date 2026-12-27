<script setup lang="ts">
import {
  PopoverTrigger,
  PopoverRoot,
  PopoverContent,
  ComboboxRoot,
  ComboboxAnchor,
  ComboboxPortal,
  ComboboxTrigger,
  ComboboxInput,
  ComboboxContent,
  ComboboxViewport,
  ComboboxItem,
  ComboboxEmpty,
  AccordionRoot,
  AccordionItem,
  AccordionHeader,
  AccordionTrigger,
  AccordionContent
} from 'reka-ui';
import { CARDS_DICTIONARY } from '@game/engine/src/card/sets';
import { CARD_KINDS, CARD_LOCATIONS } from '@game/engine/src/card/card.enums';
import { Icon } from '@iconify/vue';
import { computed, ref } from 'vue';
import { usePlayer1, usePlayers } from '../composables/useGameClient';
import { useSandbox } from '../composables/useSandbox';
import type { SerializedInput } from '@game/engine/src/input/input-system';

const { players, isNewScreen = false } = defineProps<{
  players: Array<{ id: string }>;
  /** the redesigned one, see GameSceneV2 */
  isNewScreen?: boolean;
}>();

const sandbox = useSandbox();

const isSandboxPopoverOpened = ref(false);
const card = ref<string | null>(null);

const allCards = Object.values(CARDS_DICTIONARY).sort((a, b) =>
  a.name.localeCompare(b.name)
);

const p1 = usePlayer1();
const gamePlayers = usePlayers();

const allLocations = allCards.filter(card => card.kind === CARD_KINDS.LOCATION);

// what is typed in the mana inputs, by player id: an empty input gives an empty string
const manaAmounts = ref<Record<string, number | ''>>({});
const isValidMana = (amount: number | '' | undefined): amount is number =>
  Number.isInteger(amount) && Number(amount) >= 0;
const setMana = (playerId: string) => {
  const amount = manaAmounts.value[playerId];
  if (!isValidMana(amount)) return;
  sandbox.setMana(playerId, amount);
};

// a battlefield has one Location for both players, so either side gives it
const battlefields = computed(() => [
  {
    zone: CARD_LOCATIONS.LEFT_BATTLEFIELD,
    label: 'Left',
    location: p1.value.leftBattlefield.locationCard
  },
  {
    zone: CARD_LOCATIONS.RIGHT_BATTLEFIELD,
    label: 'Right',
    location: p1.value.rightBattlefield.locationCard
  }
]);
const setLocation = (
  zone: (typeof battlefields.value)[number]['zone'],
  event: Event
) => {
  const select = event.target as HTMLSelectElement;
  sandbox.setLocation(zone, select.value);
  // back to the first option, which names the current Location
  select.value = '';
};

const inputLabels: Record<SerializedInput['type'], string> = {
  answerQuestion: 'Answer Question',
  cancelInteraction: 'Cancel Interaction',
  chooseCards: 'Choose Cards',
  chooseChainEffects: 'Choose Chain Effects',
  commitCardSelection: 'Commit Card Selection',
  commitRearrangeCards: 'Commit Rearrange Cards',
  commitSpaceSelection: 'Commit Space Selection',
  declareAttack: 'Declare Attack',
  declarePlayCard: 'Declare Play Card',
  declareRetaliation: 'Declare Retaliation',
  declareUseCardAbility: 'Declare Use Card Ability',
  interactionTimeout: 'Interaction Timeout',
  move: 'Move',
  pass: 'Pass',
  score: 'Score',
  selectCardOnBoard: 'Select Card On Board',
  selectSpaceOnBoard: 'Select Space On Board',
  surrender: 'Surrender',
  cancelPlayingCard: 'Cancel Playing Card',
  levelUp: 'Level Up',
  runScript: 'Run Script'
};

// sandbox edits are all runScript inputs: name the script to tell them apart
const historyLabel = (input: SerializedInput) =>
  input.type === 'runScript'
    ? `${inputLabels.runScript}: ${input.payload.scriptId}`
    : inputLabels[input.type];
</script>

<template>
  <PopoverRoot v-model:open="isSandboxPopoverOpened">
    <PopoverTrigger
      class="sandbox-trigger"
      :class="{ 'is-on-new-screen': isNewScreen }"
    >
      Sandbox Tools
    </PopoverTrigger>

    <PopoverContent as-child>
      <div class="sandbox-content fancy-scrollbar" @keyup.stop>
        <AccordionRoot class="accordion-root" type="multiple">
          <AccordionItem class="accordion-item" value="player-controls">
            <AccordionHeader class="accordion-header">
              <AccordionTrigger class="accordion-trigger">
                <span>Player Controls</span>
                <Icon
                  icon="radix-icons:chevron-down"
                  class="accordion-chevron"
                />
              </AccordionTrigger>
            </AccordionHeader>
            <AccordionContent class="accordion-content">
              <div class="button-group">
                <button
                  v-for="(player, index) in players"
                  :key="player.id"
                  class="btn"
                  :class="{ p1: player.id === p1.id, p2: player.id !== p1.id }"
                  @click="sandbox.playerId.value = player.id"
                >
                  Switch to Player {{ index + 1 }}
                </button>
              </div>
              <label class="checkbox-label">
                <input
                  type="checkbox"
                  v-model="sandbox.autoSwitchPlayer.value"
                  class="checkbox"
                />
                <span>Auto Switch to Active Player</span>
              </label>
              <button @click="sandbox.evaluateMoves()" class="btn mt-2">
                Evaluate AI moves
              </button>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem class="accordion-item" value="game-controls">
            <AccordionHeader class="accordion-header">
              <AccordionTrigger class="accordion-trigger">
                <span>Game Controls</span>
                <Icon
                  icon="radix-icons:chevron-down"
                  class="accordion-chevron"
                />
              </AccordionTrigger>
            </AccordionHeader>
            <AccordionContent class="accordion-content">
              <div class="button-group">
                <button @click="sandbox.restart()" class="btn">
                  Restart Game
                </button>
                <button @click="sandbox.rewindOneStep()" class="btn">
                  Rewind One Step
                </button>
              </div>
              <h3 class="section-title mt-3">Rewind to :</h3>
              <div class="history-list fancy-scrollbar">
                <span
                  v-if="sandbox.client.value.history.length === 0"
                  class="history-item italic"
                >
                  No history.
                </span>
                <div
                  v-for="(
                    input, index
                  ) in sandbox.client.value.history.toReversed()"
                  :key="index"
                  class="history-item"
                  :class="{
                    p1: input.payload.playerId === p1.id,
                    p2: input.payload.playerId !== p1.id
                  }"
                  @click="sandbox.rewindTo(index)"
                >
                  {{ historyLabel(input) }}
                </div>
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem class="accordion-item" value="mana-controls">
            <AccordionHeader class="accordion-header">
              <AccordionTrigger class="accordion-trigger">
                <span>Resource Controls</span>
                <Icon
                  icon="radix-icons:chevron-down"
                  class="accordion-chevron"
                />
              </AccordionTrigger>
            </AccordionHeader>
            <AccordionContent class="accordion-content">
              <button @click="sandbox.refillMana()" class="btn mt-2">
                Refill Mana
              </button>
              <form
                v-for="(player, index) in gamePlayers"
                :key="player.id"
                class="setting-row"
                @submit.prevent="setMana(player.id)"
              >
                <label
                  :for="`sandbox-mana-${player.id}`"
                  :class="player.id === p1.id ? 'p1' : 'p2'"
                >
                  Player {{ index + 1 }} mana
                </label>
                <input
                  :id="`sandbox-mana-${player.id}`"
                  v-model.number="manaAmounts[player.id]"
                  type="number"
                  min="0"
                  step="1"
                  class="number-input"
                  :placeholder="String(player.mana)"
                />
                <button
                  class="btn"
                  :disabled="!isValidMana(manaAmounts[player.id])"
                >
                  Set
                </button>
              </form>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem class="accordion-item" value="locations">
            <AccordionHeader class="accordion-header">
              <AccordionTrigger class="accordion-trigger">
                <span>Locations</span>
                <Icon
                  icon="radix-icons:chevron-down"
                  class="accordion-chevron"
                />
              </AccordionTrigger>
            </AccordionHeader>
            <AccordionContent class="accordion-content">
              <div
                v-for="battlefield in battlefields"
                :key="battlefield.zone"
                class="setting-row"
              >
                <label :for="`sandbox-location-${battlefield.zone}`">
                  {{ battlefield.label }}
                </label>
                <select
                  :id="`sandbox-location-${battlefield.zone}`"
                  class="location-select"
                  @change="setLocation(battlefield.zone, $event)"
                >
                  <option value="" selected disabled>
                    {{ battlefield.location?.name }}
                  </option>
                  <option
                    v-for="location in allLocations"
                    :key="location.id"
                    :value="location.id"
                  >
                    {{ location.name }}
                  </option>
                </select>
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem class="accordion-item" value="cards">
            <AccordionHeader class="accordion-header">
              <AccordionTrigger class="accordion-trigger">
                <span>Cards</span>
                <Icon
                  icon="radix-icons:chevron-down"
                  class="accordion-chevron"
                />
              </AccordionTrigger>
            </AccordionHeader>
            <AccordionContent class="accordion-content">
              <button @click="sandbox.draw()" class="btn mb-2">
                Draw card
              </button>
              <ComboboxRoot class="relative" v-model="card">
                <ComboboxAnchor class="combobox-anchor">
                  <ComboboxInput
                    class="combobox-input"
                    placeholder="Search cards..."
                  />
                  <ComboboxTrigger>
                    <Icon
                      icon="radix-icons:chevron-down"
                      class="chevron-icon"
                    />
                  </ComboboxTrigger>
                </ComboboxAnchor>

                <ComboboxPortal to="#sandbox-tools-combobox-portal">
                  <ComboboxContent
                    align="start"
                    position="popper"
                    position-strategy="fixed"
                    as-child
                  >
                    <div class="combobox-content">
                      <ComboboxViewport class="combobox-viewport">
                        <ComboboxEmpty class="combobox-empty" />

                        <ComboboxItem
                          v-for="card in allCards"
                          :key="card.id"
                          :value="card.id"
                          class="combobox-item"
                        >
                          {{ card.name }}
                        </ComboboxItem>
                      </ComboboxViewport>
                    </div>
                  </ComboboxContent>
                </ComboboxPortal>
              </ComboboxRoot>
              <button
                :disabled="!card"
                @click="
                  () => {
                    sandbox.addCardToHand(card!);
                    card = null;
                  }
                "
                class="btn my-2"
              >
                Add to Hand
              </button>
            </AccordionContent>
          </AccordionItem>
        </AccordionRoot>

        <div id="sandbox-tools-combobox-portal" />
      </div>
    </PopoverContent>
  </PopoverRoot>
</template>

<style lang="postcss" scoped>
.sandbox-trigger {
  position: fixed;
  /* beside the opponent's infos */
  top: 0.75rem;
  left: 26rem;
  @media (max-width: 1600px), (max-height: 920px) {
    left: 20rem;
  }
  background-color: var(--gray-10);
  padding: 0.5rem 1rem;
  box-shadow:
    0 4px 6px -1px rgb(0 0 0 / 0.1),
    0 2px 4px -2px rgb(0 0 0 / 0.1);
  border-radius: 0 0 0.5rem 0;
  font-weight: 500;
  font-size: 0.875rem;
  transition: background-color 150ms;

  /* below the opponent's infos, where nothing of the board is */
  &.is-on-new-screen {
    top: 7.5rem;
    left: 0.75rem;
    border-radius: 0.5rem;
  }

  /* phones: there is no room for them next to the board */
  @media (pointer: coarse) and (max-height: 500px) {
    display: none;
  }
}

.sandbox-trigger:hover {
  background-color: var(--gray-11);
}

.sandbox-content {
  --sandbox-tools-width: 23rem;
  --sandbox-tools-padding: var(--size-4);
  display: flex;
  flex-direction: column;
  padding: var(--sandbox-tools-padding);
  background-color: var(--gray-9);
  border-radius: 0.5rem;
  box-shadow:
    0 10px 15px -3px rgb(0 0 0 / 0.1),
    0 4px 6px -4px rgb(0 0 0 / 0.1);
  width: var(--sandbox-tools-width);
  max-height: 80vh;
  overflow-y: auto;
  z-index: 12;
}

.accordion-root {
  width: 100%;
}

.accordion-item {
  border-bottom: 1px solid var(--gray-7);
}

.accordion-item:last-child {
  border-bottom: none;
}

.accordion-header {
  display: flex;
}

.accordion-trigger {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 0;
  font-size: 0.875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.025em;
  cursor: pointer;
  transition: color 150ms;
}

.accordion-trigger:hover {
  color: var(--gray-5);
}

.accordion-chevron {
  height: 1rem;
  width: 1rem;
  transition: transform 300ms cubic-bezier(0.87, 0, 0.13, 1);
}

.accordion-trigger[data-state='open'] .accordion-chevron {
  transform: rotate(180deg);
}

.accordion-content {
  overflow: hidden;
  font-size: 0.875rem;
}

.accordion-content[data-state='open'] {
  animation: slideDown 300ms cubic-bezier(0.87, 0, 0.13, 1);
}

.accordion-content[data-state='closed'] {
  animation: slideUp 300ms cubic-bezier(0.87, 0, 0.13, 1);
}

@keyframes slideDown {
  from {
    height: 0;
  }
  to {
    height: var(--radix-accordion-content-height);
  }
}

@keyframes slideUp {
  from {
    height: var(--radix-accordion-content-height);
  }
  to {
    height: 0;
  }
}

.p1 {
  color: var(--green-5);
}

.p2 {
  color: var(--red-6);
}

.section-title {
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  margin-bottom: var(--size-1);
}

.button-group {
  display: flex;
  flex-direction: column;
  gap: var(--size-2);
}

.btn {
  padding: 0.5rem 0.75rem;
  font-size: 0.875rem;
  background-color: var(--gray-11);
  border-radius: 0.25rem;
  text-align: left;
  transition: background-color 150ms;
}

.btn:hover:not(:disabled) {
  background-color: var(--gray-12);
}

.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  font-size: 0.875rem;
  cursor: pointer;
  border-radius: 0.25rem;
  transition: background-color 150ms;
}

.checkbox-label:hover {
  background-color: var(--gray-11);
}

.checkbox {
  cursor: pointer;
}

.setting-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-block: 0.5rem;

  > label {
    flex: 1;
    /* p1 and p2 are also padding utilities */
    padding: 0;
  }
}

.location-select {
  width: 16rem;
  padding: 0.5rem;
  font-size: 0.875rem;
  border: 1px solid var(--gray-7);
  border-radius: 0.25rem;
  background-color: var(--gray-9);
}

.number-input {
  width: 5rem;
  padding: 0.5rem;
  font-size: 0.875rem;
  border: 1px solid var(--gray-7);
  border-radius: 0.25rem;
  background-color: var(--gray-9);
}

.number-input::placeholder {
  color: var(--gray-6);
}

.number-input:focus {
  outline: none;
  border-color: var(--gray-12);
}

.combobox-anchor {
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  border-radius: 0.25rem;
  border: 1px solid var(--gray-7);
  padding: 0 0.75rem;
  font-size: 0.875rem;
  line-height: 1;
  height: 38px;
  gap: 0.5rem;
  background-color: var(--gray-9);
  outline: none;
}

.combobox-anchor:focus-within {
  box-shadow: 0 0 0 2px var(--gray-12);
}

.combobox-input {
  background-color: transparent !important;
  outline: none;
  height: 100%;
  flex: 1;
}

.combobox-input::placeholder {
  color: var(--gray-9);
}

.chevron-icon {
  height: 1rem;
  width: 1rem;
  color: currentColor;
}

.combobox-content {
  z-index: 10;
  width: calc(var(--sandbox-tools-width) - 2 * var(--sandbox-tools-padding));
  margin-top: 0.25rem;
  background-color: var(--gray-9);
  border: 1px solid var(--gray-7);
  overflow: auto;
  max-height: 15rem;
  border-radius: 0.25rem;
  box-shadow:
    0 10px 15px -3px rgb(0 0 0 / 0.1),
    0 4px 6px -4px rgb(0 0 0 / 0.1);
}

.combobox-viewport {
  padding: 0.25rem;
}

.combobox-empty {
  font-size: 0.75rem;
  font-weight: 500;
  text-align: center;
  padding: 0.5rem 0;
  color: var(--gray-11);
}

.combobox-item {
  font-size: 0.875rem;
  line-height: 1;
  padding: 0.5rem 0.75rem;
  position: relative;
  user-select: none;
  border-radius: 0.25rem;
  cursor: pointer;
}

.combobox-item:hover {
  background-color: var(--gray-10);
}

.position-controls {
  display: flex;
  gap: var(--size-3);
  align-items: center;
  margin-top: var(--size-2);
}

.position-select {
  padding: 0.25rem 0.5rem;
}

.history-list {
  max-height: 10rem;
  overflow-y: auto;
  background-color: var(--gray-9);
  border-radius: 0.25rem;
  border: 1px solid var(--gray-7);
  padding: 0.5rem;
}

.history-item {
  font-size: 0.875rem;
  padding: 0.375rem 0.5rem;
  cursor: pointer;
  border-radius: 0.25rem;
  transition: background-color 150ms;
}

.history-item:hover {
  background-color: var(--gray-10);
}
</style>
