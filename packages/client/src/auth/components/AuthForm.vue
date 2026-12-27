<script setup lang="ts">
import { useStage } from '@/client-v2/composables/useStage';
import { getErrorMessage } from '@/utils/formatters';

/** The panel of the pages to sign in: a form, or only a message when there is nothing to submit. */
const { title, submitText, isLoading, error } = defineProps<{
  title: string;
  submitText?: string;
  isLoading?: boolean;
  /** what the server answered */
  error?: Error | null;
}>();
const emit = defineEmits<{ submit: [] }>();
defineSlots<{
  intro?: () => any;
  default?: () => any;
  /** next to the error */
  solution?: () => any;
  links?: () => any;
}>();

const { playSound, shake } = useStage();
watch(
  () => error,
  () => {
    if (!error) return;
    playSound('sfx_ui_error');
    shake(0.5);
  }
);
</script>

<template>
  <component
    :is="submitText ? 'form' : 'section'"
    class="auth-form"
    data-in="right"
    novalidate
    @submit.prevent="emit('submit')"
  >
    <i class="px-frame px-cut" />
    <h1>{{ title }}</h1>
    <p v-if="$slots.intro" class="intro"><slot name="intro" /></p>
    <slot />
    <p v-if="error" class="problem" role="alert">
      {{ getErrorMessage(error) }}
      <slot name="solution" />
    </p>
    <button
      v-if="submitText"
      type="submit"
      class="submit play-face px-cut"
      :disabled="isLoading"
    >
      {{ isLoading ? 'One moment…' : submitText }}
    </button>
    <footer v-if="$slots.links"><slot name="links" /></footer>
  </component>
</template>

<style scoped lang="postcss">
.auth-form {
  position: relative;
  isolation: isolate;
  display: grid;
  gap: 1.1em;
  width: 25em;
  padding: 2em 2em 1.8em;
  font-size: 1.25rem;
  filter: drop-shadow(0 1.2rem 2rem #0008);
  .is-compact & {
    gap: 0.75em;
    width: 24em;
    padding: 1.1em 1.4em;
    /* what a phone needs to not zoom on the field being filled */
    font-size: 2rem;
  }
}
h1 {
  font-size: 2.4em;
  color: var(--gold);
  .is-compact & {
    font-size: 1.7em;
  }
}
p,
:slotted(p) {
  margin: 0;
  font-size: inherit;
}
/* no underline under the space that follows it */
footer :slotted(.link) {
  display: inline-block;
}
.intro {
  color: var(--soft);
  text-wrap: pretty;
}
.problem {
  color: #ff9aa3;
}
.auth-form .submit {
  height: 2.6em;
  margin-top: 0.2em;
  font-family: var(--display);
  font-size: 1.4em;
  font-weight: 800;
  text-align: center;
  transition:
    scale 0.4s var(--spring),
    filter 0.2s;
  &:not(:disabled):hover {
    scale: 1.03;
    filter: brightness(1.12);
  }
  &:not(:disabled):active {
    scale: 0.96;
  }
  &:disabled {
    filter: saturate(0.3) brightness(0.7);
  }
  /* the corners are cut: an outline around the button would be too */
  &:focus-visible {
    outline-color: white;
    outline-offset: -0.4rem;
  }
  .is-compact & {
    height: 2em;
  }
}
footer {
  display: grid;
  gap: 0.6em;
  justify-items: start;
  font-size: 0.9em;
  color: var(--soft);
}
</style>
