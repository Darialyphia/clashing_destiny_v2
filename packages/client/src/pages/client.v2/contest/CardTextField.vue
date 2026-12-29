<script setup lang="ts">
import {
  CARD_DESIGN_RAW_TEXT_MAX_LENGTH,
  CARD_DESIGN_TEXT_MAX_LENGTH,
  stripCardTags
} from '@game/api';

/** The text of a card, with buttons that write its tags. */
const text = defineModel<string>({ required: true });

const TAGS = [
  { tag: 'rt-trigger', label: 'Trigger', hint: 'On Enter, On Attack…' },
  { tag: 'rt-keyword', label: 'Keyword', hint: 'Rush, Zeal 2…' },
  { tag: 'rt-timing', label: 'Timing', hint: 'When the effect happens' },
  { tag: 'rt-card', label: 'Card', hint: 'The name of another card' },
  { tag: 'rt-mana', label: 'Mana', hint: 'An amount of mana' }
];
const timing = (label: string) => ({
  label,
  text: `<rt-timing>${label}</rt-timing> `
});
const SHORTCUTS = [
  {
    label: 'In battlefield',
    text: '<rt-location locations="battlefield"></rt-location> '
  },
  {
    label: 'In base',
    text: '<rt-location locations="base"></rt-location> '
  },
  timing('Start of turn'),
  timing('End of turn'),
  timing('Once per turn'),
  { label: 'Exhaust', text: '<rt-exhaust></rt-exhaust> ' }
];

const field = useTemplateRef('field');
const insert = (inserted: string) => {
  const el = field.value!;
  el.focus();
  // deprecated, but nothing else can be undone with Ctrl+Z
  if (document.execCommand('insertText', false, inserted)) return;
  el.setRangeText(inserted, el.selectionStart, el.selectionEnd, 'end');
  text.value = el.value;
};
/** around what is selected, or with the cursor between the two tags */
const insertTag = (tag: string) => {
  const el = field.value!;
  const closing = `</${tag}>`;
  const selected = el.value.slice(el.selectionStart, el.selectionEnd);
  insert(`<${tag}>${selected}${closing}`);
  if (selected) return;
  const cursor = el.selectionEnd - closing.length;
  el.setSelectionRange(cursor, cursor);
};

const length = computed(() => stripCardTags(text.value).length);
</script>

<template>
  <div class="card-text-field">
    <div class="tools" role="group" aria-label="Formatting">
      <!-- the field keeps its selection when they are pressed -->
      <button
        v-for="{ tag, label, hint } in TAGS"
        :key="tag"
        type="button"
        :title="hint"
        @pointerdown.prevent
        @mousedown.prevent
        @click="insertTag(tag)"
      >
        {{ label }}
      </button>
      <button
        v-for="shortcut in SHORTCUTS"
        :key="shortcut.label"
        type="button"
        class="shortcut"
        @pointerdown.prevent
        @mousedown.prevent
        @click="insert(shortcut.text)"
      >
        {{ shortcut.label }}
      </button>
    </div>
    <textarea
      id="card-text"
      ref="field"
      v-model="text"
      class="field"
      rows="4"
      spellcheck="false"
      :maxlength="CARD_DESIGN_RAW_TEXT_MAX_LENGTH"
      placeholder="What does your card do?"
      :aria-invalid="length > CARD_DESIGN_TEXT_MAX_LENGTH"
      aria-describedby="card-text-length"
    />
    <small
      id="card-text-length"
      :class="{ 'is-over': length > CARD_DESIGN_TEXT_MAX_LENGTH }"
    >
      {{ length }}/{{ CARD_DESIGN_TEXT_MAX_LENGTH }}
    </small>
  </div>
</template>

<style scoped lang="postcss">
.card-text-field {
  position: relative;
}
.tools {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  margin-bottom: 0.4rem;
  button {
    padding: 0.45rem 0.8rem;
    font-size: 1.05rem;
    font-weight: 700;
    white-space: nowrap;
    color: var(--gold);
    background: var(--raised);
    &:hover {
      color: white;
      background: color-mix(in srgb, var(--raised), white 14%);
    }
    &.shortcut {
      color: var(--bone);
      background: var(--surface);
      box-shadow: inset 0 0 0 0.1rem var(--line);
      &:hover {
        background: var(--raised);
      }
    }
  }
}
.field {
  display: block;
  resize: none;
  font-size: 1.15rem;
  line-height: 1.45;
}
small {
  position: absolute;
  right: 0.8rem;
  bottom: 0.4rem;
  font-size: 1rem;
  font-variant-numeric: tabular-nums;
  color: var(--mute);
  pointer-events: none;
  &.is-over {
    font-weight: 700;
    color: #ff7a86;
  }
}
</style>
