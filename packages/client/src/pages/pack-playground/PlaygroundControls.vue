<script setup lang="ts">
import type { CardBlueprint } from '@game/engine/src/card/card-blueprint';
import UiSwitch from '@/ui/components/UiSwitch.vue';
import type { FakePackConfig } from '@/card/components/packV2/fakePackSource';
import type { PackOpener } from '@/card/components/packV2/usePackOpener';
import {
  LOOPING_PACK_SOUND_CUES,
  PACK_SOUND_CUES,
  type PackAudio,
  type PackSoundCue
} from '@/card/components/packV2/audio/packAudio';
import CardChoiceEditor from './CardChoiceEditor.vue';
import { SLOT_PRESETS } from './playgroundPresets';

const { pool, opener, audio } = defineProps<{
  pool: CardBlueprint[];
  opener: PackOpener;
  audio: PackAudio;
}>();
/** the fake packs' contents and the fake server's answers: edited in place */
const config = defineModel<FakePackConfig>('config', { required: true });
const isReducedMotionForced = defineModel<boolean>('isReducedMotionForced', {
  required: true
});

const isCollapsed = ref(false);

const applyPreset = (preset: (typeof SLOT_PRESETS)[number]) => {
  config.value.slots = preset.slots();
};

const { phase, cards, stackPacks, canPickUp, rerollingIndex } = opener;

// --- replays ------------------------------------------------------------------------

/** Long enough for a revealed card to turn face-down before it flips again. */
const TURN_DOWN_DELAY = 900;
const wait = (ms: number) =>
  new Promise<void>(resolve => setTimeout(resolve, ms));

const selectedSlot = ref(0);

const replayOpening = () => {
  const [pack] = stackPacks.value;
  if (pack) void opener.drop(pack);
};

const replayReveal = async () => {
  const index = selectedSlot.value;
  if (cards.value[index]?.isFlipped) {
    opener.replay.turnFaceDown(index);
    await wait(TURN_DOWN_DELAY);
  }
  opener.flip(index);
};

const replayRevealAll = async () => {
  if (cards.value.some(c => c.isFlipped)) {
    opener.replay.turnAllFaceDown();
    await wait(TURN_DOWN_DELAY);
  }
  void opener.revealAll();
};

const skipToGrid = () => {
  cards.value.forEach((_, index) => opener.flip(index));
};

const replayReroll = () => {
  opener.replay.giveRerollBack();
  void opener.reroll(selectedSlot.value);
};

// --- sounds -------------------------------------------------------------------------

const ONE_SHOT_CUES = Object.values(PACK_SOUND_CUES).filter(
  cue => !LOOPING_PACK_SOUND_CUES.has(cue)
);
const playingLoops = ref(new Set<PackSoundCue>());
const toggleLoop = (cue: PackSoundCue) => {
  if (playingLoops.value.has(cue)) {
    audio.stop(cue);
    playingLoops.value.delete(cue);
  } else {
    audio.play(cue);
    playingLoops.value.add(cue);
  }
};
onBeforeUnmount(() => playingLoops.value.forEach(cue => audio.stop(cue)));

const hasCards = computed(() => cards.value.length > 0);
const isInArcOrGrid = computed(
  () => phase.value === 'arc' || phase.value === 'grid'
);
</script>

<template>
  <aside class="controls" :class="{ 'is-collapsed': isCollapsed }">
    <header>
      <h2>Pack playground</h2>
      <button @click="isCollapsed = !isCollapsed">
        {{ isCollapsed ? 'Show' : 'Hide' }}
      </button>
    </header>

    <div v-if="!isCollapsed" class="body fancy-scrollbar">
      <section>
        <h3>Replay</h3>
        <p class="status">
          Phase:
          <strong>{{ phase }}</strong>
          <template v-if="rerollingIndex !== null">
            · rerolling slot {{ rerollingIndex + 1 }}
          </template>
        </p>
        <div class="buttons">
          <button :disabled="!canPickUp" @click="replayOpening">
            Open a pack
          </button>
          <button :disabled="!isInArcOrGrid" @click="replayRevealAll">
            Reveal all
          </button>
          <button :disabled="phase !== 'arc'" @click="skipToGrid">
            Flip all to the grid
          </button>
        </div>
        <label class="row">
          Slot
          <select v-model.number="selectedSlot">
            <option
              v-for="(_, index) in config.slots"
              :key="index"
              :value="index"
            >
              {{ index + 1 }}
            </option>
          </select>
        </label>
        <div class="buttons">
          <button :disabled="!isInArcOrGrid || !hasCards" @click="replayReveal">
            Reveal this card
          </button>
          <button
            :disabled="phase !== 'grid' || rerollingIndex !== null"
            @click="replayReroll"
          >
            Reroll this card
          </button>
        </div>
      </section>

      <section>
        <h3>Pack contents</h3>
        <p class="hint">Applies to the next pack opened.</p>
        <div class="buttons">
          <button
            v-for="preset in SLOT_PRESETS"
            :key="preset.label"
            @click="applyPreset(preset)"
          >
            {{ preset.label }}
          </button>
        </div>
        <CardChoiceEditor
          v-for="(_, index) in config.slots"
          :key="index"
          v-model="config.slots[index]"
          :pool="pool"
        >
          <span class="slot-number">{{ index + 1 }}</span>
        </CardChoiceEditor>
      </section>

      <section>
        <h3>Reroll returns</h3>
        <CardChoiceEditor v-model="config.reroll" :pool="pool" />
      </section>

      <section>
        <h3>Fake server</h3>
        <label class="row">
          Open delay
          <input
            v-model.number="config.openDelayMs"
            type="range"
            min="0"
            max="8000"
            step="100"
          />
          <span>{{ config.openDelayMs }} ms</span>
        </label>
        <label class="row">
          <UiSwitch v-model="config.openFails" />
          Opening fails
        </label>
        <label class="row">
          Reroll delay
          <input
            v-model.number="config.rerollDelayMs"
            type="range"
            min="0"
            max="5000"
            step="100"
          />
          <span>{{ config.rerollDelayMs }} ms</span>
        </label>
        <label class="row">
          <UiSwitch v-model="config.rerollFails" />
          Reroll fails
        </label>
      </section>

      <section>
        <h3>Sounds</h3>
        <div class="buttons">
          <button
            v-for="cue in LOOPING_PACK_SOUND_CUES"
            :key="cue"
            @click="toggleLoop(cue)"
          >
            {{ playingLoops.has(cue) ? 'Stop' : 'Start' }} {{ cue }}
          </button>
          <button
            v-for="cue in ONE_SHOT_CUES"
            :key="cue"
            @click="audio.play(cue)"
          >
            {{ cue }}
          </button>
        </div>
      </section>

      <section>
        <h3>Motion</h3>
        <label class="row">
          <UiSwitch v-model="isReducedMotionForced" />
          Force reduced motion
        </label>
      </section>
    </div>
  </aside>
</template>

<style scoped lang="postcss">
.controls {
  position: fixed;
  top: var(--size-3);
  right: var(--size-3);
  bottom: var(--size-3);
  width: 22rem;
  display: flex;
  flex-direction: column;
  border: solid 1px hsl(0 0% 100% / 0.15);
  border-radius: var(--radius-2);
  background: hsl(0 0% 5% / 0.85);
  backdrop-filter: blur(6px);
  font-size: var(--font-size-1);
  &.is-collapsed {
    bottom: auto;
    width: auto;
  }
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--size-3);
  padding: var(--size-2) var(--size-3);
  h2 {
    font-size: var(--font-size-2);
  }
}

.body {
  overflow-y: auto;
  padding: 0 var(--size-3) var(--size-3);
}

section {
  display: flex;
  flex-direction: column;
  gap: var(--size-2);
  padding-block: var(--size-3);
  border-top: solid 1px hsl(0 0% 100% / 0.1);
}

h3 {
  font-size: var(--font-size-1);
  text-transform: uppercase;
  opacity: 0.7;
}

.hint,
.status {
  opacity: 0.7;
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: var(--size-1);
}

button {
  padding: var(--size-1) var(--size-2);
  border: solid 1px hsl(0 0% 100% / 0.25);
  border-radius: var(--radius-1);
  background: hsl(0 0% 100% / 0.08);
  &:hover:not(:disabled) {
    background: hsl(0 0% 100% / 0.18);
  }
  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
}

input[type='range'] {
  min-width: 0;
}

.row {
  display: flex;
  align-items: center;
  gap: var(--size-2);
}

.slot-number {
  width: 1.5em;
  opacity: 0.6;
}
</style>
