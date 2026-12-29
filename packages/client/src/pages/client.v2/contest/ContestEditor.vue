<script setup lang="ts">
import { StorageSerializers, useLocalStorage } from '@vueuse/core';
import { isEqual } from 'lodash-es';
import {
  api,
  CARD_DESIGN_NAME_MAX_LENGTH,
  CARD_DESIGN_RARITIES,
  getCardDesignProblem,
  type CardDesign
} from '@game/api';
import { FACTIONS } from '@game/engine/src/card/factions/factions';
import { assets } from '@/assets';
import { useAuthedMutation } from '@/auth/composables/useAuth';
import BlueprintCard from '@/card/components/BlueprintCard.vue';
import { centerOf, useStage } from '@/client-v2/composables/useStage';
import { designBlueprint, EMPTY_DESIGN } from '@/contest/card-design';
import { useToast } from '@/ui/composables/useToast';
import { getErrorMessage } from '@/utils/formatters';
import CardTextField from './CardTextField.vue';
import SpritePicker from './SpritePicker.vue';
import StatField from './StatField.vue';

/** Where players make their card. What isn't submitted yet is kept on this device. */
const { contestId, submission } = defineProps<{
  contestId: string;
  submission: { card: CardDesign; isHidden: boolean } | null;
}>();

const { scale, isCompact, fx, shake, playSound } = useStage();
const { add: addToast } = useToast();

const STATS = [
  { id: 'manaCost', label: 'Mana cost', icon: 'ui/card/v3/mana-cost' },
  { id: 'manaSupply', label: 'Supply', icon: 'ui/card/v3/mana-supply' },
  { id: 'commandment', label: 'Influence', icon: 'ui/card/v3/commandment' },
  { id: 'atk', label: 'Attack', icon: 'ui/card/v3/attack' },
  { id: 'maxHp', label: 'Health', icon: 'ui/card/v3/health' }
] as const;

const unsaved = useLocalStorage<CardDesign | null>(
  `contest-card-${contestId}`,
  null,
  { serializer: StorageSerializers.object }
);
const draft = ref<CardDesign>({
  ...EMPTY_DESIGN,
  ...submission?.card,
  ...unsaved.value
});
const isChanged = computed(
  () => !isEqual(draft.value, submission?.card ?? EMPTY_DESIGN)
);
watch(
  [draft, isChanged],
  () => {
    unsaved.value = isChanged.value ? { ...draft.value } : null;
  },
  { deep: true }
);

const preview = computed(() => {
  const card = designBlueprint('contest-draft', draft.value);
  return { ...card, name: card.name.trim() || 'Unnamed' };
});

const problem = computed(() => getCardDesignProblem(draft.value));
const status = computed(() => {
  if (problem.value) return problem.value;
  if (!submission) return 'Your card isn’t submitted yet';
  return isChanged.value
    ? 'Your last changes aren’t submitted yet'
    : 'Your card is in the contest';
});

const cardEl = useTemplateRef('cardEl');
const { mutate, isLoading: isSubmitting } = useAuthedMutation(
  api.contests.submit,
  {
    onError(error) {
      playSound('sfx_ui_error');
      addToast({
        title: 'Your card wasn’t submitted',
        description: getErrorMessage(error),
        variant: 'error'
      });
    }
  }
);
const submit = async () => {
  if (problem.value || isSubmitting.value) return;
  // stored that way: it would look like a change otherwise
  draft.value.name = draft.value.name.trim();
  draft.value.description = draft.value.description.trim();
  const isUpdate = !!submission;
  if (!(await mutate({ card: { ...draft.value } })) || !cardEl.value) return;
  fx.value.burst({
    ...centerOf(cardEl.value),
    colors: ['#ffffff', '#ffe28a', '#45e6f5'],
    count: 70,
    power: 1.6
  });
  shake(0.7);
  playSound('sfx_loot_crate_card_reward_reveal_3');
  addToast({
    title: isUpdate ? 'Your card is updated' : 'Your card is in the contest',
    description: 'You can change it until the vote starts.',
    variant: 'success'
  });
};
const revert = () => {
  draft.value = { ...(submission?.card ?? EMPTY_DESIGN) };
};
</script>

<template>
  <form class="editor" @submit.prevent="submit">
    <div class="preview" data-in="left">
      <div
        ref="cardEl"
        class="card"
        :style="{ '--pixel-scale': (isCompact ? 2.1 : 2.9) * scale }"
      >
        <BlueprintCard :blueprint="preview" :is-tilt-enabled="false" />
      </div>
      <p
        class="status"
        role="status"
        :class="{ 'is-in': submission && !isChanged }"
      >
        {{ status }}
      </p>
      <div class="actions">
        <button
          class="btn is-main px-cut"
          :disabled="!!problem || isSubmitting || (!!submission && !isChanged)"
        >
          {{ submission ? 'Update my card' : 'Submit my card' }}
        </button>
        <button
          v-if="isChanged"
          type="button"
          class="btn px-cut"
          @click="revert"
        >
          {{ submission ? 'Undo changes' : 'Start over' }}
        </button>
      </div>
    </div>

    <div class="fields scroll" data-in style="--i: 1">
      <div class="row">
        <label class="name">
          <span>Name</span>
          <input
            v-model="draft.name"
            class="field"
            autocomplete="off"
            spellcheck="false"
            :maxlength="CARD_DESIGN_NAME_MAX_LENGTH"
          />
        </label>
        <fieldset>
          <legend>Faction</legend>
          <div class="crests">
            <button
              v-for="faction in FACTIONS"
              :key="faction.id"
              type="button"
              :aria-label="faction.name"
              :title="faction.name"
              :aria-pressed="draft.factionId === faction.id"
              @click="draft.factionId = faction.id"
            >
              <img
                :src="
                  assets[`ui/faction-crest-${faction.id.toLowerCase()}`].path
                "
                alt=""
              />
            </button>
          </div>
        </fieldset>
        <fieldset>
          <legend>Rarity</legend>
          <div class="rarities">
            <button
              v-for="rarity in CARD_DESIGN_RARITIES"
              :key="rarity"
              type="button"
              :aria-pressed="draft.rarity === rarity"
              @click="draft.rarity = rarity"
            >
              {{ rarity }}
            </button>
          </div>
        </fieldset>
      </div>

      <div class="row">
        <StatField
          v-for="{ id, label, icon } in STATS"
          :key="id"
          v-model="draft[id]"
          :label="label"
          :icon="assets[icon].path"
        />
      </div>

      <div>
        <label class="text-label" for="card-text">Text</label>
        <CardTextField v-model="draft.description" />
      </div>

      <SpritePicker v-model="draft.spriteId" class="sprites" />
    </div>
  </form>
</template>

<style scoped lang="postcss">
.editor {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  gap: 2.5rem;
}
.preview {
  display: grid;
  align-content: start;
  justify-items: center;
  gap: 1rem;
}
.card {
  width: calc(var(--card-v3-width) * var(--pixel-scale));
  height: calc(var(--card-v3-height) * var(--pixel-scale));
  filter: drop-shadow(0 1.5rem 1.5rem rgb(from var(--ink) r g b / 0.7));
}
.status {
  max-width: 23rem;
  /* two lines: the buttons don't move */
  min-height: 2.7em;
  display: grid;
  place-items: center;
  font-size: 1.15rem;
  text-align: center;
  color: var(--soft);
  &.is-in {
    color: #7debb0;
  }
}
.actions {
  display: flex;
  gap: 0.6rem;
  font-size: 1.25rem;
}

.fields {
  display: flex;
  flex-direction: column;
  gap: 1.3rem;
  min-height: 0;
  padding: 1.4rem 1.6rem 1.6rem;
  margin-bottom: 2.75rem;
  background: rgb(from var(--ink) r g b / 0.62);
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem 1.6rem;
}
.name {
  flex: 1;
  min-width: 14rem;
}
.name > span,
legend,
.text-label {
  display: block;
  margin-bottom: 0.4rem;
  padding: 0;
  font-size: 1.1rem;
  font-weight: 700;
  color: var(--gold);
}
.name .field {
  height: 2.9rem;
  font-size: 1.25rem;
}
fieldset {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
.crests {
  display: flex;
  height: 2.9rem;
  align-items: center;
  button {
    padding: 0.2rem;
    opacity: 0.55;
    transition:
      scale 0.45s var(--spring),
      opacity 0.2s;
    &:hover {
      opacity: 1;
      scale: 1.1;
    }
    &[aria-pressed='true'] {
      opacity: 1;
      scale: 1.2;
      filter: drop-shadow(0 0 0.6rem var(--cyan));
    }
  }
  img {
    height: 2.5rem;
  }
}
.rarities {
  display: flex;
  height: 2.9rem;
  gap: 0.3rem;
  button {
    padding-inline: 0.9rem;
    font-size: 1.1rem;
    font-weight: 700;
    text-transform: capitalize;
    background: var(--raised);
    &:hover {
      background: color-mix(in srgb, var(--raised), white 14%);
    }
    &[aria-pressed='true'] {
      color: var(--ink);
      background: var(--cyan);
    }
  }
}
.sprites {
  flex: 1;
  /* a few rows, even when the rest has to be scrolled */
  min-height: 16rem;
}
.is-compact {
  .editor {
    gap: 1.5rem;
  }
  .status {
    max-width: 16rem;
  }
  .actions {
    display: grid;
  }
  .fields {
    margin-bottom: 1rem;
    padding: 1rem;
  }
}
</style>
